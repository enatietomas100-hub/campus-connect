
import {
  sendCallSignal,
  listenForCallSignals
} from './callService.js';

// Public STUN server for initial testing.
// A TURN server will be needed for reliable connections
// across many different networks.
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

  try {
    // Ask the user for permission to use their devices.
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callType === 'video'
    });

    localStream.getTracks().forEach(track => {
      peer.addTrack(track, localStream);
    });

    // Receive the other student's audio/video.
    peer.ontrack = event => {
      if (onRemoteStream) {
        onRemoteStream(event.streams[0]);
      }
    };

    // Send network connection candidates.
    peer.onicecandidate = async event => {
      if (event.candidate) {
        await sendCallSignal(
          callId,
          receiverId,
          'ice_candidate',
          event.candidate.toJSON()
        );
      }
    };

    // Listen for the other student's signalling data.
    channel = listenForCallSignals(
      callId,
      userId,
      async signal => {
        try {
          if (signal.signal_type === 'offer') {
            await peer.setRemoteDescription(signal.payload);

            const answer = await peer.createAnswer();
            await peer.setLocalDescription(answer);

            await sendCallSignal(
              callId,
              receiverId,
              'answer',
              answer
            );
          }

          if (signal.signal_type === 'answer') {
            await peer.setRemoteDescription(signal.payload);
          }

          if (signal.signal_type === 'ice_candidate') {
            await peer.addIceCandidate(signal.payload);
          }
        } catch (error) {
          console.error('Signal processing error:', error);
        }
      }
    );

    // The caller creates the first offer.
    if (isCaller) {
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);

      await sendCallSignal(
        callId,
        receiverId,
        'offer',
        offer
      );
    }

    return {
      peer,
      localStream,

      close() {
        if (channel) {
          supabaseCleanup();
        }

        localStream?.getTracks().forEach(track => track.stop());
        peer.close();
      }
    };

    function supabaseCleanup() {
      channel.unsubscribe();
    }
  } catch (error) {
    localStream?.getTracks().forEach(track => track.stop());
    peer.close();

    if (channel) {
      channel.unsubscribe();
    }

    throw error;
  }
}
