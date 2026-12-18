
import { supabase } from './supabase.js';

export async function getFriends() {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error('Please sign in.');

  const { data, error } = await supabase
    .from('cc_friends')
    .select('*')
    .or(`requester_id.eq.${user.id},receiver_id.eq.${user.id}`);

  if (error) throw error;

  return data || [];
}

export async function sendFriendRequest(receiverId) {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error('Please sign in.');

  if (receiverId === user.id) {
    throw new Error('You cannot send a request to yourself.');
  }

  const { data, error } = await supabase
    .from('cc_friends')
    .insert({
      requester_id: user.id,
      receiver_id: receiverId,
      status: 'pending'
    })
    .select()
    .single();

  if (error) throw error;

  return data;
}


export async function respondToFriendRequest(requestId, status) {
  if (status === 'delete') {
    const { error } = await supabase
      .from('cc_friends')
      .delete()
      .eq('id', requestId);

    if (error) throw error;

    return true;
  }

  if (status !== 'accepted') {
    throw new Error('Invalid response.');
  }

  const { data, error } = await supabase
    .from('cc_friends')
    .update({ status: 'accepted' })
    .eq('id', requestId)
    .select()
    .single();

  if (error) throw error;

  return data;
}


export async function removeFriend(friendshipId) {
  const { error } = await supabase
    .from('cc_friends')
    .delete()
    .eq('id', friendshipId);

  if (error) throw error;
}
