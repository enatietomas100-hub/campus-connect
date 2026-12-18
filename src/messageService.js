
import { supabase } from './supabase.js';

async function getCurrentUser() {
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error) throw error;
  if (!user) throw new Error('Please sign in.');

  return user;
}

export async function getMessages(otherUserId) {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('cc_messages')
    .select('*')
    .or(
      `and(sender_id.eq.${user.id},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${user.id})`
    )
    .order('created_at', { ascending: true });

  if (error) throw error;

  const { data: hidden, error: hiddenError } = await supabase
    .from('cc_hidden_messages')
    .select('message_id')
    .eq('user_id', user.id)
    .eq('message_type', 'private');

  if (hiddenError) throw hiddenError;

  const hiddenIds = new Set((hidden || []).map(item => item.message_id));

  return (data || []).filter(
    message => !hiddenIds.has(String(message.id))
  );
}

export async function sendMessage(receiverId, messageText, replyToId = null) {
  const user = await getCurrentUser();

  if (receiverId === user.id) {
    throw new Error('You cannot message yourself.');
  }

  const text = (messageText || '').trim();

  if (!text) {
    throw new Error('Message cannot be empty.');
  }

  const { data, error } = await supabase
    .from('cc_messages')
    .insert({
      sender_id: user.id,
      receiver_id: receiverId,
      message_text: text,
      reply_to_id: replyToId,
      is_read: false
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function editPrivateMessage(messageId, newText) {
  const text = (newText || '').trim();

  if (!text) throw new Error('Message cannot be empty.');

  const { error } = await supabase.rpc(
    'cc_edit_private_message',
    {
      p_message_id: messageId,
      p_new_text: text
    }
  );

  if (error) throw error;
}

export async function deletePrivateMessage(messageId) {
  const { error } = await supabase.rpc(
    'cc_delete_private_message',
    { p_message_id: messageId }
  );

  if (error) throw error;
}

export async function hidePrivateMessage(messageId) {
  const user = await getCurrentUser();

  const { error } = await supabase
    .from('cc_hidden_messages')
    .upsert({
      user_id: user.id,
      message_type: 'private',
      message_id: String(messageId)
    }, {
      onConflict: 'user_id,message_type,message_id'
    });

  if (error) throw error;
}

export async function hideMultiplePrivateMessages(messageIds) {
  const user = await getCurrentUser();

  if (!messageIds?.length) return;

  const rows = messageIds.map(id => ({
    user_id: user.id,
    message_type: 'private',
    message_id: String(id)
  }));

  const { error } = await supabase
    .from('cc_hidden_messages')
    .upsert(rows, {
      onConflict: 'user_id,message_type,message_id'
    });

  if (error) throw error;
}

export async function clearPrivateChat(otherUserId) {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('cc_messages')
    .select('id')
    .or(
      `and(sender_id.eq.${user.id},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${user.id})`
    );

  if (error) throw error;

  await hideMultiplePrivateMessages((data || []).map(item => item.id));
}

export async function searchPrivateMessages(otherUserId, searchText) {
  const messages = await getMessages(otherUserId);
  const query = (searchText || '').trim().toLowerCase();

  if (!query) return messages;

  return messages.filter(message =>
    (message.message_text || '').toLowerCase().includes(query)
  );
}

export async function markMessageAsRead(messageId) {
  const { data, error } = await supabase
    .from('cc_messages')
    .update({ is_read: true })
    .eq('id', messageId)
    .select()
    .single();

  if (error) throw error;

  return data;
}
