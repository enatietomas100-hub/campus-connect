
import { supabase } from './supabase.js';

export async function getStudyGroups() {
  const { data, error } = await supabase
    .from('cc_study_groups')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data;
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
  return data;
}

export async function sendGroupMessage(groupId, message) {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('Please sign in.');

  const { data, error } = await supabase
    .from('cc_group_messages')
    .insert({
      group_id: groupId,
      sender_id: user.id,
      message: message.trim()
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}
