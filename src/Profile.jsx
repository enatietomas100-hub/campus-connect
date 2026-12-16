
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';

export default function Profile() {
  const [profile, setProfile] = useState({
    full_name: '',
    username: '',
    university: '',
    department: '',
    bio: '',
    avatar_url: ''
  });

  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadProfile();
  }, []);

  async function loadProfile() {
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      setMessage('Please sign in first.');
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from('cc_profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      setMessage(error.message);
    } else if (data) {
      setProfile({
        full_name: data.full_name || '',
        username: data.username || '',
        university: data.university || '',
        department: data.department || '',
        bio: data.bio || '',
        avatar_url: data.avatar_url || ''
      });

      if (data.avatar_url) {
        if (data.avatar_url.startsWith('http')) {
          setPreview(data.avatar_url);
        } else {
          const { data: imageData, error: imageError } =
            await supabase.storage
              .from('portfolio-media')
              .createSignedUrl(data.avatar_url, 3600);

          if (!imageError && imageData) {
            setPreview(imageData.signedUrl);
          }
        }
      }
    }

    setLoading(false);
  }

  async function saveProfile(e) {
    e.preventDefault();
    setSaving(true);
    setMessage('');

    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      setMessage('Please sign in first.');
      setSaving(false);
      return;
    }

    let avatarUrl = profile.avatar_url;

    if (photo) {
      const extension = photo.name.split('.').pop().toLowerCase();
      const filePath = `profile/${user.id}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from('portfolio-media')
        .upload(filePath, photo, {
          upsert: true,
          contentType: photo.type
        });

      if (uploadError) {
        setMessage('Photo upload failed: ' + uploadError.message);
        setSaving(false);
        return;
      }

      avatarUrl = filePath;
    }

    const { error } = await supabase
      .from('cc_profiles')
      .upsert({
        id: user.id,
        ...profile,
        avatar_url: avatarUrl
      });

    if (error) {
      setMessage(error.message);
    } else {
      setProfile({ ...profile, avatar_url: avatarUrl });

      if (avatarUrl) {
        const { data: imageData } = await supabase.storage
          .from('portfolio-media')
          .createSignedUrl(avatarUrl, 3600);

        if (imageData) {
          setPreview(imageData.signedUrl);
        }
      }

      setPhoto(null);
      setMessage('Profile and photo saved successfully!');
    }

    setSaving(false);
  }

  if (loading) return <p>Loading profile...</p>;

  return (
    <section className="welcome-card">
      <h2>My Profile</h2>

      <form onSubmit={saveProfile}>

        <div className="profile-photo-upload">
          <div className="profile-photo-preview">
            {preview ? (
              <img
                src={preview}
                alt="Profile"
                className="profile-preview"
              />
            ) : (
              <span className="profile-placeholder">👤</span>
            )}
          </div>

          <label htmlFor="profile-photo">
            Choose profile photo
          </label>

          <input
            id="profile-photo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={e => {
              const file = e.target.files?.[0];

              if (!file) return;

              if (!file.type.startsWith('image/')) {
                setMessage('Please select an image.');
                return;
              }

              if (file.size > 5 * 1024 * 1024) {
                setMessage('Photo must be 5 MB or smaller.');
                return;
              }

              setPhoto(file);
              setPreview(URL.createObjectURL(file));
              setMessage('');
            }}
          />
        </div>

        <label>Full name</label>
        <input
          value={profile.full_name}
          onChange={e => setProfile({
            ...profile,
            full_name: e.target.value
          })}
        />

        <label>Username</label>
        <input
          value={profile.username}
          onChange={e => setProfile({
            ...profile,
            username: e.target.value
          })}
        />

        <label>University</label>
        <input
          value={profile.university}
          onChange={e => setProfile({
            ...profile,
            university: e.target.value
          })}
        />

        <label>Department</label>
        <input
          value={profile.department}
          onChange={e => setProfile({
            ...profile,
            department: e.target.value
          })}
        />

        <label>Bio</label>
        <textarea
          value={profile.bio}
          onChange={e => setProfile({
            ...profile,
            bio: e.target.value
          })}
        />

        <button type="submit" disabled={saving}>
          {saving ? 'Saving...' : 'Save Profile'}
        </button>

      </form>

      {message && <p role="status">{message}</p>}
    </section>
  );
}
