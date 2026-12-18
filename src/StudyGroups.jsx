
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
  toggleGroupMessageReaction,
  editGroupMessage,
  deleteGroupMessage,
  hideGroupMessage,
  hideMultipleGroupMessages,
  clearGroupChat,
  searchGroupMessages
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

  const [replyTo, setReplyTo] = useState(null);
  const [searchText, setSearchText] = useState('');
  const [selectedMessageIds, setSelectedMessageIds] = useState([]);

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
    const prepared = {
      ...item,
      signedUrl: null,
      reactions: []
    };

    if (item.media_url && !item.deleted_at) {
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

    setMessages([]);
    setProfiles({});
    setSearchText('');
    setSelectedMessageIds([]);
    setReplyTo(null);

    loadDiscussion(selectedGroup.id);

    const channel = supabase
      .channel(`group-messages-${selectedGroup.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'cc_group_messages',
          filter: `group_id=eq.${selectedGroup.id}`
        },
        () => {
          loadDiscussion(selectedGroup.id);
        }
      )
      .subscribe();

    return () => {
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

  async function refreshGroupMessages() {
    if (!selectedGroup) return;

    await loadDiscussion(selectedGroup.id);
  }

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
        messageText,
        replyTo?.id || null
      );

      const prepared = await prepareMessage(sent);

      setMessages(current => {
        if (current.some(item => item.id === sent.id)) {
          return current;
        }

        return [...current, prepared];
      });

      setMessageText('');
      setReplyTo(null);
      setNotice('');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSending(false);
    }
  }

  async function handleEditGroupMessage(item) {
    if (!item.message) {
      setNotice('This message has no text to edit.');
      return;
    }

    const nextText = window.prompt(
      'Edit your message:',
      item.message
    );

    if (nextText === null) return;

    try {
      await editGroupMessage(item.id, nextText);
      await refreshGroupMessages();
      setNotice('Message updated.');
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function handleDeleteGroupMessage(item) {
    if (!window.confirm('Delete this message for everyone?')) return;

    try {
      await deleteGroupMessage(item.id);
      await refreshGroupMessages();
      setNotice('Message deleted for everyone.');
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function handleHideGroupMessage(item) {
    try {
      await hideGroupMessage(item.id);
      await refreshGroupMessages();

      setSelectedMessageIds(ids =>
        ids.filter(id => id !== item.id)
      );

      setNotice('Message hidden for you.');
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function handleDeleteSelectedGroupMessages() {
    if (!selectedMessageIds.length) return;

    if (!window.confirm(
      `Hide ${selectedMessageIds.length} selected messages for yourself?`
    )) return;

    try {
      await hideMultipleGroupMessages(selectedMessageIds);
      await refreshGroupMessages();

      setSelectedMessageIds([]);
      setNotice('Selected messages hidden.');
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function handleClearGroupChat() {
    if (!selectedGroup) return;

    if (!window.confirm(
      'Clear this group chat for yourself? Other members will still see their messages.'
    )) return;

    try {
      await clearGroupChat(selectedGroup.id);
      await refreshGroupMessages();

      setSelectedMessageIds([]);
      setReplyTo(null);
      setNotice('Group chat cleared for you.');
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function handleSearchGroupMessages(value) {
    setSearchText(value);

    if (!selectedGroup) return;

    try {
      const results = await searchGroupMessages(
        selectedGroup.id,
        value
      );

      const prepared = await Promise.all(
        results.map(prepareMessage)
      );

      setMessages(prepared);
    } catch (error) {
      setNotice(error.message);
    }
  }

  function toggleGroupMessageSelection(id) {
    setSelectedMessageIds(current =>
      current.includes(id)
        ? current.filter(itemId => itemId !== id)
        : [...current, id]
    );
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
        throw new Error(
          'Voice recording is not supported in this browser.'
        );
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
    if (!item.signedUrl || item.deleted_at) return null;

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

          <div className="message-management-toolbar">
            <input
              value={searchText}
              onChange={event =>
                handleSearchGroupMessages(event.target.value)
              }
              placeholder="Search group messages..."
              aria-label="Search group messages"
            />

            <button
              type="button"
              onClick={handleClearGroupChat}
            >
              Clear chat
            </button>

            <button
              type="button"
              onClick={handleDeleteSelectedGroupMessages}
              disabled={!selectedMessageIds.length}
            >
              Delete selected ({selectedMessageIds.length})
            </button>
          </div>

          <div className="group-messages">
            {messagesLoading && <p>Loading messages...</p>}

            {!messagesLoading && messages.length === 0 && (
              <p className="study-empty">
                No messages found. Start the discussion!
              </p>
            )}

            {messages.map(item => {
              const own = item.sender_id === userId;
              const profile = profiles[item.sender_id];
              const deleted = Boolean(item.deleted_at);

              const reply = item.reply_to_id
                ? messages.find(message =>
                    String(message.id) === String(item.reply_to_id)
                  )
                : null;

              return (
                <article
                  key={item.id}
                  className={`group-message ${own ? 'own-group-message' : ''}`}
                >
                  <label className="message-select-control">
                    <input
                      type="checkbox"
                      checked={selectedMessageIds.includes(item.id)}
                      onChange={() =>
                        toggleGroupMessageSelection(item.id)
                      }
                    />
                    Select
                  </label>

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

                  {reply && !deleted && (
                    <div className="message-reply-preview">
                      Reply to: {reply.deleted_at
                        ? 'Deleted message'
                        : (reply.message || reply.file_name || 'Attachment')}
                    </div>
                  )}

                  {deleted ? (
                    <p className="group-message-text">
                      This message was deleted.
                    </p>
                  ) : (
                    <>
                      {item.message && (
                        <p className="group-message-text">
                          {item.message}
                          {item.edited_at && (
                            <small> (edited)</small>
                          )}
                        </p>
                      )}

                      {renderAttachment(item)}
                    </>
                  )}

                  <time>
                    {new Date(item.created_at).toLocaleString()}
                  </time>

                  {!deleted && (
                    <>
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
                              onClick={() =>
                                handleReaction(item.id, emoji)
                              }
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
                              onClick={() => handleEditGroupMessage(item)}
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteGroupMessage(item)}
                            >
                              Delete for everyone
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => handleHideGroupMessage(item)}
                        >
                          Delete for me
                        </button>
                      </div>
                    </>
                  )}
                </article>
              );
            })}

            <div ref={messagesEndRef} />
          </div>

          {replyTo && (
            <div className="message-replying-to">
              Replying to: {replyTo.message || replyTo.file_name || 'Message'}

              <button
                type="button"
                onClick={() => setReplyTo(null)}
              >
                Cancel reply
              </button>
            </div>
          )}

          <form className="group-message-form" onSubmit={handleSend}>
            <textarea
              value={messageText}
              onChange={event => setMessageText(event.target.value)}
              placeholder={
                replyTo ? 'Write your reply...' : 'Write a message...'
              }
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
