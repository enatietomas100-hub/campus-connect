
import { supabase } from './supabase.js';

const BUCKET = 'campus-photos';

export async function uploadPhoto(file, caption = '') {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error('Please sign in.');

  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'image/webp'
  ];

  if (!allowedTypes.includes(file.type)) {
    throw new Error('Only JPG, PNG and WebP images are allowed.');
  }

  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be 5 MB or smaller.');
  }

  const extension = file.type === 'image/jpeg'
    ? 'jpg'
    : file.type.split('/')[1];

  const filePath =
    `${user.id}/${crypto.randomUUID()}.${extension}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(filePath, file, {
      contentType: file.type,
      upsert: false
    });

  if (uploadError) throw uploadError;

  const { data: urlData, error: urlError } =
    await supabase.storage
      .from(BUCKET)
      .createSignedUrl(filePath, 60 * 60);

  if (urlError) throw urlError;

  const { data: post, error: postError } = await supabase
    .from('cc_posts')
    .insert({
      user_id: user.id,
      image_url: filePath,
      caption
    })
    .select()
    .single();

  if (postError) {
    await supabase.storage.from(BUCKET).remove([filePath]);
    throw postError;
  }

  return {
    ...post,
    signedUrl: urlData.signedUrl
  };
}

export async function getPosts() {
  const { data, error } = await supabase
    .from('cc_posts')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;

  if (data.length === 0) return [];

  const userIds = [...new Set(data.map(post => post.user_id))];

  const { data: profiles, error: profileError } = await supabase
    .from('cc_profiles')
    .select('id, full_name, username')
    .in('id', userIds);

  if (profileError) throw profileError;

  const profileMap = new Map(
    profiles.map(profile => [
      profile.id,
      profile.full_name || profile.username || 'CampusConnect student'
    ])
  );

  return Promise.all(data.map(async post => {
    const { data: urlData, error: urlError } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(post.image_url, 60 * 60);

    if (urlError) throw urlError;

    return {
      ...post,
      signedUrl: urlData.signedUrl,
      authorName: profileMap.get(post.user_id) || 'CampusConnect student'
    };
  }));
}
export async function deletePost(post) {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || user.id !== post.user_id) {
    throw new Error('You can only delete your own post.');
  }

  const { error: postError } = await supabase
    .from('cc_posts')
    .delete()
    .eq('id', post.id);

  if (postError) throw postError;

  const { error: fileError } = await supabase.storage
    .from(BUCKET)
    .remove([post.image_url]);

  if (fileError) throw fileError;
}
