
import React, { useEffect, useState } from 'react';
import {
  getMyProfile,
  updateMyProfile
} from './profileService.js';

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
    async function loadProfile() {
      try {
        const data = await getMyProfile();
        setProfile({
          full_name: data.full_name || '',
          username: data.username || '',
          university: data.university || '',
          department: data.department || '',
          bio: data.bio || ''
        });
      } catch (error) {
        setMessage(error.message);
      } finally {
        setLoading(false);
      }
    }

    loadProfile();
  }, []);

  function handleChange(event) {
    setProfile({
      ...profile,
      [event.target.name]: event.target.value
    });
  }

  async function handleSave(event) {
    event.preventDefault();
    setMessage('');

    try {
      await updateMyProfile(profile);
      setMessage('Profile updated successfully!');
    } catch (error) {
      setMessage(error.message);
    }
  }

  if (loading) return <p>Loading profile...</p>;

  return (
    <div className="welcome-card">
      <h1>My Student Profile</h1>

      <form onSubmit={handleSave}>
        {[
          ['full_name', 'Full Name'],
          ['username', 'Username'],
          ['university', 'University'],
          ['department', 'Department'],
          ['bio', 'About Me']
        ].map(([name, label]) => (
          <div key={name}>
            <label>{label}</label>
            {name === 'bio' ? (
              <textarea
                name={name}
                value={profile[name]}
                onChange={handleChange}
              />
            ) : (
              <input
                name={name}
                value={profile[name]}
                onChange={handleChange}
              />
            )}
          </div>
        ))}

        <button type="submit" className="primary-btn">
          Save Profile
        </button>
      </form>

      {message && <p>{message}</p>}
    </div>
  );
}
