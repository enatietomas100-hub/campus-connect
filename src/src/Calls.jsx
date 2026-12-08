
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import {
  createCall,
  updateCallStatus,
  listenForCalls
} from './callService.js';

export default function Calls() {
  const [students, setStudents] = useState([]);
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let channel;

    async function loadCalls() {
      const {
        data: { user }
      } = await supabase.auth.getUser();

      if (!user) {
        setLoading(false);
        return;
      }

      const { data: profiles, error: profileError } =
        await supabase
          .from('cc_profiles')
          .select('id, full_name, username')
          .neq('id', user.id)
          .order('full_name');

      if (profileError) {
        setMessage(profileError.message);
      } else {
        setStudents(profiles || []);
      }

      const { data: callData, error: callError } =
        await supabase
          .from('cc_calls')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(30);

      if (callError) {
        setMessage(callError.message);
      } else {
        setCalls(callData || []);
      }

      channel = listenForCalls(user.id, newCall => {
        setCalls(previous => [newCall, ...previous]);
        setMessage('You have an incoming call!');
      });

      setLoading(false);
    }

    loadCalls();

    return () => {
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, []);

  async function startCall(student, type) {
    try {
      setBusy(true);
      setMessage('');

      const call = await createCall(student.id, type);

      setCalls(previous => [call, ...previous]);
      setMessage('Call invitation sent to ' + student.full_name + '.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(callId, status) {
    try {
      setBusy(true);
      const updated = await updateCallStatus(callId, status);

      setCalls(previous =>
        previous.map(call =>
          call.id === callId ? updated : call
        )
      );

      setMessage('Call status updated.');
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

      {message && <p role="status">{message}</p>}

      <h3>Start a call</h3>

      {students.length === 0 ? (
        <p>No other students are registered yet.</p>
      ) : (
        students.map(student => (
          <div className="stat-card" key={student.id}>
            <h3>{student.full_name || student.username || 'Student'}</h3>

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

      <h3>Recent calls</h3>

      {calls.length === 0 ? (
        <p>No calls yet.</p>
      ) : (
        calls.map(call => (
          <div className="stat-card" key={call.id}>
            <p>Type: {call.call_type}</p>
            <p>Status: {call.status}</p>
            <p>
              {new Date(call.created_at).toLocaleString()}
            </p>

            {call.status === 'ringing' && (
              <>
                <button
                  disabled={busy}
                  onClick={() => changeStatus(call.id, 'accepted')}
                >
                  Accept
                </button>

                <button
                  disabled={busy}
                  onClick={() => changeStatus(call.id, 'rejected')}
                >
                  Reject
                </button>
              </>
            )}

            {call.status === 'accepted' && (
              <button
                disabled={busy}
                onClick={() => changeStatus(call.id, 'ended')}
              >
                End Call
              </button>
            )}
          </div>
        ))
      )}
    </div>
  );
}
