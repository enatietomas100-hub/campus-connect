
import React, { useEffect, useState, useRef } from 'react';
import { supabase } from './supabase.js';

import {
  getStudyGroups,
  createStudyGroup,
  joinStudyGroup,
  leaveStudyGroup,
  getGroupMessages,
  sendGroupMessage,
  sendGroupAttachment,
  getGroupAttachmentUrl,
  getGroupMessageReactions,
  toggleGroupMessageReaction
} from './studyGroupService.js';

const EMOJIS = ['👍', '❤️', '😂', '👏', '🔥', '😮'];

export default function StudyGroups() {
  const [groups, setGroups] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [userId, setUserId] = useState('');
  const [selectedGroup, setSelectedGroup] = useState(null);

  const [profiles, setProfiles] = useState({});
  const [messages, setMessages] = useState([]);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [messageText, setMessageText] = useState('');

  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [notice, setNotice] = useState('');

  const imageRef = useRef(null);
  const videoRef = useRef(null);
  const fileRef = useRef(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const messagesEndRef = useRef(null);

  async function loadGroups() {
    try {
      const { data: { user }, error } =
        await supabase.auth.getUser();

      if (error) throw error;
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

  async function prepareMessage(item) {
    const prepared = { ...item, signedUrl: null, reactions: [] };

    if (item.media_url) {
      prepared.signedUrl =
        await getGroupAttachmentUrl(item.media_url);
    }

    prepared.reactions =
      await getGroupMessageReactions(item.id);

    return prepared;
  }

  async function loadDiscussion(groupId) {
    setMessagesLoading(true);

    try {
      const data = await getGroupMessages(groupId);

      const senderIds = [
        ...new Set((data || []).map(item => item.sender_id))
      ];

      if (senderIds.length) {
        const { data: studentProfiles, error } = await supabase
          .from('cc_profiles')
          .select('id, full_name, username')
          .in('id', senderIds);

        if (error) throw error;

        const profileMap = {};
        (studentProfiles || []).forEach(profile => {
          profileMap[profile.id] = profile;
        });

        setProfiles(current => ({
          ...current,
          ...profileMap
        }));
      }

      const prepared = await Promise.all(
        (data || []).map(prepareMessage)
      );

      setMessages(prepared);
    } catch (error) {
      setNotice(error.message);
    } finally {
      setMessagesLoading(false);
    }
  }

  useEffect(() => {
    if (!selectedGroup || !userId) return;

    let active = true;
    setMessages([]);
    setProfiles({});

    loadDiscussion(selectedGroup.id);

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
          try {
            const item = await prepareMessage(payload.new);

            const { data: profile } = await supabase
              .from('cc_profiles')
              .select('id, full_name, username')
              .eq('id', item.sender_id)
              .maybeSingle();

            if (!active) return;

            if (profile) {
              setProfiles(current => ({
                ...current,
                [profile.id]: profile
              }));
            }

            setMessages(current => {
              if (current.some(message => message.id === item.id)) {
                return current;
              }

              return [...current, item];
            });
          } catch (error) {
            if (active) setNotice(error.message);
          }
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

  useEffect(() => {
    return () => {
      if (recorderRef.current?.state === 'recording') {
        recorderRef.current.stop();
      }

      streamRef.current?.getTracks().forEach(track => track.stop());
    };
  }, []);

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
      const sent = await sendGroupMessage(
        selectedGroup.id,
        messageText
      );

      const prepared = await prepareMessage(sent);

      setMessages(current => {
        if (current.some(item => item.id === sent.id)) {
          return current;
        }
        return [...current, prepared];
      });

      setMessageText('');
      setNotice('');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSending(false);
    }
  }

  async function handleAttachment(event, mediaType) {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file || !selectedGroup || sending) return;

    try {
      setSending(true);
      setNotice(`Uploading ${mediaType}...`);

      const sent = await sendGroupAttachment(
        selectedGroup.id,
        file,
        mediaType
      );

      const prepared = await prepareMessage(sent);

      setMessages(current => {
        if (current.some(item => item.id === sent.id)) {
          return current;
        }
        return [...current, prepared];
      });

      setNotice('Attachment sent successfully!');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSending(false);
    }
  }

  async function startVoiceRecording() {
    try {
      if (!navigator.mediaDevices?.getUserMedia ||
          !window.MediaRecorder) {
        throw new Error('Voice recording is not supported in this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true
      });

      streamRef.current = stream;

      const mimeTypes = [
        'audio/webm',
        'audio/ogg',
        'audio/mp4'
      ];

      const mimeType = mimeTypes.find(type =>
        MediaRecorder.isTypeSupported(type)
      );

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorderRef.current = recorder;

      const chunks = [];

      recorder.ondataavailable = event => {
        if (event.data.size > 0) chunks.push(event.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        setRecording(false);

        if (!chunks.length) return;

        const blob = new Blob(chunks, {
          type: recorder.mimeType || 'audio/webm'
        });

        const extension = blob.type.includes('ogg')
          ? 'ogg'
          : blob.type.includes('mp4')
            ? 'mp4'
            : 'webm';

        const audioFile = new File(
          [blob],
          `voice-message-${Date.now()}.${extension}`,
          { type: blob.type }
        );

        await handleVoiceUpload(audioFile);
      };

      recorder.start();
      setRecording(true);
      setNotice('Recording voice message...');
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function handleVoiceUpload(file) {
    try {
      setSending(true);

      const sent = await sendGroupAttachment(
        selectedGroup.id,
        file,
        'audio'
      );

      const prepared = await prepareMessage(sent);
      setMessages(current => [...current, prepared]);
      setNotice('Voice message sent!');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSending(false);
    }
  }

  function stopVoiceRecording() {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.stop();
    }
  }

  async function handleReaction(messageId, emoji) {
    try {
      await toggleGroupMessageReaction(messageId, emoji);

      const reactions =
        await getGroupMessageReactions(messageId);

      setMessages(current =>
        current.map(item =>
          item.id === messageId
            ? { ...item, reactions }
            : item
        )
      );
    } catch (error) {
      setNotice(error.message);
    }
  }

  function getStudentName(senderId) {
    const profile = profiles[senderId];
    return profile?.full_name ||
      profile?.username ||
      'Student';
  }

  function renderAttachment(item) {
    if (!item.signedUrl) return null;

    if (item.media_type === 'image') {
      return (
        <a href={item.signedUrl} target="_blank" rel="noreferrer">
          <img
            className="group-attachment-image"
            src={item.signedUrl}
            alt={item.file_name || 'Shared image'}
            loading="lazy"
          />
        </a>
      );
    }

    if (item.media_type === 'audio') {
      return (
        <audio controls preload="metadata" className="group-attachment-audio">
          <source src={item.signedUrl} type={item.mime_type} />
          Your browser does not support audio playback.
        </audio>
      );
    }

    if (item.media_type === 'video') {
      return (
        <video
          controls
          preload="metadata"
          className="group-attachment-video"
        >
          <source src={item.signedUrl} type={item.mime_type} />
          Your browser does not support video playback.
        </video>
      );
    }

    return (
      <a
        className="group-file-link"
        href={item.signedUrl}
        target="_blank"
        rel="noreferrer"
      >
        📎 {item.file_name || 'Download attachment'}
      </a>
    );
  }

  if (loading) return <p>Loading study groups...</p>;

  return (
    <div className="welcome-card study-groups-page">
      <div className="study-groups-header">
        <h1>Study Groups 🎓</h1>
        <p>Learn together, share ideas, and discuss your coursework.</p>
      </div>

      {notice && (
        <div className="study-notice" role="status">
          {notice}
        </div>
      )}

      <section className="study-create-section">
        <h2>Create a Study Group</h2>

        <form className="study-create-form" onSubmit={handleCreate}>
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

        <div className="study-groups-grid">
          {groups.map(group => {
            const joined = memberships.includes(group.id);
            const selected = selectedGroup?.id === group.id;

            return (
              <article className="study-group-card" key={group.id}>
                <div className="study-group-icon">🎓</div>
                <h3>{group.name}</h3>
                <p>{group.description || 'No description provided.'}</p>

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
      </section>

      {selectedGroup && (
        <section className="group-discussion">
          <div className="group-discussion-header">
            <div>
              <span className="discussion-label">GROUP DISCUSSION</span>
              <h2>{selectedGroup.name}</h2>
              <p>Messages and shared study materials</p>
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
            {messagesLoading && <p>Loading messages...</p>}

            {!messagesLoading && messages.length === 0 && (
              <p className="study-empty">
                No messages yet. Start the discussion!
              </p>
            )}

            {messages.map(item => {
              const own = item.sender_id === userId;
              const profile = profiles[item.sender_id];

              return (
                <article
                  key={item.id}
                  className={`group-message ${own ? 'own-group-message' : ''}`}
                >
                  <div className="group-message-author">
                    <span className="group-message-avatar">
                      {getStudentName(item.sender_id).charAt(0).toUpperCase()}
                    </span>

                    <div>
                      <strong>
                        {getStudentName(item.sender_id)}
                        {own ? ' (You)' : ''}
                      </strong>

                      {profile?.username && (
                        <small>@{profile.username}</small>
                      )}
                    </div>
                  </div>

                  {item.message && (
                    <p className="group-message-text">{item.message}</p>
                  )}

                  {renderAttachment(item)}

                  <time>
                    {new Date(item.created_at).toLocaleString()}
                  </time>

                  <div className="group-reactions">
                    {EMOJIS.map(emoji => {
                      const matching = item.reactions.filter(
                        reaction => reaction.emoji === emoji
                      );

                      const reacted = matching.some(
                        reaction => reaction.user_id === userId
                      );

                      return (
                        <button
                          key={emoji}
                          type="button"
                          className={`group-reaction ${reacted ? 'reacted' : ''}`}
                          onClick={() => handleReaction(item.id, emoji)}
                          title={`React with ${emoji}`}
                        >
                          {emoji}
                          {matching.length > 0 && (
                            <span>{matching.length}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </article>
              );
            })}

            <div ref={messagesEndRef} />
          </div>

          <form className="group-message-form" onSubmit={handleSend}>
            <textarea
              value={messageText}
              onChange={event => setMessageText(event.target.value)}
              placeholder="Write a message..."
              maxLength={2000}
              rows={2}
            />

            <div className="group-attachment-toolbar">
              <button
                type="button"
                onClick={() => imageRef.current?.click()}
                disabled={sending || recording}
                title="Send photo"
              >
                🖼️ Photo
              </button>

              <button
                type="button"
                onClick={() => videoRef.current?.click()}
                disabled={sending || recording}
                title="Send video"
              >
                🎬 Video
              </button>

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={sending || recording}
                title="Attach document"
              >
                📎 File
              </button>

              {!recording ? (
                <button
                  type="button"
                  onClick={startVoiceRecording}
                  disabled={sending}
                  title="Record voice message"
                >
                  🎤 Voice
                </button>
              ) : (
                <button
                  type="button"
                  className="recording-button"
                  onClick={stopVoiceRecording}
                >
                  ⏹ Stop recording
                </button>
              )}
            </div>

            <input
              ref={imageRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              hidden
              onChange={event => handleAttachment(event, 'image')}
            />

            <input
              ref={videoRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              hidden
              onChange={event => handleAttachment(event, 'video')}
            />

            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.zip"
              hidden
              onChange={event => handleAttachment(event, 'file')}
            />

            <button
              type="submit"
              className="primary-btn"
              disabled={sending || recording || !messageText.trim()}
            >
              {sending ? 'Sending...' : 'Send Message ➤'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
