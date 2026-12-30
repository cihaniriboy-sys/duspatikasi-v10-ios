import { Platform, PermissionsAndroid } from 'react-native';
import { Room, RoomEvent, Track } from 'livekit-client';

let AudioSession = null;
if (Platform.OS !== 'web') {
  try {
    AudioSession = require('@livekit/react-native').AudioSession;
  } catch {}
}

export function getInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return 'D';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export async function ensureMicPermission() {
  if (Platform.OS !== 'android') return true;
  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      {
        title: 'Mikrofon İzni',
        message: 'Canlı rehber ses yayını yapabilmek için mikrofon iznine ihtiyacımız var.',
        buttonPositive: 'İzin Ver',
        buttonNegative: 'İptal',
      }
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch (e) {
    console.log('Mic permission error:', e);
    return false;
  }
}

async function startNativeAudio() {
  if (Platform.OS === 'web' || !AudioSession) return;
  try {
    await AudioSession.startAudioSession();
  } catch (e) {
    console.log('AudioSession start error:', e);
  }
}

async function stopNativeAudio() {
  if (Platform.OS === 'web' || !AudioSession) return;
  try {
    await AudioSession.stopAudioSession();
  } catch {}
}

function encodeDataPacket(obj) {
  const str = JSON.stringify(obj);
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i) & 0xff;
  return bytes;
}

function decodeDataPacket(payload) {
  try {
    let str = '';
    if (typeof TextDecoder !== 'undefined') {
      str = new TextDecoder().decode(payload);
    } else {
      for (let i = 0; i < payload.length; i++) str += String.fromCharCode(payload[i]);
    }
    return JSON.parse(str);
  } catch {
    return null;
  }
}

export async function sendRoomData(room, obj, destinationIdentities) {
  if (!room?.localParticipant) return;
  try {
    const opts = { reliable: true };
    if (Array.isArray(destinationIdentities) && destinationIdentities.length > 0) {
      opts.destinationIdentities = destinationIdentities;
    }
    await room.localParticipant.publishData(encodeDataPacket(obj), opts);
  } catch (e) {
    console.log('publishData error:', e);
  }
}

export async function connectGuideAudio({
  url,
  token,
  noiseSuppression = true,
  onListenerCount,
  onParticipantsChange,
  onParticipantEvent,
  onHandRaise,
  onSpeakRelease,
  onLostGuestAlert,
  onChatMessage,
  onConnectionState,
  onAudioLevel,
  onDisconnected,
}) {
  const hasPerm = await ensureMicPermission();
  if (!hasPerm) {
    throw new Error('Mikrofon izni verilmedi.');
  }

  await startNativeAudio();
  const room = new Room({
    adaptiveStream: false,
    dynacast: false,
    audioCaptureDefaults: {
      echoCancellation: true,
      noiseSuppression: Boolean(noiseSuppression),
      autoGainControl: true,
    },
  });

  const normalizeQuality = (q) => {
    if (q === undefined || q === null) return 'good';
    const s = String(q).toLowerCase();
    if (s === '3' || s === 'excellent') return 'excellent';
    if (s === '2' || s === 'good') return 'good';
    if (s === '1' || s === 'poor') return 'poor';
    if (s === '4' || s === 'lost') return 'lost';
    return 'good';
  };

  const buildParticipantList = () => {
    const arr = [];
    if (room.remoteParticipants) {
      room.remoteParticipants.forEach((p) => {
        const displayName = p.name || p.identity || 'Dinleyici';
        arr.push({
          identity: p.identity,
          name: displayName,
          initials: getInitials(displayName),
          canPublish: Boolean(p.permissions?.canPublish),
          isSpeaking: Boolean(p.isSpeaking),
          connectionQuality: normalizeQuality(p.connectionQuality),
        });
      });
    }
    if (onListenerCount) onListenerCount(arr.length);
    if (onParticipantsChange) onParticipantsChange(arr);
  };

  let speakPoll = null;
  room.on(RoomEvent.ParticipantConnected, (p) => {
    buildParticipantList();
    if (onParticipantEvent) {
      onParticipantEvent({
        type: 'joined',
        identity: p?.identity,
        name: p?.name || p?.identity || 'Bir katılımcı',
      });
    }
  });

  room.on(RoomEvent.ParticipantDisconnected, (p) => {
    buildParticipantList();
    if (onParticipantEvent) {
      onParticipantEvent({
        type: 'left',
        identity: p?.identity,
        name: p?.name || p?.identity || 'Bir katılımcı',
      });
    }
  });

  room.on(RoomEvent.ParticipantPermissionsChanged, () => {
    buildParticipantList();
  });

  room.on(RoomEvent.ConnectionQualityChanged, () => {
    buildParticipantList();
  });

  room.on(RoomEvent.DataReceived, (payload, participant) => {
    const msg = decodeDataPacket(payload);
    if (!msg) return;
    if (msg.type === 'HAND_RAISE' && onHandRaise) {
      onHandRaise({
        identity: participant?.identity || msg.identity,
        name: participant?.name || msg.name || 'Katılımcı',
        raised: Boolean(msg.raised),
      });
    } else if (msg.type === 'RELEASE_SPEAK' && onSpeakRelease) {
      onSpeakRelease({
        identity: participant?.identity || msg.identity,
      });
    } else if (msg.type === 'LOST_GUEST_ALERT' && onLostGuestAlert) {
      onLostGuestAlert({
        identity: participant?.identity || msg.identity || '',
        name: participant?.name || msg.name || 'Katılımcı',
        lat: msg.lat,
        lng: msg.lng,
      });
    } else if (msg.type === 'CHAT_MESSAGE' && onChatMessage && msg.text) {
      onChatMessage({
        id: msg.id || `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        senderIdentity: participant?.identity || msg.senderIdentity || '',
        senderName: participant?.name || msg.senderName || 'Katılımcı',
        isGuide: Boolean(msg.isGuide),
        text: String(msg.text),
        lat: msg.lat || null,
        lng: msg.lng || null,
        imageUrl: msg.imageUrl || null,
        audioUrl: msg.audioUrl || null,
        audioDurationSec: msg.audioDurationSec || 0,
        ts: msg.ts || Date.now(),
      });
    }
  });

  room.on(RoomEvent.Reconnecting, () => {
    if (onConnectionState) onConnectionState('reconnecting');
  });

  room.on(RoomEvent.Reconnected, () => {
    if (onConnectionState) onConnectionState('reconnected');
  });

  room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
    buildParticipantList();
    if (!onAudioLevel) return;
    const localSpeaker = (speakers || []).find((p) => p.isLocal);
    if (localSpeaker) {
      onAudioLevel(Math.max(0.35, localSpeaker.audioLevel || room.localParticipant?.audioLevel || 0.45));
    } else {
      onAudioLevel(0);
    }
  });

  room.on(RoomEvent.Reconnecting, () => {
    if (onConnectionState) onConnectionState('reconnecting');
  });

  room.on(RoomEvent.Reconnected, () => {
    if (onConnectionState) onConnectionState('reconnected');
  });

  room.on(RoomEvent.ParticipantConnected, (p) => {
    if (p?.identity?.startsWith('guide_') && onGuidePresence) {
      onGuidePresence(true);
    }
  });

  room.on(RoomEvent.ParticipantDisconnected, (p) => {
    if (p?.identity?.startsWith('guide_') && onGuidePresence) {
      onGuidePresence(false);
    }
  });

  room.on(RoomEvent.Disconnected, () => {
    if (speakPoll) clearInterval(speakPoll);
    if (onDisconnected) onDisconnected();
  });

  await room.connect(url, token);
  await room.localParticipant.setMicrophoneEnabled(true);
  if (onAudioLevel) {
    speakPoll = setInterval(() => {
      const lp = room.localParticipant;
      if (!lp) return;
      const lvl = lp.isSpeaking ? Math.max(0.3, lp.audioLevel || 0.4) : (lp.audioLevel > 0.04 ? lp.audioLevel : 0);
      onAudioLevel(lvl);
    }, 110);
  }
  buildParticipantList();
  return room;
}

export async function setGuideMicMuted(room, muted) {
  if (!room?.localParticipant) return;
  try {
    await room.localParticipant.setMicrophoneEnabled(!muted);
  } catch {}
}

export async function disconnectRoom(room) {
  if (room) {
    try {
      await room.disconnect();
    } catch {}
  }
  await stopNativeAudio();
}

export async function setGuestSpeakerMode(speakerEnabled, loudMode = false) {
  if (Platform.OS === 'web') return;
  try {
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      shouldDuckAndroid: !loudMode,
      playThroughEarpieceAndroid: !speakerEnabled,
    });
  } catch {}
}

export async function connectGuestAudio({
  url,
  token,
  onTrackActive,
  onAnnouncement,
  onChatMessage,
  onChatSettings,
  onChatHistory,
  onSpeakPolicy,
  onMeetingTimer,
  onPinnedNotice,
  onSubtitle,
  onSessionEnded,
  onSpeakPermissionChange,
  onConnectionState,
  onGuidePresence,
  onDisconnected,
}) {
  await startNativeAudio();
  const room = new Room({
    adaptiveStream: false,
    dynacast: false,
    audioCaptureDefaults: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const attachedElements = [];

  room.on(RoomEvent.TrackSubscribed, (track) => {
    if (track.kind !== Track.Kind.Audio) return;
    if (onTrackActive) onTrackActive(true);
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      try {
        const el = track.attach();
        el.autoplay = true;
        el.style.display = 'none';
        document.body.appendChild(el);
        attachedElements.push(el);
        el.play().catch(() => {});
      } catch {}
    }
  });

  room.on(RoomEvent.TrackUnsubscribed, (track) => {
    if (track.kind !== Track.Kind.Audio) return;
    if (Platform.OS === 'web') {
      try {
        const els = track.detach();
        els.forEach((el) => el.remove());
      } catch {}
    }
    if (onTrackActive) onTrackActive(false);
  });

  room.on(RoomEvent.DataReceived, (payload, participant) => {
    const msg = decodeDataPacket(payload);
    if (!msg) return;
    if (msg.type === 'ANNOUNCEMENT' && msg.text && onAnnouncement) {
      onAnnouncement(msg.text);
    } else if (msg.type === 'CHAT_MESSAGE' && msg.text && onChatMessage) {
      onChatMessage({
        id: msg.id || `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        senderIdentity: participant?.identity || msg.senderIdentity || '',
        senderName: participant?.name || msg.senderName || 'Katılımcı',
        isGuide: Boolean(msg.isGuide),
        text: String(msg.text),
        lat: msg.lat || null,
        lng: msg.lng || null,
        imageUrl: msg.imageUrl || null,
        audioUrl: msg.audioUrl || null,
        audioDurationSec: msg.audioDurationSec || 0,
        ts: msg.ts || Date.now(),
      });
    } else if (msg.type === 'CHAT_SETTINGS' && onChatSettings) {
      onChatSettings({ chatLocked: Boolean(msg.chatLocked) });
    } else if (msg.type === 'SPEAK_POLICY' && onSpeakPolicy) {
      onSpeakPolicy({ allowSpeakRequests: Boolean(msg.allowSpeakRequests) });
    } else if (msg.type === 'MEETING_TIMER' && onMeetingTimer) {
      onMeetingTimer({ endTs: msg.endTs || 0, label: msg.label || '' });
    } else if (msg.type === 'PINNED_NOTICE' && onPinnedNotice) {
      onPinnedNotice({ text: msg.text || '' });
    } else if (msg.type === 'SUBTITLE' && onSubtitle) {
      onSubtitle({ text: msg.text || '', lang: msg.lang || 'tr' });
    } else if (msg.type === 'SESSION_ENDED' && onSessionEnded) {
      onSessionEnded({ completeTour: Boolean(msg.completeTour) });
    } else if (msg.type === 'CHAT_HISTORY' && onChatHistory) {
      onChatHistory({
        messages: Array.isArray(msg.messages) ? msg.messages : [],
        chatLocked: Boolean(msg.chatLocked),
        allowSpeakRequests: msg.allowSpeakRequests !== undefined ? Boolean(msg.allowSpeakRequests) : true,
        meetingTimer: msg.meetingTimer || null,
        pinnedNotice: msg.pinnedNotice || '',
      });
    }
  });

  room.on(RoomEvent.ParticipantPermissionsChanged, async (prevPerms, participant) => {
    if (!participant?.isLocal) return;
    const canPub = Boolean(participant.permissions?.canPublish);
    if (canPub) {
      const ok = await ensureMicPermission();
      if (ok) {
        try {
          await room.localParticipant.setMicrophoneEnabled(true);
        } catch {}
      }
    } else {
      try {
        await room.localParticipant.setMicrophoneEnabled(false);
      } catch {}
    }
    if (onSpeakPermissionChange) onSpeakPermissionChange(canPub);
  });

  room.on(RoomEvent.Reconnecting, () => {
    if (onConnectionState) onConnectionState('reconnecting');
  });

  room.on(RoomEvent.Reconnected, () => {
    if (onConnectionState) onConnectionState('reconnected');
  });

  room.on(RoomEvent.ParticipantConnected, (p) => {
    if (p?.identity?.startsWith('guide_') && onGuidePresence) {
      onGuidePresence(true);
    }
  });

  room.on(RoomEvent.ParticipantDisconnected, (p) => {
    if (p?.identity?.startsWith('guide_') && onGuidePresence) {
      onGuidePresence(false);
    }
  });

  room.on(RoomEvent.Disconnected, () => {
    attachedElements.forEach((el) => {
      try {
        el.remove();
      } catch {}
    });
    if (onDisconnected) onDisconnected();
  });

  await room.connect(url, token);
  return {
    room,
    setMuted: (muted) => {
      attachedElements.forEach((el) => {
        el.muted = Boolean(muted);
      });
      if (room.remoteParticipants) {
        room.remoteParticipants.forEach((p) => {
          p.audioTrackPublications.forEach((pub) => {
            if (pub.audioTrack?.mediaStreamTrack) {
              pub.audioTrack.mediaStreamTrack.enabled = !muted;
            }
          });
        });
      }
    },
  };
}
