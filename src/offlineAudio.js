import { NativeModules, NativeEventEmitter, Platform, PermissionsAndroid } from 'react-native';

const { LocalAudioHost } = NativeModules;
const emitter = LocalAudioHost ? new NativeEventEmitter(LocalAudioHost) : null;

export const isOfflineHostSupported = Platform.OS === 'android' && Boolean(LocalAudioHost);

export async function ensureHotspotPermissions() {
  if (Platform.OS !== 'android') return true;
  const perms = [
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  ];
  if (Platform.Version >= 33 && PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES) {
    perms.push(PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES);
  }
  try {
    const res = await PermissionsAndroid.requestMultiple(perms);
    return res[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export async function startLocalHotspot() {
  if (!LocalAudioHost) {
    throw new Error('Yerel Wi-Fi modülü yalnızca Android cihazda çalışır.');
  }
  const ok = await ensureHotspotPermissions();
  if (!ok) {
    const err = new Error('Wi-Fi oluşturmak için Konum izni gereklidir.');
    err.code = 'PERMISSION_DENIED';
    throw err;
  }
  return LocalAudioHost.startHotspot();
}

export async function stopLocalHotspot() {
  if (!LocalAudioHost) return;
  try {
    await LocalAudioHost.stopHotspot();
  } catch {}
}

export function openLocationSettings() {
  if (LocalAudioHost?.openLocationSettings) {
    LocalAudioHost.openLocationSettings();
  }
}

export async function startLocalGuideStream({ tourTitle, guideName, port = 3976, atamaId = 0, odaKodu = 'HOTSPOT', onListenerCount, onAudioLevel }) {
  if (!LocalAudioHost) {
    throw new Error('Yerel yayın yalnızca Android cihazda desteklenir.');
  }
  const micOk = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
  if (micOk !== PermissionsAndroid.RESULTS.GRANTED) {
    throw new Error('Mikrofon izni verilmedi.');
  }

  const subs = [];
  if (emitter && onListenerCount) {
    subs.push(emitter.addListener('onLocalListenerCount', (e) => onListenerCount(e?.count || 0)));
  }
  if (emitter && onAudioLevel) {
    subs.push(emitter.addListener('onLocalAudioLevel', (e) => onAudioLevel(e?.level || 0)));
  }

  const info = await LocalAudioHost.startGuideStream(
    tourTitle || 'Canlı Rehber',
    guideName || 'Rehber',
    port,
    Number(atamaId || 0),
    String(odaKodu || 'HOTSPOT')
  );
  return {
    ...info,
    stop: async (completeTour = true) => {
      subs.forEach((s) => s.remove());
      await LocalAudioHost.stopGuideStream(Boolean(completeTour));
    },
  };
}

export async function discoverLocalRooms(timeoutMs = 2500) {
  if (!LocalAudioHost) return [];
  try {
    return await LocalAudioHost.discoverNearby(timeoutMs);
  } catch {
    return [];
  }
}

export async function connectLocalGuest({ ip, port = 3976, onDisconnected }) {
  if (!LocalAudioHost) {
    throw new Error('Yerel ağ dinlemesi yalnızca Android cihazda desteklenir.');
  }
  const sub = emitter
    ? emitter.addListener('onLocalGuestDisconnected', (e) => {
        if (onDisconnected) onDisconnected(e?.reason || 'COMPLETED');
      })
    : null;

  await LocalAudioHost.startGuestListen(ip, port);
  return {
    setMuted: (muted) => LocalAudioHost.setGuestMuted(Boolean(muted)),
    stop: async () => {
      if (sub) sub.remove();
      await LocalAudioHost.stopGuestListen();
    },
  };
}

export async function copyToClipboard(text) {
  const val = String(text || '');
  if (!val) return false;
  if (LocalAudioHost?.copyToClipboard) {
    try {
      return await LocalAudioHost.copyToClipboard(val);
    } catch {
      return false;
    }
  }
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(val);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function getLocalHotspotInfo() {
  if (Platform.OS !== 'android' || !LocalAudioHost?.getHotspotInfo) return null;
  try {
    return await LocalAudioHost.getHotspotInfo();
  } catch {
    return null;
  }
}

export async function getConnectedWifiSsid() {
  if (Platform.OS !== 'android' || !LocalAudioHost?.getConnectedWifiSsid) return '';
  try {
    const ssid = await LocalAudioHost.getConnectedWifiSsid();
    return String(ssid || '').trim();
  } catch {
    return '';
  }
}
