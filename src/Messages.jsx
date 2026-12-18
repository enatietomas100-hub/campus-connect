
import React, { useEffect, useState, useRef } from 'react';
import { supabase } from './supabase.js';
import {
  getMessages,
  sendMessage,
  markMessageAsRead
} from './messageService.js';

export default function Messages() {
  const messagesEndRef = useRef(null);

  const [user, setUser] = useState(null);
  const [students, setStudents] = useState([]);
  const [studentPhotos, setStudentPhotos] = useState({});
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  // LOAD STUDENTS
  useEffect(() => {
    async function loadStudents() {
      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError) throw authError;

        if (!authData.user) {
          throw new Error('Please sign in again.');
        }

        setUser(authData.user);

        const { data, error } = await supabase
          .from('cc_profiles')
          .select('id, full_name, username, avatar_url')
          .neq('id', authData.user.id)
          .order('full_name');

        if (error) throw error;

        const studentList = data || [];
        setStudents(studentList);

        const photos = {};

        await Promise.all(
          studentList.map(async student => {
            if (!student.avatar_url) return;

            const { data: photoData, error: photoError } =
              await supabase.storage
                .from('portfolio-media')
                .createSignedUrl(student.avatar_url, 3600);

            if (!photoError && photoData) {
              photos[student.id] = photoData.signedUrl;
            }
          })
        );

        setStudentPhotos(photos);

      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    loadStudents();
  }, []);

  // LOAD CONVERSATION
  useEffect(() => {
    if (!selected || !user) return;

    let active = true;

    async function loadConversation() {
      try {
        const data = await getMessages(selected.id);

        if (!active) return;

        const unread = data.filter(
          item =>
            item.receiver_id === user.id &&
            !item.is_read
        );

        for (const item of unread) {
          await markMessageAsRead(item.id);
        }

        if (!active) return;

        setMessages(
          data.map(item =>
            unread.some(unreadItem => unreadItem.id === item.id)
              ? { ...item, is_read: true }
              : item
          )
        );

        setError('');

      } catch (err) {
        if (active) setError(err.message);
      }
    }

    loadConversation();

    const channel = supabase
      .channel(`messages-${user.id}-${selected.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'cc_messages'
        },
        loadConversation
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };

  }, [selected, user]);

  // AUTO SCROLL
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: 'smooth'
    });
  }, [messages]);

  // SEND MESSAGE
  async function handleSend(event) {
    event.preventDefault();

    if (!selected || !messageText.trim() || sending) return;

    try {
      setError('');
      setSending(true);

      await sendMessage(selected.id, messageText);

      setMessageText('');

      const data = await getMessages(selected.id);
      setMessages(data);

    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return <p>Loading messages...</p>;
  }

  return (
    <div className="welcome-card">

      <h1>Private Messages 💬</h1>

      {error && (
        <p className="error-message">{error}</p>
      )}

      <h3>Students</h3>

      {students.length === 0 && (
        <p>No other students registered yet.</p>
      )}

      <div className="messages-students">
        {students.map(student => (
          <button
            key={student.id}
            type="button"
            className={`stat-card ${
              selected?.id === student.id ? 'active' : ''
            }`}
            onClick={() => setSelected(student)}
          >
            {studentPhotos[student.id] ? (
              <img
                src={studentPhotos[student.id]}
                alt="Student profile"
                className="message-student-avatar"
              />
            ) : (
              <span className="message-student-avatar message-avatar-fallback">
                {(student.full_name || student.username || 'S')
                  .charAt(0).toUpperCase()}
              </span>
            )}

            <span>
              {student.full_name || student.username || 'Student'}
            </span>
          </button>
        ))}
      </div>

      {selected && (
        <div className="welcome-card">

          <div className="message-chat-header">
            {studentPhotos[selected.id] ? (
              <img
                src={studentPhotos[selected.id]}
                alt="Student profile"
                className="message-chat-avatar"
              />
            ) : (
              <span className="message-chat-avatar message-avatar-fallback">
                {(selected.full_name || selected.username || 'S')
                  .charAt(0).toUpperCase()}
              </span>
            )}

            <div>
              <h2>
                {selected.full_name || selected.username || 'Student'}
              </h2>
              <small>CampusConnect student</small>
            </div>
          </div>

          <div className="messages-list">

            {messages.length === 0 ? (
              <p>No messages yet. Start the conversation!</p>
            ) : (
              messages.map(item => (
                <div
                  key={item.id}
                  className={
                    item.sender_id === user.id
                      ? 'message-bubble own-message'
                      : 'message-bubble received-message'
                  }
                >
                  <p>
                    <strong>
                      {item.sender_id === user.id ? 'You' : 'Student'}:
                    </strong>{' '}
                    {item.message_text}
                  </p>

                  <small>
                    {new Date(item.created_at).toLocaleString()}

                    {item.sender_id === user.id && (
                      item.is_read
                        ? ' · Read ✓✓'
                        : ' · Sent ✓'
                    )}
                  </small>
                </div>
              ))
            )}

            <div ref={messagesEndRef} />

          </div>

          <form onSubmit={handleSend}>
            <input
              value={messageText}
              onChange={event => setMessageText(event.target.value)}
              placeholder="Write a message..."
              maxLength={2000}
              disabled={sending}
            />

            <button
              type="submit"
              className="primary-btn"
              disabled={sending || !messageText.trim()}
            >
              {sending ? 'Sending...' : 'Send'}
            </button>
          </form>

        </div>
      )}

    </div>
  );
}
