
import { supabase } from './supabase.js';

const BUCKET = 'group-attachments';
const MAX_FILE_SIZE = 50 * 1024 * 1024;

async function getCurrentUser() {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!user) throw new Error('Please sign in.');
  return user;
}

export async function getStudyGroups() {
  const { data, error } = await supabase
    .from('cc_study_groups')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createStudyGroup(name, description) {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('cc_study_groups')
    .insert({
      name: name.trim(),
      description: description.trim(),
      created_by: user.id
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function joinStudyGroup(groupId) {
  const user = await getCurrentUser();

  const { error } = await supabase
    .from('cc_group_members')
    .insert({ group_id: groupId, user_id: user.id });

  if (error) throw error;
}

export async function leaveStudyGroup(groupId) {
  const user = await getCurrentUser();

  const { error } = await supabase
    .from('cc_group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', user.id);

  if (error) throw error;
}

export async function getGroupMessages(groupId) {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('cc_group_messages')
    .select('*')
    .eq('group_id', groupId)
    .order('created_at', { ascending: true });

  if (error) throw error;

  const { data: hidden, error: hiddenError } = await supabase
    .from('cc_hidden_messages')
    .select('message_id')
    .eq('user_id', user.id)
    .eq('message_type', 'group');

  if (hiddenError) throw hiddenError;

  const hiddenIds = new Set((hidden || []).map(item => item.message_id));

  return (data || []).filter(
    message => !hiddenIds.has(String(message.id))
  );
}

export async function sendGroupMessage(groupId, message, replyToId = null) {
  const user = await getCurrentUser();
  const text = (message || '').trim();

  if (!text) throw new Error('Message cannot be empty.');

  const { data, error } = await supabase
    .from('cc_group_messages')
    .insert({
      group_id: groupId,
      sender_id: user.id,
      message: text,
      reply_to_id: replyToId
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function sendGroupAttachment(groupId, file, mediaType) {
  const user = await getCurrentUser();

  if (!file) throw new Error('Choose a file first.');
  if (file.size > MAX_FILE_SIZE) {
    throw new Error('The maximum file size is 50 MB.');
  }

  const allowedTypes = {
    image: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    audio: ['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/wav', 'audio/mp4'],
    video: ['video/mp4', 'video/webm', 'video/quicktime'],
    file: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
      'application/zip'
    ]
  };

  if (!allowedTypes[mediaType]?.includes(file.type)) {
    throw new Error('This file type is not supported.');
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `${groupId}/${user.id}/${Date.now()}_${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(filePath, file, {
      contentType: file.type,
      upsert: false
    });

  if (uploadError) throw uploadError;

  const { data, error } = await supabase
    .from('cc_group_messages')
    .insert({
      group_id: groupId,
      sender_id: user.id,
      message: null,
      media_type: mediaType,
      media_url: filePath,
      file_name: file.name,
      mime_type: file.type,
      file_size: file.size
    })
    .select()
    .single();

  if (error) {
    await supabase.storage.from(BUCKET).remove([filePath]);
    throw error;
  }

  return data;
}

export async function getGroupAttachmentUrl(filePath) {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(filePath, 3600);

  if (error) throw error;
  return data.signedUrl;
}

export async function getGroupMessageReactions(messageId) {
  const { data, error } = await supabase
    .from('cc_group_message_reactions')
    .select('*')
    .eq('message_id', messageId);

  if (error) throw error;
  return data || [];
}

export async function toggleGroupMessageReaction(messageId, emoji) {
  const user = await getCurrentUser();

  const { data: existing, error: findError } = await supabase
    .from('cc_group_message_reactions')
    .select('id')
    .eq('message_id', messageId)
    .eq('user_id', user.id)
    .eq('emoji', emoji)
    .maybeSingle();

  if (findError) throw findError;

  if (existing) {
    const { error } = await supabase
      .from('cc_group_message_reactions')
      .delete()
      .eq('id', existing.id);

    if (error) throw error;
    return;
  }

  const { error } = await supabase
    .from('cc_group_message_reactions')
    .insert({
      message_id: messageId,
      user_id: user.id,
      emoji
    });

  if (error) throw error;
}

// Edit your own group message.
export async function editGroupMessage(messageId, newText) {
  const text = (newText || '').trim();
  if (!text) throw new Error('Message cannot be empty.');

  const { error } = await supabase.rpc(
    'cc_edit_group_message',
    {
      p_message_id: messageId,
      p_new_text: text
    }
  );

  if (error) throw error;
}

// Delete your own group message for everyone.
export async function deleteGroupMessage(messageId) {
  const { error } = await supabase.rpc(
    'cc_delete_group_message',
    { p_message_id: messageId }
  );

  if (error) throw error;
}

// Hide one group message for yourself.
export async function hideGroupMessage(messageId) {
  const user = await getCurrentUser();

  const { error } = await supabase
    .from('cc_hidden_messages')
    .upsert({
      user_id: user.id,
      message_type: 'group',
      message_id: String(messageId)
    }, {
      onConflict: 'user_id,message_type,message_id'
    });

  if (error) throw error;
}

// Hide multiple selected messages for yourself.
export async function hideMultipleGroupMessages(messageIds) {
  const user = await getCurrentUser();
  if (!messageIds?.length) return;

  const rows = messageIds.map(id => ({
    user_id: user.id,
    message_type: 'group',
    message_id: String(id)
  }));

  const { error } = await supabase
    .from('cc_hidden_messages')
    .upsert(rows, {
      onConflict: 'user_id,message_type,message_id'
    });

  if (error) throw error;
}

// Clear group history only for yourself.
export async function clearGroupChat(groupId) {
  const messages = await getGroupMessages(groupId);

  await hideMultipleGroupMessages(
    messages.map(message => message.id)
  );
}

// Search messages in a group.
export async function searchGroupMessages(groupId, searchText) {
  const messages = await getGroupMessages(groupId);
  const query = (searchText || '').trim().toLowerCase();

  if (!query) return messages;

  return messages.filter(message =>
    (message.message || '').toLowerCase().includes(query)
  );
}
