
import {
  sendCallSignal,
  listenForCallSignals
} from './callService.js';

const ICE_SERVERS = {
  iceServers: [
    {
      urls: 'stun:stun.l.google.com:19302'
    }
  ]
};

export async function createWebRTCConnection({
  callId,
  userId,
  receiverId,
  isCaller,
  callType,
  onRemoteStream
}) {
  const peer = new RTCPeerConnection(ICE_SERVERS);

  let localStream = null;
  let channel = null;
  let remoteDescriptionReady = false;
  let pendingCandidates = [];
  let closed = false;

  try {
    // Get microphone and, for video calls, camera access.
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        'Microphone and camera access require a supported secure connection (HTTPS).'
      );
    }

    localStream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callType === 'video'
    });

    localStream.getTracks().forEach(track => {
      peer.addTrack(track, localStream);
    });

    // Receive the other student's media.
    peer.ontrack = event => {
      if (closed) return;

      let stream = event.streams[0];

      if (!stream) {
        stream = new MediaStream([event.track]);
      }

      if (onRemoteStream) {
        onRemoteStream(stream);
      }
    };

    // Send ICE candidates to the other participant.
    peer.onicecandidate = async event => {
      if (!event.candidate || closed) return;

      try {
        await sendCallSignal(
          callId,
          receiverId,
          'ice_candidate',
          event.candidate.toJSON()
        );
      } catch (error) {
        console.error('Could not send ICE candidate:', error);
      }
    };

    // Handle incoming signalling messages.
    async function handleSignal(signal) {
      if (closed) return;

      try {
        if (signal.signal_type === 'offer') {
          if (peer.signalingState !== 'stable') return;

          await peer.setRemoteDescription(signal.payload);
          remoteDescriptionReady = true;

          // Add candidates that arrived before the offer.
          await processPendingCandidates();

          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);

          await sendCallSignal(
            callId,
            receiverId,
            'answer',
            peer.localDescription.toJSON()
          );
        }

        else if (signal.signal_type === 'answer') {
          if (peer.signalingState !== 'have-local-offer') return;

          await peer.setRemoteDescription(signal.payload);
          remoteDescriptionReady = true;

          await processPendingCandidates();
        }

        else if (signal.signal_type === 'ice_candidate') {
          if (!remoteDescriptionReady) {
            pendingCandidates.push(signal.payload);
          } else {
            await peer.addIceCandidate(signal.payload);
          }
        }

      } catch (error) {
        console.error('Signal processing error:', error);
      }
    }

    // Process queued ICE candidates.
    async function processPendingCandidates() {
      const candidates = [...pendingCandidates];
      pendingCandidates = [];

      for (const candidate of candidates) {
        try {
          await peer.addIceCandidate(candidate);
        } catch (error) {
          console.error('Could not add ICE candidate:', error);
        }
      }
    }

    // Wait until Supabase confirms the signal listener is ready.
    const subscriptionReady = new Promise((resolve, reject) => {
      channel = listenForCallSignals(
        callId,
        userId,
        handleSignal,
        status => {
          if (status === 'SUBSCRIBED') {
            resolve();
          }

          if (
            status === 'CHANNEL_ERROR' ||
            status === 'TIMED_OUT' ||
            status === 'CLOSED'
          ) {
            reject(new Error(
              'Could not connect to the call signalling service.'
            ));
          }
        }
      );
    });

    await subscriptionReady;

    if (closed) {
      throw new Error('Call connection was closed.');
    }

    // Only the caller creates the first offer.
    if (isCaller) {
      const offer = await peer.createOffer();

      await peer.setLocalDescription(offer);

      await sendCallSignal(
        callId,
        receiverId,
        'offer',
        peer.localDescription.toJSON()
      );
    }

    return {
      peer,
      localStream,

      close() {
        if (closed) return;

        closed = true;

        if (channel) {
          channel.unsubscribe();
          channel = null;
        }

        peer.ontrack = null;
        peer.onicecandidate = null;

        localStream?.getTracks().forEach(track => {
          track.stop();
        });

        peer.close();
      }
    };

  } catch (error) {
    closed = true;

    if (channel) {
      channel.unsubscribe();
    }

    localStream?.getTracks().forEach(track => {
      track.stop();
    });

    peer.close();

    throw error;
  }
}
