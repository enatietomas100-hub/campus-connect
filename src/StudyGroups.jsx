
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import {
  getStudyGroups,
  createStudyGroup,
  joinStudyGroup,
  leaveStudyGroup,
  getGroupMessages,
  sendGroupMessage
} from './studyGroupService.js';

export default function StudyGroups() {
  const [groups, setGroups] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [userId, setUserId] = useState('');
  const [selectedGroup, setSelectedGroup] = useState(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [messageText, setMessageText] = useState('');
  const [messages, setMessages] = useState([]);

  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');

  async function loadGroups() {
    try {
      const { data: { user }, error: userError } =
        await supabase.auth.getUser();

      if (userError) throw userError;
      if (!user) throw new Error('Please sign in.');

      setUserId(user.id);

      const groupData = await getStudyGroups();

      const { data: memberData, error } = await supabase
        .from('cc_group_members')
        .select('group_id')
        .eq('user_id', user.id);

      if (error) throw error;

      setGroups(groupData || []);
      setMemberships(
        (memberData || []).map(item => item.group_id)
      );
    } catch (error) {
      setNotice(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadGroups();
  }, []);

  useEffect(() => {
    if (!selectedGroup || !userId) return;

    let active = true;

    async function loadMessages() {
      setMessagesLoading(true);

      try {
        const data = await getGroupMessages(selectedGroup.id);

        if (active) setMessages(data || []);
      } catch (error) {
        if (active) setNotice(error.message);
      } finally {
        if (active) setMessagesLoading(false);
      }
    }

    loadMessages();

    const channel = supabase
      .channel(`group-messages-${selectedGroup.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'cc_group_messages',
          filter: `group_id=eq.${selectedGroup.id}`
        },
        payload => {
          setMessages(current => {
            const exists = current.some(
              item => item.id === payload.new.id
            );

            if (exists) return current;

            return [...current, payload.new];
          });
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [selectedGroup, userId]);

  async function handleCreate(event) {
    event.preventDefault();

    try {
      setNotice('');

      if (!name.trim()) {
        setNotice('Enter a group name.');
        return;
      }

      const group = await createStudyGroup(name, description);

      // Automatically join the group you created.
      await joinStudyGroup(group.id);

      setName('');
      setDescription('');
      setNotice('Study group created successfully!');

      await loadGroups();
      setSelectedGroup(group);
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function handleJoin(group) {
    try {
      setNotice('');

      await joinStudyGroup(group.id);
      await loadGroups();

      setSelectedGroup(group);
      setNotice('You joined the study group!');
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function handleLeave(groupId) {
    try {
      setNotice('');

      await leaveStudyGroup(groupId);

      if (selectedGroup?.id === groupId) {
        setSelectedGroup(null);
        setMessages([]);
      }

      await loadGroups();
      setNotice('You left the study group.');
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function handleSend(event) {
    event.preventDefault();

    if (!messageText.trim() || !selectedGroup || sending) return;

    try {
      setSending(true);
      setNotice('');

      const sentMessage = await sendGroupMessage(
        selectedGroup.id,
        messageText
      );

      setMessages(current => {
        const exists = current.some(
          item => item.id === sentMessage.id
        );

        return exists ? current : [...current, sentMessage];
      });

      setMessageText('');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSending(false);
    }
  }

  if (loading) return <p>Loading study groups...</p>;

  return (
    <div className="welcome-card">
      <h1>Study Groups 🎓</h1>
      <p>Create groups, join classmates, and discuss your studies.</p>

      {notice && <p role="status">{notice}</p>}

      <form onSubmit={handleCreate}>
        <h2>Create a Study Group</h2>

        <input
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder="Group name"
          maxLength={100}
          required
        />

        <textarea
          value={description}
          onChange={event => setDescription(event.target.value)}
          placeholder="Group description"
        />

        <button type="submit" className="primary-btn">
          Create Group
        </button>
      </form>

      <h2>Available Groups</h2>

      {groups.length === 0 && <p>No study groups yet.</p>}

      <div className="stats">
        {groups.map(group => {
          const joined = memberships.includes(group.id);
          const selected = selectedGroup?.id === group.id;

          return (
            <div className="stat-card" key={group.id}>
              <h2>{group.name}</h2>
              <p>{group.description || 'No description'}</p>

              {joined ? (
                <>
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => setSelectedGroup(group)}
                  >
                    {selected ? 'Discussion Open' : 'Open Discussion'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleLeave(group.id)}
                  >
                    Leave Group
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => handleJoin(group)}
                >
                  Join Group
                </button>
              )}
            </div>
          );
        })}
      </div>

      {selectedGroup && (
        <section className="group-discussion">
          <h2>{selectedGroup.name} — Discussion</h2>

          <div
            className="group-messages"
            style={{
              maxHeight: '350px',
              overflowY: 'auto',
              padding: '12px',
              border: '1px solid #ccc',
              borderRadius: '10px',
              marginBottom: '15px'
            }}
          >
            {messagesLoading && <p>Loading messages...</p>}

            {!messagesLoading && messages.length === 0 && (
              <p>No messages yet. Start the discussion!</p>
            )}

            {messages.map(item => (
              <div
                key={item.id}
                style={{
                  padding: '10px',
                  marginBottom: '10px',
                  borderRadius: '8px',
                  background: item.sender_id === userId
                    ? 'rgba(40, 140, 90, 0.12)'
                    : 'rgba(120, 120, 120, 0.12)'
                }}
              >
                <strong>
                  {item.sender_id === userId
                    ? 'You'
                    : `Student (${item.sender_id.slice(0, 8)})`}
                </strong>

                <p style={{ margin: '6px 0' }}>{item.message}</p>

                <small>
                  {new Date(item.created_at).toLocaleString()}
                </small>
              </div>
            ))}
          </div>

          <form onSubmit={handleSend}>
            <textarea
              value={messageText}
              onChange={event => setMessageText(event.target.value)}
              placeholder="Write a message to your group..."
              maxLength={2000}
              required
            />

            <button
              type="submit"
              className="primary-btn"
              disabled={sending || !messageText.trim()}
            >
              {sending ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
