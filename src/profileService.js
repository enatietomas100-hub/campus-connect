
import { supabase } from './supabase.js';

export async function getMyProfile() {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('User is not signed in.');

  const { data, error } = await supabase
    .from('cc_profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (error) throw error;

  return data;
}

export async function updateMyProfile(profile) {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('User is not signed in.');

  const { data, error } = await supabase
    .from('cc_profiles')
    .update({
      full_name: profile.full_name,
      username: profile.username,
      university: profile.university,
      department: profile.department,
      bio: profile.bio
    })
    .eq('id', user.id)
    .select()
    .single();

  if (error) throw error;

  return data;
}
