
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { getFriends, sendFriendRequest, respondToFriendRequest, removeFriend } from './friendService.js';

export default function Friends() {
  const [students, setStudents] = useState([]);
  const [friendships, setFriendships] = useState([]);
  const [userId, setUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  async function loadData() {
    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      setUserId(user.id);

      const [friends, profiles] = await Promise.all([
        getFriends(),
        supabase.from('cc_profiles').select('*')
      ]);

      if (profiles.error) throw profiles.error;

      setFriendships(friends);
      setStudents(profiles.data.filter(p => p.id !== user.id));
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function sendRequest(id) {
    try {
      await sendFriendRequest(id);
      setMessage('Friend request sent!');
      await loadData();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function respond(id) {
    try {
      await respondToFriendRequest(id, 'accepted');
      setMessage('Friend request accepted!');
      await loadData();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function remove(id) {
    try {
      await removeFriend(id);
      setMessage('Friendship removed.');
      await loadData();
    } catch (error) {
      setMessage(error.message);
    }
  }

  if (loading) return <p>Loading friends...</p>;

  const isFriend = id =>
    friendships.some(f =>
      f.status === 'accepted' &&
      (f.requester_id === id || f.receiver_id === id)
    );

  const pendingRequest = id =>
    friendships.find(f =>
      f.status === 'pending' &&
      f.requester_id === id &&
      f.receiver_id === userId
    );

  const hasRequest = id =>
    friendships.some(f =>
      f.status === 'pending' &&
      f.requester_id === userId &&
      f.receiver_id === id
    );

  return (
    <div className="friends-page">
      <h1>My Friends 👥</h1>
      <p>Connect with students in your university community.</p>

      {message && <p>{message}</p>}

      <h2>Student Directory</h2>

      {students.map(student => {
        const request = pendingRequest(student.id);

        return (
          <div className="stat-card" key={student.id}>
            <h3>{student.full_name || 'Student'}</h3>
            <p>@{student.username || 'student'}</p>
            <p>{student.university || 'University not added'}</p>
            <p>{student.department || 'Department not added'}</p>

            {isFriend(student.id) ? (
              <button onClick={() => {
                const friendship = friendships.find(f =>
                  f.status === 'accepted' &&
                  (f.requester_id === student.id ||
                   f.receiver_id === student.id)
                );
                if (friendship) remove(friendship.id);
              }}>
                Remove Friend
              </button>
            ) : request ? (
              <button onClick={() => respond(request.id)}>
                Accept Request
              </button>
            ) : hasRequest(student.id) ? (
              <button disabled>Request Sent</button>
            ) : (
              <button onClick={() => sendRequest(student.id)}>
                Add Friend
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
