
import { supabase } from './supabase.js';

const BUCKET = 'note-images';
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

export async function getNotes() {
  const { data, error } = await supabase
    .from('cc_notes')
    .select('*')
    .order('is_pinned', { ascending: false })
    .order('updated_at', { ascending: false });

  if (error) throw error;

  return Promise.all((data || []).map(async note => {
    let imageUrl = null;

    if (note.image_path) {
      const { data: urlData, error: urlError } =
        await supabase.storage
          .from(BUCKET)
          .createSignedUrl(note.image_path, 3600);

      if (!urlError) imageUrl = urlData.signedUrl;
    }

    return { ...note, imageUrl };
  }));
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

export async function uploadNoteImage(noteId, file) {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error('Please sign in.');

  if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPG, PNG or WebP image.');
  }

  if (file.size > MAX_IMAGE_SIZE) {
    throw new Error('Image must be 5 MB or smaller.');
  }

  const extension = file.type === 'image/jpeg'
    ? 'jpg'
    : file.type.split('/')[1];

  const filePath =
    `${user.id}/${noteId}/${crypto.randomUUID()}.${extension}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(filePath, file, {
      contentType: file.type,
      upsert: false
    });

  if (uploadError) throw uploadError;

  const { data: oldNote, error: readError } = await supabase
    .from('cc_notes')
    .select('image_path')
    .eq('id', noteId)
    .single();

  if (readError) {
    await supabase.storage.from(BUCKET).remove([filePath]);
    throw readError;
  }

  const { error: updateError } = await supabase
    .from('cc_notes')
    .update({
      image_path: filePath,
      updated_at: new Date().toISOString()
    })
    .eq('id', noteId);

  if (updateError) {
    await supabase.storage.from(BUCKET).remove([filePath]);
    throw updateError;
  }

  if (oldNote.image_path) {
    await supabase.storage
      .from(BUCKET)
      .remove([oldNote.image_path]);
  }
}

export async function removeNoteImage(noteId) {
  const { data: note, error: readError } = await supabase
    .from('cc_notes')
    .select('image_path')
    .eq('id', noteId)
    .single();

  if (readError) throw readError;

  const { error } = await supabase
    .from('cc_notes')
    .update({
      image_path: null,
      updated_at: new Date().toISOString()
    })
    .eq('id', noteId);

  if (error) throw error;

  if (note.image_path) {
    const { error: storageError } = await supabase.storage
      .from(BUCKET)
      .remove([note.image_path]);

    if (storageError) throw storageError;
  }
}

export async function deleteNote(id) {
  const { data: note, error: readError } = await supabase
    .from('cc_notes')
    .select('image_path')
    .eq('id', id)
    .single();

  if (readError) throw readError;

  const { error } = await supabase
    .from('cc_notes')
    .delete()
    .eq('id', id);

  if (error) throw error;

  if (note.image_path) {
    await supabase.storage
      .from(BUCKET)
      .remove([note.image_path]);
  }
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
