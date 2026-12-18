
import React, { useEffect, useState, useRef } from 'react';
import { supabase } from './supabase.js';

import {
  getMessages,
  sendMessage,
  markMessageAsRead,
  editPrivateMessage,
  deletePrivateMessage,
  hidePrivateMessage,
  hideMultiplePrivateMessages,
  clearPrivateChat,
  searchPrivateMessages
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
  const [replyTo, setReplyTo] = useState(null);
  const [searchText, setSearchText] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    async function loadStudents() {
      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError) throw authError;
        if (!authData.user) throw new Error('Please sign in again.');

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

        await Promise.all(studentList.map(async student => {
          if (!student.avatar_url) return;

          const { data: photoData, error: photoError } =
            await supabase.storage
              .from('portfolio-media')
              .createSignedUrl(student.avatar_url, 3600);

          if (!photoError && photoData) {
            photos[student.id] = photoData.signedUrl;
          }
        }));

        setStudentPhotos(photos);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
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

        const unread = data.filter(item =>
          item.receiver_id === user.id && !item.is_read
        );

        for (const item of unread) {
          await markMessageAsRead(item.id);
        }

        if (!active) return;

        setMessages(data.map(item =>
          unread.some(unreadItem => unreadItem.id === item.id)
            ? { ...item, is_read: true }
            : item
        ));

        setSelectedIds([]);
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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: 'smooth'
    });
  }, [messages]);

  async function refreshMessages() {
    if (!selected) return;
    const data = await getMessages(selected.id);
    setMessages(data);
  }

  async function handleSend(event) {
    event.preventDefault();

    if (!selected || !messageText.trim() || sending) return;

    try {
      setError('');
      setSending(true);

      await sendMessage(
        selected.id,
        messageText,
        replyTo?.id || null
      );

      setMessageText('');
      setReplyTo(null);

      await refreshMessages();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function handleEdit(item) {
    const nextText = window.prompt(
      'Edit your message:',
      item.message_text || ''
    );

    if (nextText === null) return;

    try {
      await editPrivateMessage(item.id, nextText);
      await refreshMessages();
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteForEveryone(item) {
    if (!window.confirm('Delete this message for everyone?')) return;

    try {
      await deletePrivateMessage(item.id);
      await refreshMessages();
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleHide(item) {
    try {
      await hidePrivateMessage(item.id);
      await refreshMessages();

      setSelectedIds(ids =>
        ids.filter(id => id !== item.id)
      );
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteSelected() {
    if (!selectedIds.length) return;

    if (!window.confirm(
      `Hide ${selectedIds.length} selected messages for yourself?`
    )) return;

    try {
      await hideMultiplePrivateMessages(selectedIds);
      await refreshMessages();
      setSelectedIds([]);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleClearChat() {
    if (!selected) return;

    if (!window.confirm(
      'Clear this chat history for yourself? Other participants will still see their messages.'
    )) return;

    try {
      await clearPrivateChat(selected.id);
      await refreshMessages();
      setSelectedIds([]);
      setReplyTo(null);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSearch(value) {
    setSearchText(value);

    if (!selected) return;

    try {
      const results = await searchPrivateMessages(
        selected.id,
        value
      );

      setMessages(results);
    } catch (err) {
      setError(err.message);
    }
  }

  function toggleSelected(id) {
    setSelectedIds(current =>
      current.includes(id)
        ? current.filter(itemId => itemId !== id)
        : [...current, id]
    );
  }

  if (loading) {
    return <p>Loading messages...</p>;
  }

  return (
    <div className="welcome-card">

      <h1>Private Messages 💬</h1>

      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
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
            onClick={() => {
              setSelected(student);
              setSearchText('');
              setReplyTo(null);
              setSelectedIds([]);
            }}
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

          <div className="message-management-toolbar">
            <input
              value={searchText}
              onChange={event => handleSearch(event.target.value)}
              placeholder="Search messages..."
              aria-label="Search messages"
            />

            <button
              type="button"
              onClick={handleClearChat}
            >
              Clear chat
            </button>

            <button
              type="button"
              onClick={handleDeleteSelected}
              disabled={!selectedIds.length}
            >
              Delete selected ({selectedIds.length})
            </button>
          </div>

          <div className="messages-list">

            {messages.length === 0 ? (
              <p>No messages found. Start the conversation!</p>
            ) : (
              messages.map(item => {
                const own = item.sender_id === user.id;
                const deleted = Boolean(item.deleted_at);

                const reply = item.reply_to_id
                  ? messages.find(message =>
                      String(message.id) === String(item.reply_to_id)
                    )
                  : null;

                return (
                  <div
                    key={item.id}
                    className={
                      own
                        ? 'message-bubble own-message'
                        : 'message-bubble received-message'
                    }
                  >

                    <label className="message-select-control">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(item.id)}
                        onChange={() => toggleSelected(item.id)}
                      />
                      Select
                    </label>

                    {reply && !deleted && (
                      <div className="message-reply-preview">
                        Reply to: {
                          reply.deleted_at
                            ? 'Deleted message'
                            : (reply.message_text || 'Message')
                        }
                      </div>
                    )}

                    <p>
                      <strong>
                        {own ? 'You' : 'Student'}:
                      </strong>{' '}

                      {deleted
                        ? 'This message was deleted.'
                        : item.message_text}

                      {item.edited_at && !deleted && (
                        <small> (edited)</small>
                      )}
                    </p>

                    <small>
                      {new Date(item.created_at).toLocaleString()}

                      {own && !deleted && (
                        item.is_read
                          ? ' · Read ✓✓'
                          : ' · Sent ✓'
                      )}
                    </small>

                    {!deleted && (
                      <div className="message-actions">

                        <button
                          type="button"
                          onClick={() => setReplyTo(item)}
                        >
                          Reply
                        </button>

                        {own && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleEdit(item)}
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteForEveryone(item)}
                            >
                              Delete for everyone
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => handleHide(item)}
                        >
                          Delete for me
                        </button>

                      </div>
                    )}

                  </div>
                );
              })
            )}

            <div ref={messagesEndRef} />

          </div>

          {replyTo && (
            <div className="message-replying-to">
              Replying to: {replyTo.message_text || 'Message'}

              <button
                type="button"
                onClick={() => setReplyTo(null)}
              >
                Cancel reply
              </button>
            </div>
          )}

          <form onSubmit={handleSend}>
            <input
              value={messageText}
              onChange={event => setMessageText(event.target.value)}
              placeholder={
                replyTo ? 'Write your reply...' : 'Write a message...'
              }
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
