
import { supabase } from './supabase.js';

export async function getTimetable() {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error('Please sign in.');

  const { data, error } = await supabase
    .from('cc_timetable')
    .select('*')
    .eq('user_id', user.id)
    .order('day_of_week')
    .order('start_time');

  if (error) throw error;

  return data;
}

export async function addClass(classData) {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error('Please sign in.');

  const { data, error } = await supabase
    .from('cc_timetable')
    .insert({
      ...classData,
      user_id: user.id
    })
    .select()
    .single();

  if (error) throw error;

  return data;
}

export async function updateClass(id, classData) {
  const { data, error } = await supabase
    .from('cc_timetable')
    .update(classData)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;

  return data;
}

export async function deleteClass(id) {
  const { error } = await supabase
    .from('cc_timetable')
    .delete()
    .eq('id', id);

  if (error) throw error;
}
