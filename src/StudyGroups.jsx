
import React, { useEffect, useState, useRef } from 'react';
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

  const [profiles, setProfiles] = useState({});
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [messageText, setMessageText] = useState('');
  const [messages, setMessages] = useState([]);

  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');

  const messagesEndRef = useRef(null);

  async function loadGroups() {
    try {
      const { data: { user }, error: userError } =
        await supabase.auth.getUser();

      if (userError) throw userError;
      if (!user) throw new Error('Please sign in.');

      setUserId(user.id);

      const [groupData, memberResult] = await Promise.all([
        getStudyGroups(),
        supabase
          .from('cc_group_members')
          .select('group_id')
          .eq('user_id', user.id)
      ]);

      if (memberResult.error) throw memberResult.error;

      setGroups(groupData || []);
      setMemberships(
        (memberResult.data || []).map(item => item.group_id)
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

        if (!active) return;

        setMessages(data || []);

        const senderIds = [
          ...new Set((data || []).map(item => item.sender_id))
        ];

        if (senderIds.length > 0) {
          const { data: studentProfiles, error } = await supabase
            .from('cc_profiles')
            .select('id, full_name, username')
            .in('id', senderIds);

          if (error) throw error;

          if (active) {
            const profileMap = {};

            (studentProfiles || []).forEach(profile => {
              profileMap[profile.id] = profile;
            });

            setProfiles(profileMap);
          }
        }
      } catch (error) {
        if (active) setNotice(error.message);
      } finally {
        if (active) setMessagesLoading(false);
      }
    }

    setMessages([]);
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
        async payload => {
          const senderId = payload.new.sender_id;

          const { data: profile } = await supabase
            .from('cc_profiles')
            .select('id, full_name, username')
            .eq('id', senderId)
            .maybeSingle();

          if (!active) return;

          if (profile) {
            setProfiles(current => ({
              ...current,
              [profile.id]: profile
            }));
          }

          setMessages(current => {
            if (current.some(item => item.id === payload.new.id)) {
              return current;
            }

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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: 'smooth'
    });
  }, [messages]);

  async function handleCreate(event) {
    event.preventDefault();

    try {
      setNotice('');

      if (!name.trim()) {
        setNotice('Enter a group name.');
        return;
      }

      const group = await createStudyGroup(name, description);
      await joinStudyGroup(group.id);

      setName('');
      setDescription('');

      await loadGroups();
      setSelectedGroup(group);
      setNotice('Study group created successfully!');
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
        setProfiles({});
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
        if (current.some(item => item.id === sentMessage.id)) {
          return current;
        }

        return [...current, sentMessage];
      });

      setMessageText('');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSending(false);
    }
  }

  function getStudentName(senderId) {
    const profile = profiles[senderId];

    if (!profile) return 'Student';

    return profile.full_name || profile.username || 'Student';
  }

  if (loading) {
    return <p>Loading study groups...</p>;
  }

  return (
    <div className="welcome-card study-groups-page">

      <div className="study-groups-header">
        <div>
          <h1>Study Groups 🎓</h1>
          <p>
            Learn together, share ideas, and discuss your coursework.
          </p>
        </div>
      </div>

      {notice && (
        <div className="study-notice" role="status">
          {notice}
        </div>
      )}

      <section className="study-create-section">
        <h2>Create a Study Group</h2>

        <form
          className="study-create-form"
          onSubmit={handleCreate}
        >
          <input
            value={name}
            onChange={event => setName(event.target.value)}
            placeholder="Enter group name"
            maxLength={100}
            required
          />

          <textarea
            value={description}
            onChange={event => setDescription(event.target.value)}
            placeholder="Describe the purpose of this group..."
            rows={3}
          />

          <button type="submit" className="primary-btn">
            + Create Group
          </button>
        </form>
      </section>

      <section className="study-available-section">
        <div className="study-section-heading">
          <h2>Available Groups</h2>
          <span>{groups.length} groups</span>
        </div>

        {groups.length === 0 ? (
          <p className="study-empty">
            No study groups yet. Create the first one!
          </p>
        ) : (
          <div className="study-groups-grid">
            {groups.map(group => {
              const joined = memberships.includes(group.id);
              const selected = selectedGroup?.id === group.id;

              return (
                <article className="study-group-card" key={group.id}>
                  <div className="study-group-icon">🎓</div>

                  <h3>{group.name}</h3>

                  <p>
                    {group.description || 'No description provided.'}
                  </p>

                  <div className="study-group-actions">
                    {joined ? (
                      <>
                        <button
                          type="button"
                          className="primary-btn"
                          onClick={() => setSelectedGroup(group)}
                        >
                          {selected ? 'Viewing Discussion' : 'View Discussion'}
                        </button>

                        <button
                          type="button"
                          className="study-leave-btn"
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
                </article>
              );
            })}
          </div>
        )}
      </section>

      {selectedGroup && (
        <section className="group-discussion">

          <div className="group-discussion-header">
            <div>
              <span className="discussion-label">
                GROUP DISCUSSION
              </span>
              <h2>{selectedGroup.name}</h2>
              <p>Messages from members of this group</p>
            </div>

            <button
              type="button"
              className="study-close-btn"
              onClick={() => setSelectedGroup(null)}
            >
              Close
            </button>
          </div>

          <div className="group-messages">
            {messagesLoading && (
              <p className="study-empty">Loading messages...</p>
            )}

            {!messagesLoading && messages.length === 0 && (
              <p className="study-empty">
                No messages yet. Start the discussion!
              </p>
            )}

            {messages.map(item => {
              const ownMessage = item.sender_id === userId;
              const profile = profiles[item.sender_id];
              const studentName = getStudentName(item.sender_id);

              return (
                <div
                  key={item.id}
                  className={`group-message ${
                    ownMessage ? 'own-group-message' : ''
                  }`}
                >
                  <div className="group-message-author">
                    <span className="group-message-avatar">
                      {studentName.charAt(0).toUpperCase()}
                    </span>

                    <div>
                      <strong>
                        {studentName}
                        {ownMessage ? ' (You)' : ''}
                      </strong>

                      {profile?.username && (
                        <small>@{profile.username}</small>
                      )}
                    </div>
                  </div>

                  <p className="group-message-text">
                    {item.message}
                  </p>

                  <time>
                    {new Date(item.created_at).toLocaleString()}
                  </time>
                </div>
              );
            })}

            <div ref={messagesEndRef} />
          </div>

          <form
            className="group-message-form"
            onSubmit={handleSend}
          >
            <textarea
              value={messageText}
              onChange={event => setMessageText(event.target.value)}
              placeholder="Write a message to your group..."
              maxLength={2000}
              rows={2}
              required
            />

            <button
              type="submit"
              className="primary-btn"
              disabled={sending || !messageText.trim()}
            >
              {sending ? 'Sending...' : 'Send Message ➤'}
            </button>
          </form>

        </section>
      )}

    </div>
  );
}
