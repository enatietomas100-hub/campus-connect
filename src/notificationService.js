
let audioContext = null;

export async function enableNotificationSound() {
  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return false;

    if (!audioContext) {
      audioContext = new AudioContextClass();
    }

    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    return true;
  } catch (error) {
    console.error('Could not enable notification sound:', error);
    return false;
  }
}

function playNotificationSound() {
  if (!audioContext || audioContext.state !== 'running') return;

  try {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.value = 880;

    gain.gain.setValueAtTime(0.25, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      audioContext.currentTime + 0.35
    );

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.35);
  } catch (error) {
    console.error('Notification sound error:', error);
  }
}

export async function requestNotificationPermission() {
  if (!('Notification' in window)) {
    return false;
  }

  if (Notification.permission === 'granted') {
    return true;
  }

  if (Notification.permission === 'denied') {
    return false;
  }

  const permission = await Notification.requestPermission();
  return permission === 'granted';
}

function showSystemNotification(title, body) {
  if (
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    try {
      new Notification(title, {
        body,
        icon: '/favicon.ico',
        tag: `campus-connect-${Date.now()}`
      });
    } catch (error) {
      console.error('System notification error:', error);
    }
  }
}

function notifyUser(title, body) {
  playNotificationSound();
  showSystemNotification(title, body);
}

export function startMessageNotifications(supabase, userId) {
  if (!userId) {
    console.error('User ID is required for notifications.');
    return () => {};
  }

  // Private message notifications
  const privateChannel = supabase
    .channel(`private-notifications-${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'cc_messages',
        filter: `receiver_id=eq.${userId}`
      },
      (payload) => {
        const message = payload.new;

        if (message.sender_id === userId) return;

        notifyUser(
          'New private message',
          message.message || 'You received an attachment.'
        );
      }
    )
    .subscribe();

  // Study group message notifications
  const groupChannel = supabase
    .channel(`group-notifications-${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'cc_group_messages'
      },
      (payload) => {
        const message = payload.new;

        if (message.sender_id === userId) return;

        notifyUser(
          'New study group message',
          message.message || 'A new attachment was shared.'
        );
      }
    )
    .subscribe();

  // Cleanup when the user logs out or the app unmounts
  return () => {
    supabase.removeChannel(privateChannel);
    supabase.removeChannel(groupChannel);
  };
}
