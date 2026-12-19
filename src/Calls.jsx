
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import CallRoom from './CallRoom.jsx';

import {
  createCall,
  updateCallStatus,
  listenForCalls,
  hideCallHistory
} from './callService.js';

export default function Calls() {
  const [currentUserId, setCurrentUserId] = useState(null);
  const [students, setStudents] = useState([]);
  const [calls, setCalls] = useState([]);
  const [activeCall, setActiveCall] = useState(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let incomingChannel;
    let updateChannel;
    let mounted = true;

    async function loadCalls() {
      try {
        const {
          data: { user },
          error: userError
        } = await supabase.auth.getUser();

        if (userError) throw userError;
        if (!user) throw new Error('Please sign in first.');

        if (!mounted) return;
        setCurrentUserId(user.id);

        const { data: profiles, error: profileError } =
          await supabase
            .from('cc_profiles')
            .select('id, full_name, username')
            .neq('id', user.id)
            .order('full_name');

        if (profileError) throw profileError;

        const { data: hidden, error: hiddenError } =
          await supabase
            .from('cc_hidden_calls')
            .select('call_id')
            .eq('user_id', user.id);

        if (hiddenError) throw hiddenError;

        const hiddenIds = new Set(
          (hidden || []).map(item => item.call_id)
        );

        const { data: callData, error: callError } =
          await supabase
            .from('cc_calls')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(50);

        if (callError) throw callError;
        if (!mounted) return;

        setStudents(profiles || []);
        setCalls(
          (callData || []).filter(call => !hiddenIds.has(call.id))
        );

        incomingChannel = listenForCalls(user.id, newCall => {
          if (!mounted) return;

          setCalls(previous => [
            newCall,
            ...previous.filter(call => call.id !== newCall.id)
          ]);

          setMessage('You have an incoming call!');
        });

        updateChannel = supabase
          .channel('call-updates-' + user.id)
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'cc_calls',
              filter: 'caller_id=eq.' + user.id
            },
            payload => handleCallUpdate(payload.new)
          )
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'cc_calls',
              filter: 'receiver_id=eq.' + user.id
            },
            payload => handleCallUpdate(payload.new)
          )
          .subscribe();

      } catch (error) {
        if (mounted) setMessage(error.message);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    function handleCallUpdate(updatedCall) {
      if (!mounted) return;

      setCalls(previous => [
        updatedCall,
        ...previous.filter(call => call.id !== updatedCall.id)
      ]);

      if (updatedCall.status === 'accepted') {
        setActiveCall(updatedCall);
        setMessage('Call accepted. Connecting...');
      }

      if (
        ['rejected', 'ended', 'missed', 'cancelled']
          .includes(updatedCall.status)
      ) {
        setActiveCall(previous =>
          previous?.id === updatedCall.id ? null : previous
        );

        setMessage('The call has been ' + updatedCall.status + '.');
      }
    }

    loadCalls();

    return () => {
      mounted = false;
      if (incomingChannel) supabase.removeChannel(incomingChannel);
      if (updateChannel) supabase.removeChannel(updateChannel);
    };
  }, []);

  async function startCall(student, type) {
    try {
      setBusy(true);
      setMessage('');

      const call = await createCall(student.id, type);

      setCalls(previous => [
        call,
        ...previous.filter(item => item.id !== call.id)
      ]);

      setMessage(
        'Call invitation sent to ' +
        (student.full_name || student.username || 'student') + '.'
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(callId, status) {
    try {
      setBusy(true);
      setMessage('');

      const updated = await updateCallStatus(callId, status);

      setCalls(previous => [
        updated,
        ...previous.filter(call => call.id !== updated.id)
      ]);

      if (status === 'accepted') {
        setActiveCall(updated);
        setMessage('Call accepted. Connecting...');
      }

      if (['ended', 'rejected', 'cancelled'].includes(status)) {
        setActiveCall(previous =>
          previous?.id === callId ? null : previous
        );

        setMessage('Call ' + status + '.');
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteCall(callId) {
    if (!window.confirm('Remove this call from your history?')) return;

    try {
      setBusy(true);
      await hideCallHistory(callId);

      setCalls(previous =>
        previous.filter(call => call.id !== callId)
      );

      setMessage('Call removed from your history.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  const filteredStudents = students.filter(student => {
    const name = (
      student.full_name || student.username || ''
    ).toLowerCase();

    return name.includes(search.toLowerCase());
  });

  function getStudentName(call) {
    const otherId =
      call.caller_id === currentUserId
        ? call.receiver_id
        : call.caller_id;

    const student = students.find(item => item.id === otherId);

    return student?.full_name ||
      student?.username ||
      'CampusConnect student';
  }

  function getStatusClass(status) {
    return 'call-status call-status-' + status;
  }

  if (loading) {
    return <div className="calls-page">Loading calls...</div>;
  }

  return (
    <div className="calls-page">

      <header className="calls-header">
        <div className="calls-header-icon">📞</div>
        <div>
          <h1>Voice & Video Calls</h1>
          <p>Connect with other students instantly.</p>
        </div>
      </header>

      {message && (
        <div className="calls-notice" role="status">
          {message}
        </div>
      )}

      {activeCall && (
        <div className="calls-active-room">
          <CallRoom
            call={activeCall}
            currentUserId={currentUserId}
            onEnd={() => changeStatus(activeCall.id, 'ended')}
          />
        </div>
      )}

      <section className="calls-section">

        <div className="calls-section-heading">
          <div>
            <h2>Start a Call</h2>
            <p>Choose a student to contact.</p>
          </div>
          <span>{students.length} students</span>
        </div>

        <input
          className="calls-search"
          type="search"
          placeholder="Search students..."
          value={search}
          onChange={event => setSearch(event.target.value)}
        />

        {filteredStudents.length === 0 ? (
          <div className="calls-empty">No students found.</div>
        ) : (
          <div className="calls-student-grid">
            {filteredStudents.map(student => (
              <article className="calls-student-card" key={student.id}>

                <div className="calls-student-avatar">
                  {(student.full_name || student.username || 'S')
                    .charAt(0).toUpperCase()}
                </div>

                <div className="calls-student-info">
                  <h3>
                    {student.full_name || student.username || 'Student'}
                  </h3>
                  <span>CampusConnect student</span>
                </div>

                <div className="calls-student-actions">
                  <button
                    className="calls-audio-button"
                    disabled={busy}
                    onClick={() => startCall(student, 'audio')}
                  >
                    📞 Audio
                  </button>

                  <button
                    className="calls-video-button"
                    disabled={busy}
                    onClick={() => startCall(student, 'video')}
                  >
                    🎥 Video
                  </button>
                </div>

              </article>
            ))}
          </div>
        )}
      </section>

      <section className="calls-section">

        <div className="calls-section-heading">
          <div>
            <h2>Recent Calls</h2>
            <p>Manage your calling activity.</p>
          </div>
          <span>{calls.length} calls</span>
        </div>

        {calls.length === 0 ? (
          <div className="calls-empty">
            <div>📱</div>
            <h3>No calls yet</h3>
            <p>Your recent calls will appear here.</p>
          </div>
        ) : (
          <div className="calls-history">
            {calls.map(call => {
              const isReceiver = call.receiver_id === currentUserId;
              const isCaller = call.caller_id === currentUserId;
              const isRinging = call.status === 'ringing';

              return (
                <article className="call-history-card" key={call.id}>

                  <div className="call-history-icon">
                    {call.call_type === 'video' ? '🎥' : '📞'}
                  </div>

                  <div className="call-history-info">
                    <h3>{getStudentName(call)}</h3>

                    <p>
                      {call.call_type === 'video' ? 'Video call' : 'Audio call'}
                      {' · '}
                      {new Date(call.created_at).toLocaleString()}
                    </p>

                    <span className={getStatusClass(call.status)}>
                      {call.status}
                    </span>

                    {isRinging && isCaller && (
                      <p className="call-detail">
                        Waiting for the other student...
                      </p>
                    )}

                    {call.status === 'accepted' && (
                      <p className="call-detail">Call accepted.</p>
                    )}
                  </div>

                  <div className="call-history-actions">

                    {isRinging && isCaller && (
                      <button
                        className="calls-cancel-button"
                        disabled={busy}
                        onClick={() => changeStatus(call.id, 'cancelled')}
                      >
                        Cancel
                      </button>
                    )}

                    {isRinging && isReceiver && (
                      <>
                        <button
                          className="calls-accept-button"
                          disabled={busy}
                          onClick={() => changeStatus(call.id, 'accepted')}
                        >
                          Accept
                        </button>

                        <button
                          className="calls-reject-button"
                          disabled={busy}
                          onClick={() => changeStatus(call.id, 'rejected')}
                        >
                          Reject
                        </button>
                      </>
                    )}

                    <button
                      className="calls-delete-button"
                      disabled={busy}
                      onClick={() => deleteCall(call.id)}
                    >
                      Delete
                    </button>

                  </div>

                </article>
              );
            })}
          </div>
        )}

      </section>
    </div>
  );
}
