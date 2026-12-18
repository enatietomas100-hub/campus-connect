
import { supabase } from './supabase.js';

const BUCKET = 'group-attachments';
const MAX_FILE_SIZE = 50 * 1024 * 1024;

export async function getStudyGroups() {
  const { data, error } = await supabase
    .from('cc_study_groups')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createStudyGroup(name, description) {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('Please sign in.');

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
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('Please sign in.');

  const { error } = await supabase
    .from('cc_group_members')
    .insert({
      group_id: groupId,
      user_id: user.id
    });

  if (error) throw error;
}

export async function leaveStudyGroup(groupId) {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('Please sign in.');

  const { error } = await supabase
    .from('cc_group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', user.id);

  if (error) throw error;
}

export async function getGroupMessages(groupId) {
  const { data, error } = await supabase
    .from('cc_group_messages')
    .select('*')
    .eq('group_id', groupId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function sendGroupMessage(groupId, message) {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('Please sign in.');

  const text = message.trim();
  if (!text) throw new Error('Message cannot be empty.');

  const { data, error } = await supabase
    .from('cc_group_messages')
    .insert({
      group_id: groupId,
      sender_id: user.id,
      message: text
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

// Upload a photo, voice recording, video, or document.
export async function sendGroupAttachment(groupId, file, mediaType) {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('Please sign in.');

  if (!file) throw new Error('Choose a file first.');
  if (file.size > MAX_FILE_SIZE) {
    throw new Error('The maximum file size is 50 MB.');
  }

  const allowedTypes = {
    image: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    audio: [
      'audio/webm',
      'audio/ogg',
      'audio/mpeg',
      'audio/wav',
      'audio/mp4'
    ],
    video: [
      'video/mp4',
      'video/webm',
      'video/quicktime'
    ],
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
  const filePath =
    `${groupId}/${user.id}/${Date.now()}_${safeName}`;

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

// Generate a temporary viewing link for a private attachment.
export async function getGroupAttachmentUrl(filePath) {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(filePath, 3600);

  if (error) throw error;
  return data.signedUrl;
}

// Load reactions for a message.
export async function getGroupMessageReactions(messageId) {
  const { data, error } = await supabase
    .from('cc_group_message_reactions')
    .select('*')
    .eq('message_id', messageId);

  if (error) throw error;
  return data || [];
}

// Add or remove your own emoji reaction.
export async function toggleGroupMessageReaction(messageId, emoji) {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('Please sign in.');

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
