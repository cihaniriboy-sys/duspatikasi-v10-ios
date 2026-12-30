import { NativeModules, Platform, PermissionsAndroid } from 'react-native';

const LocalAudioHost = Platform.OS === 'android' ? NativeModules.LocalAudioHost : null;

export function isBleSupported() {
  return Platform.OS === 'android' && Boolean(LocalAudioHost?.startBleAdvertise);
}

export async function ensureBlePermissions(forAdvertise = false) {
  if (Platform.OS !== 'android') return false;
  try {
    if (Platform.Version >= 31) {
      const perms = [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT];
      if (forAdvertise) perms.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE);
      const res = await PermissionsAndroid.requestMultiple(perms);
      return perms.every((p) => res[p] === PermissionsAndroid.RESULTS.GRANTED);
    }
    const loc = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
    return loc === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export async function startBleRoomBroadcast({ mode, code = '', ip = '', port = 3976 }) {
  if (!isBleSupported()) {
    throw new Error('Bluetooth oda yayını yalnızca Android cihazlarda desteklenir.');
  }
  const ok = await ensureBlePermissions(true);
  if (!ok) {
    throw new Error('Bluetooth ve Yakındaki Cihazlar izni verilmedi.');
  }
  const cleanCode = String(code || '').replace(/^DP-/i, '').trim();
  const payload = mode === 'online' ? `O|${cleanCode}` : `L|${ip}:${port}`;
  return await LocalAudioHost.startBleAdvertise(payload);
}

export async function stopBleRoomBroadcast() {
  if (!LocalAudioHost?.stopBleAdvertise) return true;
  try {
    await LocalAudioHost.stopBleAdvertise();
  } catch {}
  return true;
}

export async function scanBleRooms(timeoutMs = 2500) {
  if (!LocalAudioHost?.scanBleRooms) {
    throw new Error('Bluetooth oda taraması yalnızca Android cihazlarda desteklenir.');
  }
  const ok = await ensureBlePermissions(false);
  if (!ok) {
    throw new Error('Bluetooth tarama izni verilmedi.');
  }
  const raw = await LocalAudioHost.scanBleRooms(timeoutMs);
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => {
    if (item.kind === 'O') {
      const shortCode = String(item.value || '').trim();
      return {
        id: `ble_o_${shortCode}_${idx}`,
        is_ble: true,
        is_local: false,
        is_live: true,
        oda_kodu: `DP-${shortCode}`,
        tur_adi: 'Yakındaki Rehber (Bluetooth)',
        rehber_adi: 'Bluetooth Sinyali',
        grup_adi: `Oda Kodu: ${shortCode}`,
        rssi: item.rssi || 0,
      };
    }
    const [ip, portStr] = String(item.value || '').split(':');
    const port = Number(portStr || 3976) || 3976;
    return {
      id: `ble_l_${ip}_${idx}`,
      is_ble: true,
      is_local: true,
      is_live: true,
      ip: (ip || '').trim(),
      port,
      oda_kodu: `${ip}:${port}`,
      tur_adi: 'Yerel Yayın (Bluetooth)',
      rehber_adi: 'Bluetooth Sinyali',
      grup_adi: 'Aynı Wi-Fi / Hotspot',
      rssi: item.rssi || 0,
    };
  });
}
