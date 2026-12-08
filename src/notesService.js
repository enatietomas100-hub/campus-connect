
import { supabase } from './supabase.js';

export async function getNotes() {
  const { data, error } = await supabase
    .from('cc_notes')
    .select('*')
    .order('is_pinned', { ascending: false })
    .order('updated_at', { ascending: false });

  if (error) throw error;

  return data;
}

export async function addNote(note) {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error('Please sign in.');

  const { data, error } = await supabase
    .from('cc_notes')
    .insert({
      ...note,
      user_id: user.id
    })
    .select()
    .single();

  if (error) throw error;

  return data;
}

export async function updateNote(id, note) {
  const { data, error } = await supabase
    .from('cc_notes')
    .update({
      ...note,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;

  return data;
}

export async function deleteNote(id) {
  const { error } = await supabase
    .from('cc_notes')
    .delete()
    .eq('id', id);

  if (error) throw error;
}

export async function togglePin(id, isPinned) {
  const { error } = await supabase
    .from('cc_notes')
    .update({
      is_pinned: !isPinned,
      updated_at: new Date().toISOString()
    })
    .eq('id', id);

  if (error) throw error;
}
