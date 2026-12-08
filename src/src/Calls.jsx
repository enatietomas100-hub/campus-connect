
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import CallRoom from './CallRoom.jsx';

import {
  createCall,
  updateCallStatus,
  listenForCalls
} from './callService.js';

export default function Calls() {
  const [currentUserId, setCurrentUserId] = useState(null);
  const [students, setStudents] = useState([]);
  const [calls, setCalls] = useState([]);
  const [activeCall, setActiveCall] = useState(null);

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

        if (!user) {
          if (mounted) {
            setMessage('Please sign in first.');
            setLoading(false);
          }
          return;
        }

        if (!mounted) return;

        setCurrentUserId(user.id);

        // Load other students
        const { data: profiles, error: profileError } =
          await supabase
            .from('cc_profiles')
            .select('id, full_name, username')
            .neq('id', user.id)
            .order('full_name');

        if (profileError) throw profileError;

        if (!mounted) return;

        setStudents(profiles || []);

        // Load recent calls
        const { data: callData, error: callError } =
          await supabase
            .from('cc_calls')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(30);

        if (callError) throw callError;

        if (!mounted) return;

        setCalls(callData || []);

        // Listen for incoming calls
        incomingChannel = listenForCalls(user.id, newCall => {
          if (!mounted) return;

          setCalls(previous => [
            newCall,
            ...previous.filter(call => call.id !== newCall.id)
          ]);

          setMessage('You have an incoming call!');
        });

        // Listen for call status updates from either participant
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
        if (mounted) {
          setMessage(error.message);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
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
        updatedCall.status === 'rejected' ||
        updatedCall.status === 'ended' ||
        updatedCall.status === 'missed'
      ) {
        setActiveCall(previous =>
          previous?.id === updatedCall.id ? null : previous
        );

        setMessage('The call has ' + updatedCall.status + '.');
      }
    }

    loadCalls();

    return () => {
      mounted = false;

      if (incomingChannel) {
        supabase.removeChannel(incomingChannel);
      }

      if (updateChannel) {
        supabase.removeChannel(updateChannel);
      }
    };
  }, []);

  // Start a new audio or video call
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
        (student.full_name || student.username || 'student') +
        '.'
      );

    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  // Accept, reject, or end a call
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

      if (status === 'ended' || status === 'rejected') {
        setActiveCall(previous =>
          previous?.id === callId ? null : previous
        );
      }

    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p>Loading calls...</p>;
  }

  return (
    <div className="welcome-card">

      <h2>📞 Voice & Video Calls</h2>
      <p>Connect with other students.</p>

      {message && (
        <p role="status">{message}</p>
      )}

      {/* Active call room */}
      {activeCall && (
        <CallRoom
          call={activeCall}
          currentUserId={currentUserId}
          onEnd={() => changeStatus(activeCall.id, 'ended')}
        />
      )}

      {/* Start a call */}
      <h3>Start a call</h3>

      {students.length === 0 ? (
        <p>No other students are registered yet.</p>
      ) : (
        students.map(student => (
          <div className="stat-card" key={student.id}>

            <h3>
              {student.full_name ||
                student.username ||
                'Student'}
            </h3>

            <button
              disabled={busy}
              onClick={() => startCall(student, 'audio')}
            >
              📞 Audio Call
            </button>

            <button
              disabled={busy}
              onClick={() => startCall(student, 'video')}
            >
              🎥 Video Call
            </button>

          </div>
        ))
      )}

      {/* Recent calls */}
      <h3>Recent calls</h3>

      {calls.length === 0 ? (
        <p>No calls yet.</p>
      ) : (
        calls.map(call => {
          const isReceiver =
            call.receiver_id === currentUserId;

          const isCaller =
            call.caller_id === currentUserId;

          return (
            <div className="stat-card" key={call.id}>

              <p>
                Type: {call.call_type}
              </p>

              <p>
                Status: {call.status}
              </p>

              <p>
                {new Date(call.created_at).toLocaleString()}
              </p>

              {call.status === 'ringing' && isReceiver && (
                <>
                  <button
                    disabled={busy}
                    onClick={() =>
                      changeStatus(call.id, 'accepted')
                    }
                  >
                    Accept
                  </button>

                  <button
                    disabled={busy}
                    onClick={() =>
                      changeStatus(call.id, 'rejected')
                    }
                  >
                    Reject
                  </button>
                </>
              )}

              {call.status === 'ringing' && isCaller && (
                <p>Calling... Waiting for the other student.</p>
              )}

              {call.status === 'accepted' && (
                <p>Call accepted.</p>
              )}

              {call.status === 'ended' && (
                <p>Call ended.</p>
              )}

              {call.status === 'rejected' && (
                <p>Call rejected.</p>
              )}

            </div>
          );
        })
      )}

    </div>
  );
}
