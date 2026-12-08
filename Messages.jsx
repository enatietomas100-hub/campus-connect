
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import {
  getMessages,
  sendMessage,
  markMessageAsRead
} from './messageService.js';

export default function Messages() {
  const [user, setUser] = useState(null);
  const [students, setStudents] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadStudents() {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        setError('Please sign in again.');
        setLoading(false);
        return;
      }

      setUser(authData.user);

      const { data, error } = await supabase
        .from('cc_profiles')
        .select('id, full_name, username')
        .neq('id', authData.user.id)
        .order('full_name');

      if (error) {
        setError(error.message);
      } else {
        setStudents(data || []);
      }

      setLoading(false);
    }

    loadStudents();
  }, []);

  useEffect(() => {
    if (!selected || !user) return;

    let active = true;

    async function loadConversation() {
      try {
        const data = await getMessages(selected.id);

        if (!active) return;

        setMessages(data);

        const unread = data.filter(
          item =>
            item.receiver_id === user.id &&
            !item.is_read
        );

        for (const item of unread) {
          await markMessageAsRead(item.id);
        }
      } catch (err) {
        if (active) setError(err.message);
      }
    }

    loadConversation();

    const channel = supabase
      .channel('messages-' + selected.id)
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

  async function handleSend(event) {
    event.preventDefault();

    if (!selected || !messageText.trim()) return;

    try {
      setError('');
      await sendMessage(selected.id, messageText);
      setMessageText('');
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <p>Loading messages...</p>;

  return (
    <div className="welcome-card">
      <h1>Private Messages 💬</h1>

      {error && <p>{error}</p>}

      <h3>Students</h3>

      {students.length === 0 && (
        <p>No other students registered yet.</p>
      )}

      <div className="stats">
        {students.map(student => (
          <button
            key={student.id}
            className="stat-card"
            onClick={() => setSelected(student)}
          >
            {student.full_name || student.username || 'Student'}
          </button>
        ))}
      </div>

      {selected && (
        <div className="welcome-card">
          <h2>
            Chat with {selected.full_name || 'Student'}
          </h2>

          <div>
            {messages.map(item => (
              <div key={item.id}>
                <p>
                  <strong>
                    {item.sender_id === user.id ? 'You' : 'Student'}:
                  </strong>{' '}
                  {item.message_text}
                </p>
                <small>
                  {new Date(item.created_at).toLocaleString()}
                  {item.sender_id === user.id && item.is_read
                    ? ' · Read'
                    : ''}
                </small>
              </div>
            ))}
          </div>

          <form onSubmit={handleSend}>
            <input
              value={messageText}
              onChange={event => setMessageText(event.target.value)}
              placeholder="Write a message..."
            />

            <button type="submit" className="primary-btn">
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
