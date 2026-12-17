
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

  function handlePhotoChange(e) {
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
  }

  if (loading) return <p>Loading profile...</p>;

  return (
    <section className="profile-container">

      <div className="profile-header">
        <h2>My Profile</h2>
        <p>Manage your personal information and profile photo.</p>
      </div>

      <form className="profile-form" onSubmit={saveProfile}>

        <div className="profile-photo-section">

          <div className="profile-photo-preview">
            {preview ? (
              <img src={preview} alt="Profile" />
            ) : (
              <span>👤</span>
            )}
          </div>

          <div className="profile-photo-details">
            <strong>Profile photo</strong>
            <p>Choose a clear photo. Maximum size: 5 MB.</p>

            <label
              htmlFor="profile-photo"
              className="profile-upload-button"
            >
              Choose photo
            </label>

            <input
              id="profile-photo"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handlePhotoChange}
            />
          </div>

        </div>

        <div className="profile-divider"></div>

        <h3 className="profile-section-title">
          Personal Information
        </h3>

        <div className="profile-field">
          <label htmlFor="full-name">Full name</label>
          <input
            id="full-name"
            type="text"
            placeholder="Enter your full name"
            value={profile.full_name}
            onChange={e => setProfile({
              ...profile,
              full_name: e.target.value
            })}
          />
        </div>

        <div className="profile-field">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            type="text"
            placeholder="Enter your username"
            value={profile.username}
            onChange={e => setProfile({
              ...profile,
              username: e.target.value
            })}
          />
        </div>

        <div className="profile-field">
          <label htmlFor="university">University</label>
          <input
            id="university"
            type="text"
            placeholder="Enter your university"
            value={profile.university}
            onChange={e => setProfile({
              ...profile,
              university: e.target.value
            })}
          />
        </div>

        <div className="profile-field">
          <label htmlFor="department">Department</label>
          <input
            id="department"
            type="text"
            placeholder="Enter your department"
            value={profile.department}
            onChange={e => setProfile({
              ...profile,
              department: e.target.value
            })}
          />
        </div>

        <div className="profile-field">
          <label htmlFor="bio">Bio</label>
          <textarea
            id="bio"
            rows="4"
            placeholder="Write something about yourself..."
            value={profile.bio}
            onChange={e => setProfile({
              ...profile,
              bio: e.target.value
            })}
          />
        </div>

        <button
          type="submit"
          className="profile-save-button"
          disabled={saving}
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>

      </form>

      {message && (
        <p className="profile-message" role="status">
          {message}
        </p>
      )}

    </section>
  );
}
