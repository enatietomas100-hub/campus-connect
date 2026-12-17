
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import {
  getFriends,
  sendFriendRequest,
  respondToFriendRequest,
  removeFriend
} from './friendService.js';

export default function Friends() {
  const [students, setStudents] = useState([]);
  const [friendships, setFriendships] = useState([]);
  const [userId, setUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [message, setMessage] = useState('');

  async function loadData() {
    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Please sign in.');

      setUserId(user.id);

      const [friends, profiles] = await Promise.all([
        getFriends(),
        supabase
          .from('cc_profiles')
          .select('id, full_name, username, university, department, bio, avatar_url')
      ]);

      if (profiles.error) throw profiles.error;

      const formattedStudents = await Promise.all(
        (profiles.data || [])
          .filter(p => p.id !== user.id)
          .map(async student => {
            let photoUrl = '';

            if (student.avatar_url?.startsWith('http')) {
              photoUrl = student.avatar_url;
            } else if (student.avatar_url) {
              const path = student.avatar_url.includes('/')
                ? student.avatar_url
                : `profile/${student.avatar_url}`;

              const { data } = await supabase.storage
                .from('portfolio-media')
                .createSignedUrl(path, 3600);

              photoUrl = data?.signedUrl || '';
            }

            return { ...student, photoUrl };
          })
      );

      setFriendships(friends);
      setStudents(formattedStudents);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function runAction(id, action) {
    setBusyId(id);
    setMessage('');

    try {
      await action();
      await loadData();
    } catch (error) {
      setMessage(error.message);
      setBusyId('');
    }
  }

  const incomingRequests = friendships.filter(
    f => f.status === 'pending' && f.receiver_id === userId
  );

  const outgoingRequests = friendships.filter(
    f => f.status === 'pending' && f.requester_id === userId
  );

  const acceptedFriends = friendships.filter(
    f => f.status === 'accepted'
  );

  const friendIds = acceptedFriends.map(f =>
    f.requester_id === userId ? f.receiver_id : f.requester_id
  );

  const findStudent = id => students.find(s => s.id === id);

  function StudentCard({ student, children }) {
    return (
      <div className="friend-card">
        <div className="friend-avatar">
          {student?.photoUrl ? (
            <img src={student.photoUrl} alt="Student profile" />
          ) : (
            <span>👤</span>
          )}
        </div>

        <div className="friend-info">
          <h3>{student?.full_name || 'Student'}</h3>
          <p>@{student?.username || 'student'}</p>
          <p>{student?.university || 'University not added'}</p>
          <p>{student?.department || 'Department not added'}</p>
        </div>

        <div className="friend-actions">
          {children}
        </div>
      </div>
    );
  }

  if (loading) return <p>Loading friends...</p>;

  return (
    <div className="friends-page">

      <header className="friends-header">
        <h1>My Friends 👥</h1>
        <p>Connect with students in your university community.</p>
      </header>

      {message && (
        <p className="friends-message" role="status">{message}</p>
      )}

      <section className="friends-section">
        <h2>Incoming Requests ({incomingRequests.length})</h2>

        {incomingRequests.length === 0 ? (
          <p>No incoming friend requests.</p>
        ) : (
          incomingRequests.map(request => {
            const student = findStudent(request.requester_id);

            return (
              <StudentCard key={request.id} student={student}>
                <button
                  disabled={busyId === request.id}
                  onClick={() => runAction(request.id, () =>
                    respondToFriendRequest(request.id, 'accepted')
                  )}
                >
                  Accept
                </button>

                <button
                  className="friend-reject"
                  disabled={busyId === request.id}
                  onClick={() => runAction(request.id, () =>
                    respondToFriendRequest(request.id, 'rejected')
                  )}
                >
                  Reject
                </button>
              </StudentCard>
            );
          })
        )}
      </section>

      <section className="friends-section">
        <h2>My Friends ({acceptedFriends.length})</h2>

        {acceptedFriends.length === 0 ? (
          <p>You haven't added any friends yet.</p>
        ) : (
          acceptedFriends.map(friendship => {
            const otherId = friendship.requester_id === userId
              ? friendship.receiver_id
              : friendship.requester_id;

            return (
              <StudentCard
                key={friendship.id}
                student={findStudent(otherId)}
              >
                <button
                  className="friend-remove"
                  disabled={busyId === friendship.id}
                  onClick={() => runAction(friendship.id, () =>
                    removeFriend(friendship.id)
                  )}
                >
                  Remove Friend
                </button>
              </StudentCard>
            );
          })
        )}
      </section>

      <section className="friends-section">
        <h2>Sent Requests ({outgoingRequests.length})</h2>

        {outgoingRequests.length === 0 ? (
          <p>You haven't sent any requests.</p>
        ) : (
          outgoingRequests.map(request => (
            <StudentCard
              key={request.id}
              student={findStudent(request.receiver_id)}
            >
              <button disabled>Request Sent</button>
            </StudentCard>
          ))
        )}
      </section>

      <section className="friends-section">
        <h2>Student Directory ({students.length})</h2>

        {students.length === 0 ? (
          <p>No other students registered yet.</p>
        ) : (
          students.map(student => {
            const existing = friendships.some(f =>
              (f.requester_id === student.id &&
                f.receiver_id === userId) ||
              (f.requester_id === userId &&
                f.receiver_id === student.id)
            );

            const isFriend = friendIds.includes(student.id);

            return (
              <StudentCard key={student.id} student={student}>
                {isFriend ? (
                  <button disabled>Already Friends</button>
                ) : existing ? (
                  <button disabled>Request Pending</button>
                ) : (
                  <button
                    disabled={busyId === student.id}
                    onClick={() => runAction(student.id, () =>
                      sendFriendRequest(student.id)
                    )}
                  >
                    Add Friend
                  </button>
                )}
              </StudentCard>
            );
          })
        )}
      </section>

    </div>
  );
}
