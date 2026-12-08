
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
        .select('id, full_name, username, university, department, bio')
        .order('full_name', { ascending: true });

      if (error) {
        setError(error.message);
      } else {
        setStudents(data || []);
      }

      setLoading(false);
    }

    loadStudents();
  }, []);

  if (loading) return <p>Loading students...</p>;

  return (
    <div className="welcome-card">
      <h1>Student Directory 👥</h1>
      <p>Discover students in your community.</p>

      {error && <p>{error}</p>}

      {!error && students.length === 0 && (
        <p>No students registered yet.</p>
      )}

      <div className="stats">
        {students.map(student => (
          <div className="stat-card" key={student.id}>
            <h2>{student.full_name || 'Student'}</h2>
            <p>@{student.username || 'No username'}</p>
            <p>{student.university || 'University not added'}</p>
            <p>{student.department || 'Department not added'}</p>
            <p>{student.bio || 'No bio yet.'}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
