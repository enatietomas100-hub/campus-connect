
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';

export default function Profile() {
  const [profile, setProfile] = useState({
    full_name: '',
    username: '',
    university: '',
    department: '',
    bio: ''
  });

  const [loading, setLoading] = useState(true);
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
        bio: data.bio || ''
      });
    }

    setLoading(false);
  }

  async function saveProfile(e) {
    e.preventDefault();
    setMessage('');

    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      setMessage('Please sign in first.');
      return;
    }

    const { error } = await supabase
      .from('cc_profiles')
      .upsert({
        id: user.id,
        ...profile
      });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage('Profile saved successfully!');
    }
  }

  if (loading) return <p>Loading profile...</p>;

  return (
    <section className="welcome-card">
      <h2>My Profile</h2>

      <form onSubmit={saveProfile}>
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

        <button type="submit">Save Profile</button>
      </form>

      {message && <p role="status">{message}</p>}
    </section>
  );
}
