
import { supabase } from './supabase.js';

// Create a new audio or video call
export async function createCall(receiverId, callType = 'audio') {
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('Please sign in first.');

  const { data, error } = await supabase
    .from('cc_calls')
    .insert({
      caller_id: user.id,
      receiver_id: receiverId,
      call_type: callType,
      status: 'ringing'
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

// Accept, reject, cancel, or end a call
export async function updateCallStatus(callId, status) {
  const allowed = [
    'accepted',
    'rejected',
    'cancelled',
    'ended',
    'missed'
  ];

  if (!allowed.includes(status)) {
    throw new Error('Invalid call status.');
  }

  const { data, error } = await supabase
    .from('cc_calls')
    .update({
      status,
      updated_at: new Date().toISOString()
    })
    .eq('id', callId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

// Hide a call from the current student's history only
export async function hideCallHistory(callId) {
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('Please sign in first.');

  const { error } = await supabase
    .from('cc_hidden_calls')
    .upsert(
      {
        user_id: user.id,
        call_id: callId
      },
      {
        onConflict: 'user_id,call_id'
      }
    );

  if (error) throw error;
}

// Send a WebRTC signalling message
export async function sendCallSignal(
  callId,
  receiverId,
  signalType,
  payload
) {
  const allowed = ['offer', 'answer', 'ice_candidate'];

  if (!allowed.includes(signalType)) {
    throw new Error('Invalid signal type.');
  }

  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) throw new Error('Please sign in first.');

  const { data, error } = await supabase
    .from('cc_call_signals')
    .insert({
      call_id: callId,
      sender_id: user.id,
      receiver_id: receiverId,
      signal_type: signalType,
      payload
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

// Listen for incoming calls
export function listenForCalls(userId, onCall) {
  return supabase
    .channel('incoming-calls-' + userId)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'cc_calls',
        filter: 'receiver_id=eq.' + userId
      },
      payload => onCall(payload.new)
    )
    .subscribe();
}

// Listen for WebRTC signalling messages
export function listenForCallSignals(
  callId,
  userId,
  onSignal,
  onStatus
) {
  return supabase
    .channel('call-signals-' + callId + '-' + userId)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'cc_call_signals',
        filter: 'call_id=eq.' + callId
      },
      payload => {
        const signal = payload.new;

        if (signal.receiver_id === userId) {
          onSignal(signal);
        }
      }
    )
    .subscribe(onStatus);
}
