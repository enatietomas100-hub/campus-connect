
import React, { useEffect, useRef, useState } from 'react';
import { createWebRTCConnection } from './webrtcService.js';

export default function CallRoom({
  call,
  currentUserId,
  onEnd
}) {
  const localVideo = useRef(null);
  const remoteVideo = useRef(null);
  const connection = useRef(null);
  const endingRef = useRef(false);

  const [status, setStatus] = useState('Connecting...');
  const [error, setError] = useState('');
  const [ending, setEnding] = useState(false);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let active = true;

    async function startConnection() {
      try {
        setStatus('Requesting microphone and camera permission...');

        const isCaller = currentUserId === call.caller_id;

        const otherUserId = isCaller
          ? call.receiver_id
          : call.caller_id;

        const result = await createWebRTCConnection({
          callId: call.id,
          userId: currentUserId,
          receiverId: otherUserId,
          isCaller,
          callType: call.call_type,

          onRemoteStream: stream => {
            if (!active || !remoteVideo.current) return;

            remoteVideo.current.srcObject = stream;

            remoteVideo.current.play().catch(() => {
              setStatus('Tap the video area to enable playback.');
            });

            setConnected(true);
            setStatus('Connected');
          }
        });

        if (!active || endingRef.current) {
          result.close();
          return;
        }

        connection.current = result;

        if (localVideo.current) {
          localVideo.current.srcObject = result.localStream;
        }

        setStatus('Waiting for the other student...');
      } catch (err) {
        if (active) {
          setError(err.message || 'Unable to connect.');
          setStatus('Connection failed');
        }
      }
    }

    if (call.status === 'accepted') {
      startConnection();
    }

    return () => {
      active = false;

      if (connection.current) {
        connection.current.close();
        connection.current = null;
      }
    };
  }, [
    call.id,
    call.status,
    call.call_type,
    call.caller_id,
    call.receiver_id,
    currentUserId
  ]);

  async function endCall() {
    if (endingRef.current) return;

    endingRef.current = true;
    setEnding(true);

    if (connection.current) {
      connection.current.close();
      connection.current = null;
    }

    if (localVideo.current) {
      localVideo.current.srcObject = null;
    }

    if (remoteVideo.current) {
      remoteVideo.current.srcObject = null;
    }

    try {
      await onEnd();
    } catch (err) {
      setError(err.message || 'Could not end the call.');
      setEnding(false);
      endingRef.current = false;
    }
  }

  return (
    <div className="welcome-card">

      <h2>
        {call.call_type === 'video'
          ? '🎥 Video Call'
          : '📞 Audio Call'}
      </h2>

      <p role="status">{status}</p>

      {error && (
        <p role="alert">{error}</p>
      )}

      {call.call_type === 'video' ? (
        <div className="call-videos">

          <div>
            <h3>Your camera</h3>

            <video
              ref={localVideo}
              autoPlay
              muted
              playsInline
            />
          </div>

          <div>
            <h3>Other student</h3>

            <video
              ref={remoteVideo}
              autoPlay
              playsInline
            />
          </div>

        </div>
      ) : (
        <div className="audio-call-panel">

          <h3>🎧 Audio conversation</h3>

          <p>
            {connected
              ? 'You are connected with the other student.'
              : 'Waiting for the other student...'}
          </p>

          <audio
            ref={remoteVideo}
            autoPlay
            playsInline
          />

        </div>
      )}

      <button
        className="primary-btn"
        disabled={ending}
        onClick={endCall}
      >
        {ending ? 'Ending call...' : 'End Call'}
      </button>

    </div>
  );
}
