
import { supabase } from './supabase.js';

export async function getMessages(otherUserId) {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('Please sign in.');

  const { data, error } = await supabase
    .from('cc_messages')
    .select('*')
    .or(
      `and(sender_id.eq.${user.id},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${user.id})`
    )
    .order('created_at', { ascending: true });

  if (error) throw error;

  return data || [];
}

export async function sendMessage(receiverId, messageText) {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('Please sign in.');

  if (receiverId === user.id) {
    throw new Error('You cannot message yourself.');
  }

  const text = messageText.trim();

  if (!text) {
    throw new Error('Message cannot be empty.');
  }

  const { data, error } = await supabase
    .from('cc_messages')
    .insert({
      sender_id: user.id,
      receiver_id: receiverId,
      message_text: text,
      is_read: false
    })
    .select()
    .single();

  if (error) throw error;

  return data;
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
