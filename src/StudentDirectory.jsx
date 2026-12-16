

import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';

export default function StudentDirectory() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadStudents() {
      const { data, error } = await supabase
        .from('cc_profiles')
        .select(
          'id, full_name, username, university, department, bio, avatar_url'
        )
        .order('full_name', { ascending: true });

      if (error) {
        setError(error.message);
        setLoading(false);
        return;
      }

      const updatedStudents = await Promise.all(
        (data || []).map(async (student) => {
          let photoUrl = '';

          if (student.avatar_url) {
            const avatar = student.avatar_url.trim();

            if (avatar.startsWith('http://') ||
                avatar.startsWith('https://')) {
              photoUrl = avatar;
            } else {
              let path = avatar.replace(/^portfolio-media\//, '');

              if (!path.includes('/')) {
                path = `profile/${path}`;
              }

              const { data: imageData, error: imageError } =
                await supabase.storage
                  .from('portfolio-media')
                  .createSignedUrl(path, 3600);

              if (!imageError) {
                photoUrl = imageData.signedUrl;
              }
            }
          }

          return { ...student, photoUrl };
        })
      );

      setStudents(updatedStudents);
      setLoading(false);
    }

    loadStudents();
  }, []);

  if (loading) return <p>Loading students...</p>;

  return (
    <div className="welcome-card directory-container">
      <h1>Student Directory 👥</h1>
      <p>Discover students in your community.</p>

      {error && <p className="directory-error">{error}</p>}

      {!error && students.length === 0 && (
        <p>No students registered yet.</p>
      )}

      <div className="directory-grid">
        {students.map((student) => (
          <div className="directory-card" key={student.id}>

            <div className="directory-avatar">
              {student.photoUrl ? (
                <img
                  src={student.photoUrl}
                  alt={student.full_name || 'Student'}
                />
              ) : (
                <span>👤</span>
              )}
            </div>

            <div className="directory-info">
              <h2>{student.full_name || 'Student'}</h2>
              <p className="directory-username">
                @{student.username || 'No username'}
              </p>
              <p>{student.university || 'University not added'}</p>
              <p>{student.department || 'Department not added'}</p>
              <p className="directory-bio">
                {student.bio || 'No bio yet.'}
              </p>
            </div>

          </div>
        ))}
      </div>
    </div>
  );
}
