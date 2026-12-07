import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Alert,
  ScrollView,
  Image,
  ImageBackground,
  Modal,
  Animated,
  PermissionsAndroid,
  Platform,
  Linking,
  NativeModules,
  Share,
} from 'react-native';

import { Room, RoomEvent } from 'livekit-client';
import { AudioSession, AndroidAudioTypePresets } from '@livekit/react-native';
import QRCodeCore from 'qrcode/lib/core/qrcode';
import Zeroconf from 'react-native-zeroconf';
import * as Crypto from 'expo-crypto';
import { p256 } from '@noble/curves/nist.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { utf8ToBytes, hexToBytes, bytesToHex } from '@noble/hashes/utils.js';

const DEFAULT_HOST = '192.168.0.25';
const MDNS_HOST_CANDIDATES = ['DESKTOP-HKG6HM6.local', 'duspatikasi-rehber.local', 'rehber.local'];
const PREDEFINED_HOST_CANDIDATES = ['192.168.0.25', '192.168.8.10', '192.168.1.10', '10.0.0.10'];

// Yalnızca Root Public Key (ECDSA P-256) gömülüdür; hiçbir private key APK içinde tutulmaz.
const V10_ROOT_PUBLIC_HEX =
  '04913009b15ccc874aa01d7e08b594c852e3d0c823724fb4da5b69d4d978af3bf82d94e26436d17e48568b674f844a941e0d671532397558b2d161f69bddc797ac';

function base64ToUint8Array(b64) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = String(b64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
  const len = clean.length;
  let bytesLen = Math.floor((len * 3) / 4);
  if (clean.endsWith('==')) bytesLen -= 2;
  else if (clean.endsWith('=')) bytesLen -= 1;
  const out = new Uint8Array(bytesLen);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const a = chars.indexOf(clean[i]);
    const b = chars.indexOf(clean[i + 1]);
    const c = chars.indexOf(clean[i + 2]);
    const d = chars.indexOf(clean[i + 3]);
    out[p++] = (a << 2) | (b >> 4);
    if (c >= 0 && p < bytesLen) out[p++] = ((b & 15) << 4) | (c >> 2);
    if (d >= 0 && p < bytesLen) out[p++] = ((c & 3) << 6) | d;
  }
  return out;
}

function uint8ToBase64(bytes) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += chars[b0 >> 2];
    out += chars[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? chars[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < bytes.length ? chars[b2 & 63] : '=';
  }
  return out;
}

function generateNonce(byteLen = 16) {
  const rand = Crypto.getRandomBytes(byteLen);
  return bytesToHex(rand);
}

function verifyV10DiscoverResponse(data, expectedNonce) {
  try {
    if (!data || data.status !== 'success' || data.service !== 'duspatikasi-live' || data.protocol !== 10) {
      return false;
    }
    if (data.livekit_reachable !== true || data.nonce !== expectedNonce) {
      return false;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof data.expires_at !== 'number' || data.expires_at < nowSec - 30) {
      return false;
    }
    const cert = data.server_cert;
    if (!cert || !cert.server_id || !cert.server_public_hex || !cert.root_sig_b64) {
      return false;
    }
    if (nowSec < Number(cert.valid_from || 0) - 30 || nowSec > Number(cert.valid_until || 0) + 30) {
      return false;
    }
    const certMsg = `server_cert|${cert.server_id}|${cert.server_public_hex}|${cert.valid_from}|${cert.valid_until}`;
    const certOk = p256.verify(
      base64ToUint8Array(cert.root_sig_b64),
      utf8ToBytes(certMsg),
      hexToBytes(V10_ROOT_PUBLIC_HEX),
      { format: 'der', lowS: false }
    );
    if (!certOk) return false;

    const roomsHash = bytesToHex(sha256(utf8ToBytes(JSON.stringify(data.active_rooms || []))));
    if (roomsHash !== data.rooms_sha256) return false;

    const respMsg = `v10_discover|${data.server_id}|${data.host}|${data.ws_port}|${data.api_port}|${data.nonce}|${data.issued_at}|${data.expires_at}|${data.rooms_sha256}`;
    return p256.verify(
      base64ToUint8Array(data.response_sig_b64),
      utf8ToBytes(respMsg),
      hexToBytes(cert.server_public_hex),
      { format: 'der', lowS: false }
    );
  } catch (e) {
    return false;
  }
}

function QrMatrixView({ value, size = 160 }) {
  if (!value) return null;
  let modules = null;
  let count = 0;
  let errMsg = '';
  try {
    const qr = QRCodeCore.create(value, { errorCorrectionLevel: 'M' });
    count = qr.modules.size;
    modules = qr.modules.data;
  } catch (e) {
    errMsg = e?.message || 'QR oluşturulamadı';
  }
  if (errMsg || !modules || !count) {
    return (
      <Text style={{ color: '#DC2626', fontSize: 11, textAlign: 'center' }}>
        QR Hatası: {errMsg}
      </Text>
    );
  }
  const cell = Math.floor(size / count);
  const actualSize = cell * count;
  const rows = [];
  for (let r = 0; r < count; r++) {
    const cols = [];
    for (let c = 0; c < count; c++) {
      const dark = modules[r * count + c] ? '#000000' : '#FFFFFF';
      cols.push(<View key={c} style={{ width: cell, height: cell, backgroundColor: dark }} />);
    }
    rows.push(<View key={r} style={{ flexDirection: 'row' }}>{cols}</View>);
  }
  return (
    <View style={{ padding: 14, backgroundColor: '#FFFFFF', borderRadius: 12, alignSelf: 'center', borderWidth: 2, borderColor: '#CBD5E1' }}>
      <View style={{ width: actualSize, height: actualSize, backgroundColor: '#FFFFFF' }}>{rows}</View>
    </View>
  );
}

const LEVEL_THRESHOLDS = [
  { name: 'Gezgin', min: 0, max: 2, perk: '%1 Düş Puan & kulüp avantajları' },
  { name: 'Kâşif Gezgin', min: 3, max: 5, perk: 'Öncelikli duyuru erişimi' },
  { name: 'Dünya Gezgini', min: 6, max: 10, perk: 'Erken rezervasyon erişimi' },
  { name: 'Usta Gezgin', min: 11, max: 20, perk: 'Özel etkinlik davetleri' },
  { name: 'Efsane Gezgin', min: 21, max: 30, perk: 'Blue Melody / seçili ödüller' },
  { name: 'Düş Elçisi', min: 31, max: 999, perk: 'Davetli kulüp etkinlikleri' },
];

const THEMES = {
  light: {
    mode: 'light',
    bg: '#FAF7F4',
    headerBg: '#FFFFFF',
    cardBg: '#FFFFFF',
    cardAlt: '#F3ECE8',
    inputBg: '#FFFFFF',
    border: '#EAE2DC',
    text: '#1E293B',
    textMuted: '#64748B',
    primary: '#C81E32',
    primarySoft: '#FDE8EA',
    price: '#059669',
    priceSoft: '#ECFDF5',
    tabBg: '#FFFFFF',
    offlineBg: '#ECFDF5',
    offlineBorder: '#10B981',
    offlineTitle: '#047857',
    offlineText: '#334155',
    logBg: '#F1F5F9',
    logText: '#334155',
    statusBar: 'dark-content',
  },
  dark: {
    mode: 'dark',
    bg: '#0E1117',
    headerBg: '#131722',
    cardBg: '#161B26',
    cardAlt: '#1E2433',
    inputBg: '#0E1117',
    border: '#232A3B',
    text: '#F8FAFC',
    textMuted: '#94A3B8',
    primary: '#E11D48',
    primarySoft: '#2A121D',
    price: '#10B981',
    priceSoft: '#064E3B',
    tabBg: '#131722',
    offlineBg: '#0D2926',
    offlineBorder: '#10B981',
    offlineTitle: '#6EE7B7',
    offlineText: '#CBD5E1',
    logBg: '#131722',
    logText: '#CBD5E1',
    statusBar: 'light-content',
  },
};

export default function App() {
  // --- Tema, Splash & Navigasyon ---
  const [themeMode, setThemeMode] = useState('light'); // 'light' | 'dark'
  const T = THEMES[themeMode];

  const [showSplash, setShowSplash] = useState(true);
  const splashOpacity = useRef(new Animated.Value(1)).current;
  const [activeTab, setActiveTab] = useState('tours'); // 'tours' | 'guide' | 'mytours' | 'club'
  const [logoFailed, setLogoFailed] = useState(false);

  // --- Sunucu / Ağ Ayarı ---
  const [apiHost, setApiHost] = useState(DEFAULT_HOST);
  const [showHostModal, setShowHostModal] = useState(false);
  const [isOfflineApi, setIsOfflineApi] = useState(false);

  // --- Turlar & Rezervasyon ---
  const [tours, setTours] = useState([]);
  const [toursLoading, setToursLoading] = useState(false);
  const [toursError, setToursError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [tourFilter, setTourFilter] = useState(''); // '' | 'konaklamali' | 'gunubirlik'
  const [selectedTour, setSelectedTour] = useState(null);
  const [detailTab, setDetailTab] = useState('info');
  const [showReserveForm, setShowReserveForm] = useState(false);
  const [resGuests, setResGuests] = useState('2');
  const [resRoomType, setResRoomType] = useState('double');
  const [resName, setResName] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resEmail, setResEmail] = useState('');
  const [resLoading, setResLoading] = useState(false);

  // --- Üyelik (OTP + Bearer Token), Profil & Düş Puan ---
  const [user, setUser] = useState(null);
  const [accessToken, setAccessToken] = useState('');
  const [reservations, setReservations] = useState([]);
  const [authIdentifier, setAuthIdentifier] = useState('');
  const [authName, setAuthName] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [demoOtpHint, setDemoOtpHint] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [offlineProgramModal, setOfflineProgramModal] = useState(null);

  // --- Canlı Rehber Sesi (LiveKit) ---
  const [role, setRole] = useState('listener');
  const [networkMode, setNetworkMode] = useState('local');
  const [serverUrl, setServerUrl] = useState('wss://duspatikasi-wui1bzml.livekit.cloud');
  const [roomCode, setRoomCode] = useState('tur1');
  const [participantName, setParticipantName] = useState('Misafir_' + Math.floor(100 + Math.random() * 900));
  const [token, setToken] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isMicOn, setIsMicOn] = useState(true);
  const [listenerCount, setListenerCount] = useState(0);
  const [guideSpeaking, setGuideSpeaking] = useState(false);
  const [connStateLabel, setConnStateLabel] = useState('Hazır');
  const [audioOutputs, setAudioOutputs] = useState([]);
  const [selectedOutput, setSelectedOutput] = useState('');
  const [rtcStats, setRtcStats] = useState({ connectMs: 0, rttMs: null, jitterMs: null, packetsLost: 0 });
  const [logs, setLogs] = useState([]);

  // --- Otomatik Yerel Sunucu Keşfi & QR (v9) ---
  const [discoveryStatus, setDiscoveryStatus] = useState('idle'); // 'idle' | 'scanning' | 'found' | 'not_found'
  const [discoveredServer, setDiscoveredServer] = useState(null); // { host, serverId, serverName, method, rooms }
  const [discoveryError, setDiscoveryError] = useState('');
  const [showDevPanel, setShowDevPanel] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrInput, setQrInput] = useState('');
  const [guideCertJson, setGuideCertJson] = useState('');
  const [guideUsername, setGuideUsername] = useState('');
  const [guidePassword, setGuidePassword] = useState('');
  const [guideAuthStatus, setGuideAuthStatus] = useState('idle'); // 'idle' | 'loading' | 'pending' | 'approved' | 'error'
  const [guideAuthMsg, setGuideAuthMsg] = useState('');
  const [guideCertsList, setGuideCertsList] = useState([]);
  const [isHardwareKey, setIsHardwareKey] = useState(false);
  const [keySecurityLevel, setKeySecurityLevel] = useState('RAM');
  const devicePrivRef = useRef(null);
  const [devicePubHex, setDevicePubHex] = useState(() => {
    const priv = Crypto.getRandomBytes(32);
    devicePrivRef.current = priv;
    return bytesToHex(p256.getPublicKey(priv, false));
  });
  const lastSuccessHostRef = useRef(DEFAULT_HOST);

  const applyGuideAuthResponse = (data) => {
    try {
      if (!data || typeof data !== 'object') {
        throw new Error('Sunucudan geçersiz veri formatı döndü.');
      }
      if (data.status === 'pending_approval') {
        setGuideAuthStatus('pending');
        setGuideAuthMsg(data.message || 'Cihazınız yönetici onayı bekliyor.');
        addLog(`⏳ ${data.message || 'Onay bekliyor'}`);
        return;
      }
      if (data.status === 'approved') {
        setGuideAuthStatus('approved');
        setGuideAuthMsg(data.message || 'Yetki indirildi.');
        const list = Array.isArray(data.certs) ? data.certs : [];
        setGuideCertsList(list);
        if (data.guide_name) setParticipantName(String(data.guide_name));
        if (data.active_cert) {
          setGuideCertJson(typeof data.active_cert === 'string' ? data.active_cert : JSON.stringify(data.active_cert));
        }
        if (data.active_room) {
          setRoomCode(String(data.active_room));
        }
        addLog(`✅ Rehber doğrulandı (${data.guide_name || ''}): ${list.length} adet yetki belgesi indirildi.`);
        return;
      }
      setGuideAuthStatus('error');
      setGuideAuthMsg(data.message || 'Doğrulama başarısız.');
      addLog(`❌ Rehber girişi: ${data.message || 'Hata'}`);
    } catch (err) {
      setGuideAuthStatus('error');
      setGuideAuthMsg('Yetki işleme hatası: ' + err.message);
      addLog(`❌ Yetki hatası: ${err.message}`);
    }
  };

  const handleGuideLoginAndSync = async () => {
    const hostIp = apiHost.trim() || lastSuccessHostRef.current || DEFAULT_HOST;
    if (!guideUsername.trim() || !guidePassword) {
      Alert.alert('Eksik Bilgi', 'Lütfen kullanıcı adı/e-posta ve şifrenizi girin.');
      return;
    }
    try {
      setGuideAuthStatus('loading');
      setGuideAuthMsg('Sunucuya bağlanılıyor...');
      const res = await fetch(`http://${hostIp}/duspatikasiyeni/api/v10_guide_auth.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'login',
          username: guideUsername.trim(),
          password: guidePassword,
          device_public_hex: devicePubHex,
          cihaz_adi: `${Platform.OS === 'android' ? 'Android' : 'iPhone'} Rehber Cihazı`,
          platform: Platform.OS,
          security_level: isHardwareKey ? keySecurityLevel : 'RAM',
        }),
      });
      const data = await res.json();
      applyGuideAuthResponse(data);
    } catch (err) {
      setGuideAuthStatus('error');
      setGuideAuthMsg('Sunucuya ulaşılamadı: ' + err.message);
      addLog(`❌ Rehber giriş hatası: ${err.message}`);
    }
  };

  const handleSyncCertsWithKey = async () => {
    const hostIp = apiHost.trim() || lastSuccessHostRef.current || DEFAULT_HOST;
    try {
      setGuideAuthStatus('loading');
      setGuideAuthMsg('Yetki belgeleri kontrol ediliyor...');
      const ts = Math.floor(Date.now() / 1000);
      const nonce = generateNonce(16);
      const msg = `v10_sync_certs|${devicePubHex}|${ts}|${nonce}`;
      const mod = NativeModules.DeviceKeyModule;
      let sigB64 = '';
      if (isHardwareKey && mod && typeof mod.signChallenge === 'function') {
        sigB64 = await mod.signChallenge(msg);
      } else {
        const sigBytes = p256.sign(utf8ToBytes(msg), devicePrivRef.current, { format: 'der' });
        sigB64 = uint8ToBase64(sigBytes);
      }
      const res = await fetch(`http://${hostIp}/duspatikasiyeni/api/v10_guide_auth.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sync_certs',
          device_public_hex: devicePubHex,
          challenge_ts: ts,
          challenge_nonce: nonce,
          challenge_sig_b64: sigB64,
          security_level: isHardwareKey ? keySecurityLevel : 'RAM',
        }),
      });
      const data = await res.json();
      applyGuideAuthResponse(data);
    } catch (err) {
      setGuideAuthStatus('error');
      setGuideAuthMsg('Senkronizasyon hatası: ' + err.message);
    }
  };

  useEffect(() => {
    const mod = NativeModules.DeviceKeyModule;
    if (mod && typeof mod.getPublicKeyHex === 'function') {
      mod.getPublicKeyHex()
        .then((hwPub) => {
          if (typeof hwPub === 'string' && /^04[0-9a-fA-F]{128}$/.test(hwPub)) {
            const cleanHex = hwPub.toLowerCase();
            setDevicePubHex(cleanHex);
            setIsHardwareKey(true);
            devicePrivRef.current = null;
            if (typeof mod.getKeySecurityLevel === 'function') {
              mod.getKeySecurityLevel().then((lvl) => {
                const s = String(lvl || 'KEYSTORE');
                setKeySecurityLevel(s);
                addLog(`🔑 Keystore (${s}): ${cleanHex}`);
              }).catch(() => {});
            } else {
              setKeySecurityLevel('KEYSTORE');
              addLog(`🔑 Keystore: ${cleanHex}`);
            }
          }
        })
        .catch(() => {});
    }
  }, []);

  const roomRef = useRef(null);
  const statsTimerRef = useRef(null);

  const logoUrl = `http://${apiHost.trim()}/duspatikasi/uploads/logo/logo.png`;

  const addLog = (msg) => {
    const time = new Date().toLocaleTimeString();
    setLogs((prev) => [`[${time}] ${msg}`, ...prev.slice(0, 15)]);
  };

  const scanMdnsServices = () =>
    new Promise((resolve) => {
      const found = [];
      let zc = null;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        try {
          if (zc) zc.stop();
        } catch (e) {}
        resolve(found);
      };
      try {
        zc = new Zeroconf();
        zc.on('resolved', (srv) => {
          const addr = (srv?.addresses && srv.addresses[0]) || srv?.host;
          if (addr && !found.includes(addr)) found.push(addr);
        });
        zc.on('error', () => finish());
        zc.scan('duspatikasi', 'tcp', 'local.');
        setTimeout(finish, 1800);
      } catch (e) {
        finish();
      }
    });

  const probeServerHost = async (host, methodLabel) => {
    const cleanHost = String(host || '').trim();
    if (!cleanHost) return null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1800);
    const nonce = generateNonce(24);
    try {
      const res = await fetch(`http://${cleanHost}/duspatikasiyeni/api/v10_discover.php?nonce=${encodeURIComponent(nonce)}`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return null;
      const data = await res.json();
      if (verifyV10DiscoverResponse(data, nonce)) {
        return {
          host: cleanHost,
          serverId: data.server_id,
          serverName: data.server_name || 'Düş Patikası Saha Sunucusu',
          method: methodLabel,
          rooms: Array.isArray(data.active_rooms) ? data.active_rooms : [],
        };
      }
      return null;
    } catch (e) {
      clearTimeout(timer);
      return null;
    }
  };

  const discoverLocalServer = async (preferredHost) => {
    setDiscoveryStatus('scanning');
    setDiscoveryError('');
    const candidates = [];
    const seen = new Set();
    const pushCand = (h, method) => {
      const k = String(h || '').trim();
      if (k && !seen.has(k)) {
        seen.add(k);
        candidates.push({ host: k, method });
      }
    };
    if (preferredHost) pushCand(preferredHost, 'QR / Doğrudan');
    const mdnsHosts = await scanMdnsServices();
    mdnsHosts.forEach((h) => pushCand(h, 'mDNS / Bonjour (_duspatikasi._tcp)'));
    pushCand(lastSuccessHostRef.current, 'Son Başarılı Sunucu');
    MDNS_HOST_CANDIDATES.forEach((h) => pushCand(h, 'mDNS (.local)'));
    PREDEFINED_HOST_CANDIDATES.forEach((h) => pushCand(h, 'Tanımlı Yerel Sunucu'));

    addLog(`Kriptografik yerel sunucu keşfi (${candidates.length} aday)...`);
    const results = await Promise.all(candidates.map((c) => probeServerHost(c.host, c.method)));
    const valid = results.find((r) => r !== null);

    if (!valid) {
      setDiscoveredServer(null);
      setDiscoveryStatus('not_found');
      setDiscoveryError('Yerel tur sunucusu bulunamadı. Tur Wi-Fi ağına bağlı olduğunuzdan emin olun veya QR / Geliştirici menüsünü kullanın.');
      addLog('⚠️ Otomatik keşif: Yetkili Düş Patikası sunucusu bulunamadı.');
      return null;
    }

    lastSuccessHostRef.current = valid.host;
    setApiHost(valid.host);
    setDiscoveredServer(valid);
    setDiscoveryStatus('found');
    addLog(`✅ Sunucu doğrulandı (${valid.method}): ${valid.serverName} (${valid.rooms.length} aktif yayın)`);

    if (valid.rooms.length === 1) {
      setRoomCode(valid.rooms[0].room);
    }
    return valid;
  };

  const parseQrJoinUrl = (raw) => {
    const text = String(raw || '').trim();
    if (!text) return null;
    const matchHost = text.match(/[?&]host=([^&]+)/i);
    const matchRoom = text.match(/[?&]room=([^&]+)/i);
    if (matchHost && matchRoom) {
      return {
        host: decodeURIComponent(matchHost[1]),
        room: decodeURIComponent(matchRoom[1]),
      };
    }
    if (!text.includes('://') && text.length >= 2 && text.length <= 40) {
      return { host: null, room: text };
    }
    return null;
  };

  const handleDeepLinkUrl = async (url) => {
    if (!url || (!url.startsWith('duspatikasi://') && !url.startsWith('duspatikasi-v10://'))) return;
    const parsed = parseQrJoinUrl(url);
    if (!parsed) return;
    setActiveTab('guide');
    setRole('listener');
    if (parsed.room) setRoomCode(parsed.room);
    if (parsed.host) {
      setApiHost(parsed.host);
      await discoverLocalServer(parsed.host);
    }
    addLog(`📷 QR oturumu alındı: ${parsed.room}`);
  };

  useEffect(() => {
    fetchTours();
    discoverLocalServer();
    Linking.getInitialURL().then((u) => { if (u) handleDeepLinkUrl(u); }).catch(() => {});
    const linkSub = Linking.addEventListener('url', (ev) => {
      if (ev?.url) handleDeepLinkUrl(ev.url);
    });
    const timer = setTimeout(() => {
      Animated.timing(splashOpacity, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }).start(() => setShowSplash(false));
    }, 1000);

    return () => {
      clearTimeout(timer);
      if (linkSub && typeof linkSub.remove === 'function') linkSub.remove();
      if (statsTimerRef.current) clearInterval(statsTimerRef.current);
      if (roomRef.current) roomRef.current.disconnect();
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'guide' && !isConnected && role === 'listener') {
      discoverLocalServer(discoveredServer?.host);
      const t = setInterval(() => {
        discoverLocalServer(discoveredServer?.host);
      }, 5000);
      return () => clearInterval(t);
    }
  }, [activeTab, isConnected, role]);

  const fetchTours = async (qOverride, tipOverride) => {
    const qVal = qOverride !== undefined ? qOverride : searchQuery;
    const tipVal = tipOverride !== undefined ? tipOverride : tourFilter;
    setToursLoading(true);
    setToursError('');
    try {
      const url = `http://${apiHost.trim()}/duspatikasiyeni/api/mobile_tours.php?limit=30&q=${encodeURIComponent(qVal)}&tip=${encodeURIComponent(tipVal)}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.status === 'success') {
        setTours(data.tours || []);
        setIsOfflineApi(false);
      } else {
        setToursError(data.message || 'Turlar alınamadı.');
      }
    } catch (err) {
      setIsOfflineApi(true);
      setToursError('Çevrimdışı mod: Sunucuya ulaşılamıyor. Yerel Rehber sekmesi internet olmadan çalışmaya devam eder.');
    } finally {
      setToursLoading(false);
    }
  };

  const submitReservation = async () => {
    if (!selectedTour) return;
    if (!accessToken) {
      Alert.alert('Üyelik Girişi Gerekli', 'Rezervasyon oluşturmak için önce Kulüp sekmesinden giriş yapınız.', [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Giriş Yap', onPress: () => { setSelectedTour(null); setActiveTab('club'); } },
      ]);
      return;
    }
    const nameToUse = resName.trim() || user?.name || '';
    const phoneToUse = resPhone.trim() || user?.phone || '';
    if (!nameToUse || !phoneToUse) {
      Alert.alert('Eksik Bilgi', 'Lütfen ad soyad ve telefon numaranızı giriniz.');
      return;
    }
    setResLoading(true);
    try {
      const res = await fetch(`http://${apiHost.trim()}/duspatikasiyeni/api/mobile_reserve.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          tour_id: selectedTour.id,
          guests: parseInt(resGuests, 10) || 1,
          room_type: resRoomType,
          name: nameToUse,
          phone: phoneToUse,
          email: resEmail.trim() || user?.email || '',
        }),
      });
      const data = await res.json();
      if (data.status === 'success') {
        Alert.alert(
          'Ön Rezervasyon Alındı',
          `Kod: ${data.reservation_code}\nTarih: ${data.tour_date}\nTutar: ${data.total_amount} ${data.currency}\nDurum: Ödeme Bekliyor\nTahmini Düş Puan: +${data.estimated_dus_puan} ${data.currency}`
        );
        setShowReserveForm(false);
        setSelectedTour(null);
        refreshProfile(accessToken);
      } else {
        Alert.alert('Uyarı', data.message || 'Rezervasyon oluşturulamadı.');
      }
    } catch (err) {
      Alert.alert('Bağlantı Hatası', 'Rezervasyon için sunucu bağlantısı gereklidir.');
    } finally {
      setResLoading(false);
    }
  };

  const handleRequestOtp = async () => {
    if (!authIdentifier.trim()) {
      Alert.alert('Uyarı', 'Telefon numarası veya e-posta giriniz.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch(`http://${apiHost.trim()}/duspatikasiyeni/api/mobile_auth.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request_otp',
          identifier: authIdentifier.trim(),
          name: authName.trim(),
        }),
      });
      const data = await res.json();
      if (data.status === 'success') {
        setOtpSent(true);
        const preview = data.dev_otp_preview || '';
        setDemoOtpHint(preview);
        if (preview) setOtpCode(preview);
      } else {
        Alert.alert('Hata', data.message || 'Kod gönderilemedi.');
      }
    } catch (err) {
      Alert.alert('Bağlantı Hatası', 'Sunucuya erişilemedi: ' + err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpCode.trim()) {
      Alert.alert('Uyarı', 'Doğrulama kodunu giriniz.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch(`http://${apiHost.trim()}/duspatikasiyeni/api/mobile_auth.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify_otp',
          identifier: authIdentifier.trim(),
          otp: otpCode.trim(),
        }),
      });
      const data = await res.json();
      if (data.status === 'success') {
        setUser(data.user);
        setAccessToken(data.access_token || '');
        setReservations(data.reservations || []);
        setOtpSent(false);
        setDemoOtpHint('');
        setParticipantName(data.user.name);
      } else {
        Alert.alert('Doğrulama Hatası', data.message || 'Kod geçersiz.');
      }
    } catch (err) {
      Alert.alert('Bağlantı Hatası', err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const refreshProfile = async (tok) => {
    if (!tok) return;
    try {
      const res = await fetch(`http://${apiHost.trim()}/duspatikasiyeni/api/mobile_auth.php?action=profile`, {
        headers: { 'Authorization': `Bearer ${tok}` },
      });
      const data = await res.json();
      if (data.status === 'success') {
        setUser(data.user);
        setReservations(data.reservations || []);
      }
    } catch (e) {}
  };

  // --- Canlı Rehber Sesi (LiveKit) ---
  const updateParticipants = (room) => {
    if (room && room.remoteParticipants) {
      setListenerCount(room.remoteParticipants.size);
    }
  };

  const requestAndroidAudioPermissions = async () => {
    if (Platform.OS !== 'android') return true;
    const perms = [];
    if (role === 'guide') perms.push(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    if (Platform.Version >= 31 && PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT) {
      perms.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
    }
    if (perms.length === 0) return true;
    const result = await PermissionsAndroid.requestMultiple(perms);
    if (role === 'guide' && result[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] !== PermissionsAndroid.RESULTS.GRANTED) {
      throw new Error('Rehber yayını için mikrofon izni gereklidir.');
    }
    return true;
  };

  const startRtcStatsPolling = (room) => {
    if (statsTimerRef.current) clearInterval(statsTimerRef.current);
    let loggedDiag = false;
    statsTimerRef.current = setInterval(async () => {
      try {
        const pcs = [
          room?.engine?.pcManager?.subscriber?.pc,
          room?.engine?.pcManager?.subscriber?._pc,
          room?.engine?.pcManager?.publisher?.pc,
          room?.engine?.pcManager?.publisher?._pc,
        ].filter((p, idx, arr) => p && typeof p.getStats === 'function' && arr.indexOf(p) === idx);
        if (pcs.length === 0) return;

        let rttMs = null;
        let jitterMs = null;
        let packetsLost = 0;
        let audioBytes = 0;
        let audioLevel = null;

        for (const pc of pcs) {
          const stats = await pc.getStats();
          stats.forEach((report) => {
            if (report.type === 'candidate-pair' && report.state === 'succeeded' && report.currentRoundTripTime != null) {
              rttMs = Math.round(Number(report.currentRoundTripTime) * 1000);
            }
            const isAudio = report.kind === 'audio' || report.mediaType === 'audio';
            if ((report.type === 'inbound-rtp' || report.type === 'outbound-rtp') && isAudio) {
              if (report.jitter != null) jitterMs = Math.round(Number(report.jitter) * 1000);
              if (report.packetsLost != null) packetsLost = Number(report.packetsLost);
              const b = Number(report.bytesReceived ?? report.bytesSent ?? 0);
              if (b > audioBytes) audioBytes = b;
              if (report.audioLevel != null) audioLevel = Number(report.audioLevel);
            }
            if (report.type === 'media-source' && isAudio && report.audioLevel != null) {
              audioLevel = Number(report.audioLevel);
            }
          });
        }
        setRtcStats((prev) => ({ ...prev, rttMs, jitterMs, packetsLost, audioBytes }));
        if (!loggedDiag && audioBytes > 0) {
          loggedDiag = true;
          addLog(`📊 RTC Veri: ${(audioBytes / 1024).toFixed(1)} KB, Ses Seviyesi: ${audioLevel != null ? audioLevel.toFixed(3) : 'yok'}`);
        }
      } catch (e) {}
    }, 2500);
  };

  const switchAudioOutput = async (output) => {
    try {
      await AudioSession.selectAudioOutput(output);
      setSelectedOutput(output);
      addLog(`Ses çıkışı değiştirildi: ${output}`);
    } catch (e) {
      addLog(`Ses çıkışı hatası: ${e.message}`);
    }
  };

  const connectToLive = async (overrideHost, overrideRoom) => {
    const targetRoom = (typeof overrideRoom === 'string' ? overrideRoom : roomCode).trim();
    const targetHost = (typeof overrideHost === 'string' ? overrideHost : apiHost).trim();
    if (!targetRoom) {
      Alert.alert('Uyarı', 'Lütfen tur oturum kodunu giriniz veya aktif bir tur seçiniz.');
      return;
    }
    if (targetRoom !== roomCode) setRoomCode(targetRoom);
    if (targetHost && targetHost !== apiHost) setApiHost(targetHost);
    setIsLoading(true);
    setConnStateLabel('Bağlanıyor...');
    addLog(`${role === 'guide' ? 'Rehber yayını başlatılıyor' : 'Yayına bağlanılıyor'}...`);

    try {
      await requestAndroidAudioPermissions();
      await AudioSession.configureAudio({
        android: {
          preferredOutputList: ['bluetooth', 'headset', 'speaker', 'earpiece'],
          audioTypeOptions: role === 'guide' ? AndroidAudioTypePresets.communication : AndroidAudioTypePresets.media,
        },
        ios: {
          defaultOutput: 'speaker',
        },
      });
      if (Platform.OS === 'ios') {
        await AudioSession.setAppleAudioConfiguration(
          role === 'guide'
            ? {
                audioCategory: 'playAndRecord',
                audioCategoryOptions: ['allowBluetooth', 'allowBluetoothA2DP', 'defaultToSpeaker'],
                audioMode: 'videoChat',
              }
            : {
                audioCategory: 'playback',
                audioCategoryOptions: ['mixWithOthers'],
                audioMode: 'spokenAudio',
              }
        ).catch(() => {});
      }
      await AudioSession.startAudioSession();
      const outputs = await AudioSession.getAudioOutputs().catch(() => []);
      setAudioOutputs(outputs || []);
      if (Platform.OS === 'android') {
        const preferred = (outputs || []).find((o) => o === 'bluetooth' || o === 'headset')
          || (outputs || []).find((o) => o === 'speaker')
          || (outputs && outputs[0]);
        if (preferred) {
          await AudioSession.selectAudioOutput(preferred).catch(() => {});
          setSelectedOutput(preferred);
          addLog(`Ses çıkışı: ${preferred} (Mevcut: ${(outputs || []).join(', ')})`);
        }
      } else if (outputs && outputs.length > 0) {
        setSelectedOutput(outputs[0]);
      }

      const tStart = Date.now();
      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
        publishDefaults: {
          red: false,
          dtx: false,
        },
        reconnectPolicy: {
          nextRetryDelayInMs: (ctx) => (ctx.retryCount < 10 ? Math.min(1000 * (ctx.retryCount + 1), 5000) : null),
        },
        audioCaptureDefaults: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      roomRef.current = room;

      room.on(RoomEvent.Connected, () => {
        setIsConnected(true);
        setIsLoading(false);
        setConnStateLabel('Bağlı (Canlı)');
        addLog('Odaya başarıyla bağlanıldı.');
        updateParticipants(room);
      });
      room.on(RoomEvent.Reconnecting, () => {
        setConnStateLabel('Yeniden Bağlanıyor...');
        addLog('⚠️ Ağ kesintisi algılandı, otomatik yeniden bağlanılıyor...');
      });
      room.on(RoomEvent.Reconnected, () => {
        setConnStateLabel('Bağlı (Canlı)');
        addLog('✅ Bağlantı otomatik olarak yeniden kuruldu!');
        updateParticipants(room);
      });
      room.on(RoomEvent.ParticipantConnected, (p) => {
        addLog(`Yeni dinleyici katıldı: ${p.identity}`);
        updateParticipants(room);
      });
      room.on(RoomEvent.ParticipantDisconnected, (p) => {
        addLog(`Dinleyici ayrıldı: ${p.identity}`);
        updateParticipants(room);
      });
      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        setGuideSpeaking(speakers.length > 0);
      });

      room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
        const mst = track.mediaStreamTrack;
        addLog(`🔊 Ses akışı alındı: ${participant.identity} (${track.kind}, state=${mst?.readyState || '?'})`);
        if (mst) {
          mst.enabled = true;
        }
        if (typeof track.setVolume === 'function') {
          track.setVolume(1.0);
        }
      });
      room.on(RoomEvent.Disconnected, () => {
        if (statsTimerRef.current) clearInterval(statsTimerRef.current);
        setIsConnected(false);
        setIsLoading(false);
        setConnStateLabel('Bağlantı Kesildi');
        addLog('Yayın bağlantısı kesildi.');
      });

      const hostIp = targetHost;
      const activeServerUrl = networkMode === 'local' ? `ws://${hostIp}:7880` : serverUrl.trim();
      let activeToken = token.trim();

      if (networkMode === 'local' || !activeToken) {
        addLog(`Güvenli v10 yetki alınıyor (${hostIp})...`);
        let parsedGuideCert = null;
        let challengeTs = 0;
        let challengeNonce = '';
        let challengeSigB64 = '';
        if (role === 'guide') {
          if (guideCertJson.trim()) {
            try {
              parsedGuideCert = JSON.parse(guideCertJson.trim());
            } catch (e) {
              throw new Error('Rehber yetki belgesi (JSON) geçersiz.');
            }
          }
          challengeTs = Math.floor(Date.now() / 1000);
          challengeNonce = generateNonce(16);
          const challengeMsg = `v10_guide_auth|${targetRoom}|${participantName.trim()}|${challengeTs}|${challengeNonce}`;
          const mod = NativeModules.DeviceKeyModule;
          if (isHardwareKey && mod && typeof mod.signChallenge === 'function') {
            challengeSigB64 = await mod.signChallenge(challengeMsg);
          } else {
            const sigBytes = p256.sign(utf8ToBytes(challengeMsg), devicePrivRef.current, { format: 'der' });
            challengeSigB64 = uint8ToBase64(sigBytes);
          }
        }
        const tokenRes = await fetch(`http://${hostIp}/duspatikasiyeni/api/v10_token.php`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            room: targetRoom,
            identity: participantName.trim(),
            publish: role === 'guide',
            guide_cert: parsedGuideCert,
            challenge_ts: challengeTs,
            challenge_nonce: challengeNonce,
            challenge_sig_b64: challengeSigB64,
          }),
        });
        const tokenData = await tokenRes.json();
        if (!tokenRes.ok || !tokenData.token) {
          throw new Error(tokenData.message || 'Yerel sunucudan geçerli yetki (token) alınamadı.');
        }
        activeToken = tokenData.token;
      }

      addLog(`Oda bağlantısı başlatılıyor (${activeServerUrl})...`);
      await room.connect(activeServerUrl, activeToken);
      const connectMs = Date.now() - tStart;
      setRtcStats((prev) => ({ ...prev, connectMs }));
      addLog(`Odaya başarıyla bağlandı! (${connectMs} ms)`);

      if (role === 'guide') {
        addLog('Mikrofon başlatılıyor...');
        const pub = await room.localParticipant.setMicrophoneEnabled(true, {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: true,
        });
        if (pub && pub.track && pub.track.mediaStreamTrack) {
          pub.track.mediaStreamTrack.enabled = true;
        }
        setIsMicOn(true);
        addLog(`Rehber mikrofonu aktif (state=${pub?.track?.mediaStreamTrack?.readyState || '?'}, muted=${pub?.isMuted ? 'evet' : 'hayır'}).`);
      } else {
        await room.localParticipant.setMicrophoneEnabled(false);
        setIsMicOn(false);
        addLog('Canlı rehber sesi dinleniyor (Mikrofon kapalı).');
      }

      startRtcStatsPolling(room);
      setIsConnected(true);
      setIsLoading(false);
      setConnStateLabel('Bağlı (Canlı)');
    } catch (err) {
      setIsLoading(false);
      setConnStateLabel('Bağlantı Hatası');
      addLog(`Bağlantı Hatası: ${err.message}`);
      Alert.alert('Bağlantı Hatası', err.message);
    }
  };

  const disconnectLive = async () => {
    if (statsTimerRef.current) clearInterval(statsTimerRef.current);
    if (roomRef.current) {
      await roomRef.current.disconnect();
      roomRef.current = null;
    }
    await AudioSession.stopAudioSession().catch(() => {});
    setIsConnected(false);
    setConnStateLabel('Hazır');
    addLog('Yayın sonlandırıldı.');
  };

  const toggleMic = async () => {
    if (roomRef.current && role === 'guide') {
      const nextState = !isMicOn;
      await roomRef.current.localParticipant.setMicrophoneEnabled(nextState);
      setIsMicOn(nextState);
      addLog(`Mikrofon ${nextState ? 'Açıldı' : 'Susturuldu'}.`);
    }
  };

  const renderBrandLogo = (large = false) => {
    if (!logoFailed) {
      return (
        <Image
          source={{ uri: logoUrl }}
          style={large ? styles.splashLogoImg : styles.headerLogoImg}
          resizeMode="contain"
          onError={() => setLogoFailed(true)}
        />
      );
    }
    return (
      <Text style={[styles.logoFallbackText, { color: T.primary, fontSize: large ? 28 : 20 }]}>
        düş patikası
      </Text>
    );
  };

  // --- SPLASH EKRANI ---
  if (showSplash) {
    return (
      <Animated.View style={[styles.splashContainer, { backgroundColor: T.bg, opacity: splashOpacity }]}>
        <StatusBar barStyle={T.statusBar} backgroundColor={T.bg} />
        <View style={[styles.splashLogoCard, { backgroundColor: '#FFFFFF', borderColor: T.border }]}>
          {renderBrandLogo(true)}
        </View>
        <Text style={[styles.splashSubtitle, { color: T.primary }]}>Gezgin Kulübü</Text>
        <Text style={[styles.splashDesc, { color: T.textMuted }]}>Aynı Tutkuya Sahip Gezginler</Text>
        <ActivityIndicator color={T.primary} style={{ marginTop: 26 }} />
      </Animated.View>
    );
  }

  // --- SEKME 1: TURLAR (LIGHT KONSEPT + DARK DESTEKLİ) ---
  const heroTour = tours.find((t) => !!t.image) || tours[0];

  const renderToursTab = () => (
    <View style={{ flex: 1 }}>
      {toursLoading && tours.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={T.primary} />
          <Text style={[styles.mutedText, { color: T.textMuted }]}>Turlar yükleniyor...</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 28 }}>
          {/* Hero Banner (1. resimdeki "Butik Turlarla Dünyayı Keşfet") */}
          {heroTour && heroTour.image ? (
            <TouchableOpacity
              activeOpacity={0.92}
              onPress={() => { setSelectedTour(heroTour); setDetailTab('info'); setShowReserveForm(false); }}
            >
              <ImageBackground source={{ uri: heroTour.image }} style={styles.heroBanner} imageStyle={{ borderRadius: 18 }}>
                <View style={styles.heroOverlay}>
                  <Text style={styles.heroTitle}>Butik Turlarla{'\n'}Dünyayı Keşfet</Text>
                  <Text style={styles.heroSub}>Kültür, doğa ve yerel yaşamla zenginleşen özel rotalar</Text>
                  <View style={styles.heroBtn}>
                    <Text style={styles.heroBtnText}>Turları Keşfet →</Text>
                  </View>
                </View>
              </ImageBackground>
            </TouchableOpacity>
          ) : null}

          {/* Arama Çubuğu */}
          <View style={styles.searchBarRow}>
            <TextInput
              style={[styles.searchInput, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Tur, ülke veya şehir ara..."
              placeholderTextColor={T.textMuted}
              returnKeyType="search"
              onSubmitEditing={() => fetchTours(searchQuery, tourFilter)}
            />
            <TouchableOpacity style={[styles.searchBtn, { backgroundColor: T.primary }]} onPress={() => fetchTours(searchQuery, tourFilter)}>
              <Text style={styles.searchBtnText}>Ara</Text>
            </TouchableOpacity>
          </View>

          {/* 4'lü Kategori Kutucukları */}
          <View style={styles.catGrid}>
            {[
              { key: '', icon: '🧭', label: 'Tüm Turlar' },
              { key: 'konaklamali', icon: '🏨', label: 'Konaklamalı' },
              { key: 'gunubirlik', icon: '☀️', label: 'Günübirlik' },
            ].map((c) => {
              const active = tourFilter === c.key;
              return (
                <TouchableOpacity
                  key={c.key}
                  style={[
                    styles.catBox,
                    { backgroundColor: active ? T.primarySoft : T.cardBg, borderColor: active ? T.primary : T.border },
                  ]}
                  onPress={() => {
                    setTourFilter(c.key);
                    fetchTours(searchQuery, c.key);
                  }}
                >
                  <Text style={{ fontSize: 18 }}>{c.icon}</Text>
                  <Text style={[styles.catLabel, { color: active ? T.primary : T.text }]}>{c.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {toursError ? (
            <View style={[styles.errorCard, { backgroundColor: T.primarySoft, borderColor: T.primary }]}>
              <Text style={{ color: T.primary, fontSize: 13, marginBottom: 8 }}>{toursError}</Text>
              <TouchableOpacity style={[styles.retryBtn, { backgroundColor: T.primary }]} onPress={() => fetchTours()}>
                <Text style={styles.retryBtnText}>Tekrar Dene</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={[styles.sectionHeading, { color: T.text }]}>Öne Çıkan Turlar</Text>
              {tours.map((t) => (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.tourRowCard, { backgroundColor: T.cardBg, borderColor: T.border }]}
                  activeOpacity={0.88}
                  onPress={() => {
                    setSelectedTour(t);
                    setDetailTab('info');
                    setShowReserveForm(false);
                  }}
                >
                  {t.image ? (
                    <Image source={{ uri: t.image }} style={styles.tourThumb} />
                  ) : (
                    <View style={[styles.tourThumb, { backgroundColor: T.cardAlt, justifyContent: 'center', alignItems: 'center' }]}>
                      <Text style={{ fontSize: 24 }}>🌍</Text>
                    </View>
                  )}
                  <View style={styles.tourRowInfo}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View style={[styles.durationTag, { backgroundColor: T.cardAlt }]}>
                        <Text style={[styles.durationTagText, { color: T.text }]}>{t.duration}</Text>
                      </View>
                      <Text style={{ color: T.textMuted, fontSize: 14 }}>♡</Text>
                    </View>
                    <Text style={[styles.tourRowTitle, { color: T.text }]} numberOfLines={2}>{t.title}</Text>
                    <Text style={[styles.tourRowMeta, { color: T.textMuted }]} numberOfLines={1}>
                      📍 {t.departure || 'İstanbul Çıkışlı'} • {t.transport || 'Tur'}
                    </Text>
                    <Text style={[styles.tourRowPrice, { color: T.price }]}>
                      {t.price > 0 ? `${t.price.toLocaleString('tr-TR')} ${t.currency}` : 'Fiyat Sorunuz'}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </>
          )}
        </ScrollView>
      )}
    </View>
  );

  const handleOneTapListen = async () => {
    const srv = await discoverLocalServer(discoveredServer?.host);
    if (!srv) {
      Alert.alert(
        'Sunucu Bulunamadı',
        'Yerel tur sunucusuna ulaşılamadı. Tur Wi-Fi ağına bağlı olduğunuzdan emin olun veya QR / Geliştirici menüsünü kullanın.'
      );
      return;
    }
    const rooms = srv.rooms || [];
    if (rooms.length === 0) {
      Alert.alert(
        'Aktif Yayın Bekleniyor',
        'Yerel tur sunucusu bulundu ancak rehber henüz canlı yayını başlatmadı. Rehber yayını başlattığında tekrar deneyin veya QR okutun.'
      );
      return;
    }
    if (rooms.length > 1 && !rooms.some((r) => r.room === roomCode)) {
      Alert.alert(
        'Birden Fazla Aktif Tur',
        'Şu anda birden fazla tur yayını açık. Lütfen listeden kendi turunuzu seçin veya rehberinizin QR kodunu okutun.'
      );
      return;
    }
    const chosenRoom = rooms.length === 1 ? rooms[0].room : roomCode;
    await connectToLive(srv.host, chosenRoom);
  };

  // --- SEKME 2: REHBERİM (OFFLINE CANLI SES) ---
  const renderGuideTab = () => {
    const activeRooms = discoveredServer?.rooms || [];
    const qrJoinLink = `duspatikasi-v10://join?host=${encodeURIComponent(apiHost.trim())}&room=${encodeURIComponent(roomCode.trim())}&sid=${encodeURIComponent(discoveredServer?.serverId || 'duspatikasi-node-local-01')}`;

    return (
      <ScrollView contentContainerStyle={{ padding: 14 }}>
        <View style={[styles.offlineCard, { backgroundColor: T.offlineBg, borderColor: T.offlineBorder }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ fontSize: 22 }}>📡</Text>
            <View style={{ flex: 1 }}>
              <Text style={[styles.offlineCardTitle, { color: T.offlineTitle }]}>Yerel Ağ (İnternetsiz Mod)</Text>
              <Text style={[styles.offlineCardDesc, { color: T.offlineText }]}>
                İnternet gerektirmeden, tur sırasında rehberinizin canlı anlatımına tek tuşla bağlanın.
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: T.cardBg, borderColor: T.border }]}>
          {!isConnected && role === 'listener' && !showDevPanel ? (
            <>
              <View style={{ alignItems: 'center', marginBottom: 14 }}>
                {discoveryStatus === 'scanning' ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <ActivityIndicator size="small" color={T.primary} />
                    <Text style={{ color: T.textMuted, fontSize: 13, fontWeight: '600' }}>Yerel tur sunucusu aranıyor...</Text>
                  </View>
                ) : discoveryStatus === 'found' && discoveredServer ? (
                  <View style={{ alignItems: 'center' }}>
                    <Text style={{ color: T.price, fontSize: 13, fontWeight: '800' }}>
                      ✅ {discoveredServer.serverName} Hazır
                    </Text>
                    <Text style={{ color: T.textMuted, fontSize: 12, marginTop: 3 }}>
                      {activeRooms.length === 0
                        ? 'Rehberin yayını başlatması bekleniyor...'
                        : activeRooms.length === 1
                        ? '1 aktif tur yayını bulundu — dinlemeye hazır'
                        : `${activeRooms.length} aktif tur bulundu — lütfen turunuzu seçin`}
                    </Text>
                  </View>
                ) : (
                  <View style={{ alignItems: 'center' }}>
                    <Text style={{ color: '#DC2626', fontSize: 13, fontWeight: '700', textAlign: 'center' }}>
                      ⚠️ {discoveryError || 'Yerel tur sunucusuna ulaşılamadı.'}
                    </Text>
                  </View>
                )}
              </View>

              {activeRooms.length > 1 && (
                <View style={{ marginBottom: 14 }}>
                  <Text style={[styles.inputLabel, { color: T.textMuted, marginBottom: 6 }]}>Aktif Turlar (Kendi Turunuzu Seçin):</Text>
                  <View style={{ gap: 8 }}>
                    {activeRooms.map((r) => {
                      const selected = roomCode === r.room;
                      return (
                        <TouchableOpacity
                          key={r.room}
                          style={{
                            padding: 12,
                            borderRadius: 10,
                            borderWidth: 1.5,
                            borderColor: selected ? T.primary : T.border,
                            backgroundColor: selected ? T.primarySoft : T.cardAlt,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                          onPress={() => setRoomCode(r.room)}
                        >
                          <Text style={{ color: T.text, fontWeight: '700', fontSize: 14 }}>🎙️ {r.room}</Text>
                          <Text style={{ color: T.textMuted, fontSize: 12 }}>{r.num_participants} katılımcı</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              <TouchableOpacity
                style={[styles.coralActionBtn, { backgroundColor: T.primary, paddingVertical: 18 }]}
                onPress={handleOneTapListen}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text style={[styles.coralActionBtnText, { fontSize: 17 }]}>🎧 Rehberimi Dinle</Text>
                )}
              </TouchableOpacity>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <TouchableOpacity
                  style={[styles.modeBtn, { backgroundColor: T.cardAlt, borderWidth: 1, borderColor: T.border }]}
                  onPress={() => discoverLocalServer()}
                >
                  <Text style={[styles.modeBtnText, { color: T.text }]}>🔄 Tekrar Ara</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modeBtn, { backgroundColor: T.cardAlt, borderWidth: 1, borderColor: T.border }]}
                  onPress={() => setShowQrModal(true)}
                >
                  <Text style={[styles.modeBtnText, { color: T.text }]}>📷 QR / Oturum</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : !isConnected ? (
            <>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
                <TouchableOpacity
                  style={[styles.roleToggleBtn, { backgroundColor: role === 'listener' ? T.primary : T.cardAlt }]}
                  onPress={() => {
                    setRole('listener');
                    setParticipantName(user?.name || 'Misafir_' + Math.floor(100 + Math.random() * 900));
                  }}
                >
                  <Text style={[styles.roleToggleText, { color: role === 'listener' ? '#FFF' : T.text }]}>🎧 Misafir (Dinle)</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.roleToggleBtn, { backgroundColor: role === 'guide' ? T.primary : T.cardAlt }]}
                  onPress={() => {
                    setRole('guide');
                    setParticipantName(user?.name || 'Rehber');
                  }}
                >
                  <Text style={[styles.roleToggleText, { color: role === 'guide' ? '#FFF' : T.text }]}>🎙️ Rehber (Yayın)</Text>
                </TouchableOpacity>
              </View>

              {role === 'guide' && (
                <View style={{ marginBottom: 12, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: T.border, backgroundColor: T.cardAlt }}>
                  <Text style={[styles.inputLabel, { color: T.text, fontWeight: '700', marginBottom: 6 }]}>
                    🔐 Rehber Girişi & Otomatik Cihaz Eşleştirme
                  </Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border, marginBottom: 6 }]}
                    value={guideUsername}
                    onChangeText={setGuideUsername}
                    placeholder="Kullanıcı adı veya e-posta"
                    placeholderTextColor={T.textMuted}
                    autoCapitalize="none"
                  />
                  <TextInput
                    style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border, marginBottom: 8 }]}
                    value={guidePassword}
                    onChangeText={setGuidePassword}
                    placeholder="Şifre"
                    placeholderTextColor={T.textMuted}
                    secureTextEntry
                  />
                  <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
                    <TouchableOpacity
                      style={{ flex: 1, backgroundColor: '#16A34A', paddingVertical: 9, borderRadius: 8, alignItems: 'center' }}
                      onPress={handleGuideLoginAndSync}
                      disabled={guideAuthStatus === 'loading'}
                    >
                      <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>
                        {guideAuthStatus === 'loading' ? 'Kontrol Ediliyor...' : 'Giriş Yap & Yetkiyi Al'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={{ backgroundColor: '#0284C7', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8, alignItems: 'center' }}
                      onPress={handleSyncCertsWithKey}
                      disabled={guideAuthStatus === 'loading'}
                    >
                      <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>🔄 Yetki Çek</Text>
                    </TouchableOpacity>
                  </View>
                  {guideAuthMsg ? (
                    <Text style={{ fontSize: 11, color: guideAuthStatus === 'approved' ? '#16A34A' : guideAuthStatus === 'pending' ? '#D97706' : '#EF4444', marginBottom: 6 }}>
                      {guideAuthMsg}
                    </Text>
                  ) : null}
                  {Array.isArray(guideCertsList) && guideCertsList.length > 0 && (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
                      {guideCertsList.map((item, idx) => (
                        <TouchableOpacity
                          key={idx}
                          style={{
                            paddingHorizontal: 8,
                            paddingVertical: 5,
                            borderRadius: 6,
                            backgroundColor: roomCode === item?.oda_kodu ? '#0284C7' : T.inputBg,
                            borderWidth: 1,
                            borderColor: T.border,
                            marginRight: 6,
                            marginBottom: 6,
                          }}
                          onPress={() => {
                            if (item?.oda_kodu) setRoomCode(item.oda_kodu);
                            if (item?.cert) setGuideCertJson(typeof item.cert === 'string' ? item.cert : JSON.stringify(item.cert));
                          }}
                        >
                          <Text style={{ fontSize: 11, color: roomCode === item?.oda_kodu ? '#FFF' : T.text, fontWeight: '600' }}>
                            {String(item?.oda_kodu || '')} {item?.grup_adi ? `(${item.grup_adi})` : ''}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, marginTop: 4 }}>
                    <Text style={[styles.inputLabel, { color: T.textMuted, flex: 1, marginBottom: 0 }]} numberOfLines={1}>
                      Cihaz Anahtarı ({isHardwareKey ? `Keystore: ${keySecurityLevel}` : 'RAM'}): {devicePubHex.slice(0, 14)}...
                    </Text>
                    <TouchableOpacity
                      style={{ backgroundColor: '#475569', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 }}
                      onPress={() => Share.share({ message: devicePubHex }).catch(() => {})}
                    >
                      <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>📤 Paylaş</Text>
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border, height: 38, fontSize: 10 }]}
                    value={devicePubHex}
                    editable={false}
                    selectTextOnFocus
                  />
                  <Text style={[styles.inputLabel, { color: T.textMuted }]}>Rehber Yetki Belgesi (Otomatik İner / Manuel JSON):</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border, height: 48, fontSize: 10 }]}
                    value={guideCertJson}
                    onChangeText={setGuideCertJson}
                    placeholder='{"guide_id":...,"allowed_rooms":[...],"root_sig_b64":...}'
                    placeholderTextColor={T.textMuted}
                    multiline
                    autoCapitalize="none"
                  />
                </View>
              )}

              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                <TouchableOpacity
                  style={[styles.modeBtn, { backgroundColor: networkMode === 'local' ? '#0284C7' : T.cardAlt }]}
                  onPress={() => setNetworkMode('local')}
                >
                  <Text style={[styles.modeBtnText, { color: networkMode === 'local' ? '#FFF' : T.text }]}>📡 Yerel Ağ</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modeBtn, { backgroundColor: networkMode === 'cloud' ? '#0284C7' : T.cardAlt }]}
                  onPress={() => setNetworkMode('cloud')}
                >
                  <Text style={[styles.modeBtnText, { color: networkMode === 'cloud' ? '#FFF' : T.text }]}>☁️ Bulut</Text>
                </TouchableOpacity>
              </View>

              {networkMode === 'local' ? (
                <>
                  <Text style={[styles.inputLabel, { color: T.textMuted }]}>Yerel Sunucu / Router IP:</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]}
                    value={apiHost}
                    onChangeText={setApiHost}
                    placeholder="192.168.0.25"
                    placeholderTextColor={T.textMuted}
                    autoCapitalize="none"
                  />
                </>
              ) : (
                <>
                  <Text style={[styles.inputLabel, { color: T.textMuted }]}>LiveKit Sunucu URL:</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]}
                    value={serverUrl}
                    onChangeText={setServerUrl}
                    placeholder="wss://..."
                    placeholderTextColor={T.textMuted}
                    autoCapitalize="none"
                  />
                  <Text style={[styles.inputLabel, { color: T.textMuted }]}>LiveKit Token (Opsiyonel):</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border, height: 55, fontSize: 11 }]}
                    value={token}
                    onChangeText={setToken}
                    placeholder="JWT Token"
                    placeholderTextColor={T.textMuted}
                    multiline
                  />
                </>
              )}

              <Text style={[styles.inputLabel, { color: T.textMuted }]}>Oturum / Tur Kodu:</Text>
              <TextInput
                style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]}
                value={roomCode}
                onChangeText={setRoomCode}
                placeholder="tur1"
                placeholderTextColor={T.textMuted}
                autoCapitalize="none"
              />

              <Text style={[styles.inputLabel, { color: T.textMuted }]}>Katılımcı / İsim:</Text>
              <TextInput
                style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]}
                value={participantName}
                onChangeText={setParticipantName}
                placeholder="İsminiz"
                placeholderTextColor={T.textMuted}
              />

              <TouchableOpacity style={[styles.coralActionBtn, { backgroundColor: T.primary }]} onPress={() => connectToLive()} disabled={isLoading}>
                {isLoading ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text style={styles.coralActionBtnText}>
                    {role === 'guide' ? '🎙️ CANLI YAYINI BAŞLAT' : '📡 CANLI YAYINA KATIL'}
                  </Text>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <>
              <View style={[styles.liveStatusBox, { backgroundColor: T.cardAlt }]}>
                <View style={styles.liveIndicator}>
                  <View style={styles.pulseDot} />
                  <Text style={[styles.liveText, { color: T.price }]}>{connStateLabel.toUpperCase()}</Text>
                </View>
                {(role === 'guide' || showDevPanel) && (
                  <Text style={[styles.activeTourCode, { color: T.text }]}>Oturum: {roomCode}</Text>
                )}
                <Text style={[styles.listenerStat, { color: T.textMuted }]}>
                  👥 Bağlı Kişi: <Text style={{ color: T.text, fontWeight: '800' }}>{listenerCount + 1}</Text>
                </Text>
                {role === 'listener' && (
                  <View style={[styles.soundStatus, { backgroundColor: guideSpeaking ? T.priceSoft : T.cardBg }]}>
                    <Text style={{ color: T.text, fontSize: 13, fontWeight: '600' }}>
                      {guideSpeaking ? '🔊 Rehber Konuşuyor...' : '🔈 Rehber Dinlemede'}
                    </Text>
                  </View>
                )}
                {(role === 'guide' || showDevPanel) && (
                  <View style={[styles.statsDivider, { borderTopColor: T.border }]}>
                    <Text style={{ color: '#0284C7', fontSize: 11, fontWeight: '700', textAlign: 'center' }}>
                      📊 Kurulum: {rtcStats.connectMs} ms | Ping: {rtcStats.rttMs !== null ? `${rtcStats.rttMs} ms` : '...'} | Veri: {rtcStats.audioBytes ? `${Math.round(rtcStats.audioBytes / 1024)} KB` : '0 KB'} | Kayıp: {rtcStats.packetsLost}
                    </Text>
                  </View>
                )}
              </View>

              {role === 'guide' && (
                <View style={{ marginBottom: 14, alignItems: 'center' }}>
                  <Text style={{ color: T.textMuted, fontSize: 12, fontWeight: '700', marginBottom: 8 }}>
                    📷 Misafir QR Bağlantı Kodu (Güvenli Oturum)
                  </Text>
                  <QrMatrixView value={qrJoinLink} size={185} />
                  <Text style={{ color: T.textMuted, fontSize: 10, marginTop: 6 }} numberOfLines={1}>
                    {qrJoinLink}
                  </Text>
                </View>
              )}



              {role === 'guide' && (
                <TouchableOpacity style={[styles.micToggleBtn, !isMicOn && styles.micOffBtn]} onPress={toggleMic}>
                  <Text style={styles.micToggleText}>{isMicOn ? '🎙️ MİKROFONU SUSTUR' : '🔇 MİKROFONU AÇ'}</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity style={styles.stopBtn} onPress={disconnectLive}>
                <Text style={styles.stopBtnText}>{role === 'guide' ? 'YAYINI SONLANDIR' : 'YAYINDAN AYRIL'}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        <TouchableOpacity
          style={{ alignItems: 'center', paddingVertical: 10, marginBottom: 6 }}
          onPress={() => setShowDevPanel(!showDevPanel)}
        >
          <Text style={{ color: T.textMuted, fontSize: 12, fontWeight: '700' }}>
            {showDevPanel ? '▲ Geliştirici / Rehber Ayarlarını Gizle' : '⚙️ Geliştirici / Rehber & Manuel Bağlantı'}
          </Text>
        </TouchableOpacity>

        {(showDevPanel || role === 'guide') && (
          <View style={[styles.logBox, { backgroundColor: T.logBg, borderColor: T.border }]}>
            <Text style={[styles.logHeader, { color: T.textMuted }]}>📄 TEŞHİS & BAĞLANTI KAYITLARI</Text>
            {logs.length === 0 ? (
              <Text style={{ color: T.textMuted, fontSize: 12 }}>Henüz bağlantı hareketi yok.</Text>
            ) : (
              logs.map((L, idx) => (
                <Text key={idx} style={[styles.logLine, { color: T.logText }]}>{L}</Text>
              ))
            )}
          </View>
        )}

        <Modal visible={showQrModal} transparent animationType="fade" onRequestClose={() => setShowQrModal(false)}>
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalSheet, { backgroundColor: T.cardBg, minHeight: 230 }]}>
              <Text style={[styles.modalTitle, { color: T.text, marginBottom: 8 }]}>📷 QR / Oturum Bağlantısı</Text>
              <Text style={{ color: T.textMuted, fontSize: 12, marginBottom: 10 }}>
                Telefon kamerasından okuttuğunuz Düş Patikası QR bağlantısını veya oturum kodunu buraya girin:
              </Text>
              <TextInput
                style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]}
                value={qrInput}
                onChangeText={setQrInput}
                placeholder="duspatikasi://join?host=...&room=tur1"
                placeholderTextColor={T.textMuted}
                autoCapitalize="none"
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                <TouchableOpacity style={[styles.smallBtn, { backgroundColor: T.cardAlt }]} onPress={() => setShowQrModal(false)}>
                  <Text style={[styles.smallBtnText, { color: T.text }]}>İptal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.smallBtn, { backgroundColor: T.primary }]}
                  onPress={async () => {
                    const parsed = parseQrJoinUrl(qrInput);
                    if (!parsed) {
                      Alert.alert('Geçersiz QR / Kod', 'Lütfen geçerli bir duspatikasi:// bağlantısı veya tur kodu girin.');
                      return;
                    }
                    setShowQrModal(false);
                    setQrInput('');
                    const srv = parsed.host ? await discoverLocalServer(parsed.host) : discoveredServer || (await discoverLocalServer());
                    if (srv) {
                      await connectToLive(srv.host, parsed.room);
                    } else {
                      Alert.alert('Sunucu Doğrulanamadı', 'QR kodundaki yerel sunucuya ulaşılamadı.');
                    }
                  }}
                >
                  <Text style={styles.smallBtnText}>Doğrula ve Dinle</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </ScrollView>
    );
  };

  // --- SEKME 3: TURLARIM ---
  const renderMyToursTab = () => {
    if (!user) {
      return (
        <View style={styles.centerBox}>
          <Text style={{ fontSize: 38, marginBottom: 10 }}>🎒</Text>
          <Text style={[styles.emptyTitle, { color: T.text }]}>Rezervasyonlarınız Tek Hesapta</Text>
          <Text style={[styles.emptyDesc, { color: T.textMuted }]}>
            Webden veya mobilden yaptığınız tüm turları ve tur programlarını görmek için Kulüp sekmesinden giriş yapın.
          </Text>
          <TouchableOpacity style={[styles.coralActionBtn, { backgroundColor: T.primary, paddingHorizontal: 24 }]} onPress={() => setActiveTab('club')}>
            <Text style={styles.coralActionBtnText}>Üye Girişi Yap</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <ScrollView contentContainerStyle={{ padding: 14 }}>
        <Text style={[styles.sectionHeading, { color: T.text }]}>Rezervasyonlarım ({reservations.length})</Text>
        {reservations.length === 0 ? (
          <View style={[styles.card, { backgroundColor: T.cardBg, borderColor: T.border }]}>
            <Text style={{ color: T.textMuted }}>Henüz kayıtlı turunuz görünmüyor.</Text>
          </View>
        ) : (
          reservations.map((r) => (
            <View key={r.id} style={[styles.card, { backgroundColor: T.cardBg, borderColor: T.border }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                <View style={[styles.durationTag, { backgroundColor: T.cardAlt }]}>
                  <Text style={[styles.durationTagText, { color: T.text }]}>{r.code}</Text>
                </View>
                <View style={[styles.durationTag, { backgroundColor: T.priceSoft }]}>
                  <Text style={[styles.durationTagText, { color: T.price }]}>{r.status_label}</Text>
                </View>
              </View>
              <Text style={[styles.tourRowTitle, { color: T.text }]}>{r.tour_title}</Text>
              <Text style={[styles.tourRowMeta, { color: T.textMuted }]}>📅 {r.tour_date} • 👥 {r.guests} Kişi</Text>
              <Text style={[styles.tourRowPrice, { color: T.price, marginTop: 6 }]}>
                {r.amount > 0 ? `${r.amount.toLocaleString('tr-TR')} ${r.currency}` : 'Ücretsiz Etkinlik'}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <TouchableOpacity
                  style={[styles.smallBtn, { backgroundColor: T.primary }]}
                  onPress={() => { setRole('listener'); setRoomCode('tur1'); setActiveTab('guide'); }}
                >
                  <Text style={styles.smallBtnText}>🎧 Rehberimi Dinle</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.smallBtn, { backgroundColor: T.cardAlt }]}
                  onPress={() => setOfflineProgramModal(r)}
                >
                  <Text style={[styles.smallBtnText, { color: T.text }]}>📄 Tur Programı</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    );
  };

  // --- SEKME 4: KULÜP (1. RESİMDEKİ DÜŞ PUAN & SEVİYE TASARIMI) ---
  const renderClubTab = () => {
    if (!user) {
      return (
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          <View style={[styles.card, { backgroundColor: T.cardBg, borderColor: T.border }]}>
            <Text style={[styles.cardHeader, { color: T.text }]}>Düş Patikası Gezgin Kulübü</Text>
            <Text style={[styles.mutedText, { color: T.textMuted }]}>
              Web ve mobil uygulamada tek üyelik. Geçmiş turlarınız, rezervasyonlarınız ve %1 Düş Puan bakiyeniz otomatik eşleşir.
            </Text>

            <Text style={[styles.inputLabel, { color: T.textMuted }]}>Telefon veya E-posta:</Text>
            <TextInput
              style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]}
              value={authIdentifier}
              onChangeText={setAuthIdentifier}
              placeholder="05XX XXX XX XX veya ornek@mail.com"
              placeholderTextColor={T.textMuted}
              autoCapitalize="none"
              editable={!otpSent}
            />

            {!otpSent ? (
              <>
                <Text style={[styles.inputLabel, { color: T.textMuted }]}>Ad Soyad (Yeni Üye İseniz):</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]}
                  value={authName}
                  onChangeText={setAuthName}
                  placeholder="Adınız Soyadınız"
                  placeholderTextColor={T.textMuted}
                />
                <TouchableOpacity style={[styles.coralActionBtn, { backgroundColor: T.primary }]} onPress={handleRequestOtp} disabled={authLoading}>
                  {authLoading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.coralActionBtnText}>Doğrulama Kodu Gönder</Text>}
                </TouchableOpacity>
              </>
            ) : (
              <>
                {!!demoOtpHint && (
                  <View style={[styles.otpHintBox, { backgroundColor: T.priceSoft }]}>
                    <Text style={{ color: T.price, fontWeight: '700', fontSize: 13, textAlign: 'center' }}>
                      Geliştirme Ortamı Kodu: {demoOtpHint}
                    </Text>
                  </View>
                )}
                <Text style={[styles.inputLabel, { color: T.textMuted }]}>6 Haneli Doğrulama Kodu:</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]}
                  value={otpCode}
                  onChangeText={setOtpCode}
                  placeholder="6 haneli kod"
                  placeholderTextColor={T.textMuted}
                  keyboardType="number-pad"
                />
                <TouchableOpacity style={[styles.coralActionBtn, { backgroundColor: T.price }]} onPress={handleVerifyOtp} disabled={authLoading}>
                  {authLoading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.coralActionBtnText}>Giriş Yap & Doğrula</Text>}
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setOtpSent(false)} style={{ marginTop: 12, alignItems: 'center' }}>
                  <Text style={{ color: T.textMuted, fontSize: 13 }}>Farklı numara / e-posta kullan</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </ScrollView>
      );
    }

    const lvl = user.level || LEVEL_THRESHOLDS[0];
    const nextTarget = lvl.next;
    const progressPct = nextTarget ? Math.min(100, Math.round((user.completed_tours / nextTarget) * 100)) : 100;

    return (
      <ScrollView contentContainerStyle={{ padding: 14 }}>
        <View style={[styles.card, { backgroundColor: T.cardBg, borderColor: T.border }]}>
          <Text style={{ color: T.text, fontSize: 20, fontWeight: '800' }}>Merhaba, {user.name} 👋</Text>
          <Text style={{ color: T.textMuted, fontSize: 12, marginTop: 3 }}>
            Düş Patikası Gezgin Kulübü üyesi olduğun için teşekkürler.
          </Text>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <View style={[styles.statTile, { backgroundColor: T.primarySoft }]}>
              <Text style={{ color: T.textMuted, fontSize: 11 }}>★ Düş Puanın (%1)</Text>
              <Text style={{ color: T.primary, fontSize: 20, fontWeight: '800', marginTop: 4 }}>
                {user.dus_puan.toLocaleString('tr-TR')}
              </Text>
            </View>
            <View style={[styles.statTile, { backgroundColor: T.priceSoft }]}>
              <Text style={{ color: T.textMuted, fontSize: 11 }}>🏷️ Gezgin Seviyesi</Text>
              <Text style={{ color: T.price, fontSize: 16, fontWeight: '800', marginTop: 4 }}>
                {lvl.name}
              </Text>
            </View>
          </View>

          <Text style={{ color: T.text, fontSize: 13, fontWeight: '700', marginTop: 14 }}>
            Gezgin Yolculuğun ({user.completed_tours} Tur)
          </Text>
          <Text style={{ color: T.textMuted, fontSize: 12, marginTop: 2 }}>✨ {lvl.perk}</Text>
          {nextTarget && (
            <View style={{ marginTop: 8 }}>
              <View style={[styles.progressTrack, { backgroundColor: T.cardAlt }]}>
                <View style={[styles.progressFill, { width: `${progressPct}%`, backgroundColor: T.price }]} />
              </View>
              <Text style={{ color: T.textMuted, fontSize: 11, marginTop: 4 }}>
                Sonraki Seviye ({nextTarget} tur): {user.completed_tours} / {nextTarget}
              </Text>
            </View>
          )}
        </View>

        <View style={[styles.card, { backgroundColor: T.cardBg, borderColor: T.border }]}>
          <Text style={[styles.cardHeader, { color: T.text }]}>Gezgin Seviyeleri Yol Haritası</Text>
          {LEVEL_THRESHOLDS.map((item) => {
            const isCurrent = item.name === lvl.name;
            return (
              <View key={item.name} style={[styles.levelRow, { borderBottomColor: T.border }, isCurrent && { backgroundColor: T.primarySoft, paddingHorizontal: 8, borderRadius: 8 }]}>
                <Text style={{ color: isCurrent ? T.primary : T.text, fontSize: 13, fontWeight: '700' }}>
                  {isCurrent ? '▶ ' : ''}{item.name} ({item.min === 31 ? '31+' : `${item.min}–${item.max}`} tur)
                </Text>
                <Text style={{ color: T.textMuted, fontSize: 11, marginTop: 2 }}>{item.perk}</Text>
              </View>
            );
          })}

          <TouchableOpacity
            style={[styles.stopBtn, { marginTop: 16 }]}
            onPress={() => {
              setUser(null);
              setAccessToken('');
              setReservations([]);
            }}
          >
            <Text style={styles.stopBtnText}>Çıkış Yap</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: T.bg }]}>
      <StatusBar barStyle={T.statusBar} backgroundColor={T.headerBg} />

      {/* Üst Marka Barı */}
      <View style={[styles.brandHeader, { backgroundColor: T.headerBg, borderBottomColor: T.border }]}>
        <View style={styles.brandLeft}>
          {renderBrandLogo(false)}
          <Text style={[styles.brandSub, { color: T.textMuted }]}>Gezgin Kulübü</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TouchableOpacity
            style={[styles.themeBtn, { backgroundColor: T.cardAlt, borderColor: T.border }]}
            onPress={() => setThemeMode(themeMode === 'light' ? 'dark' : 'light')}
          >
            <Text style={{ fontSize: 13 }}>{themeMode === 'light' ? '🌙' : '☀️'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.hostPill, { backgroundColor: T.cardAlt }]}
            onPress={() => setShowHostModal(true)}
          >
            <Text style={{ color: T.textMuted, fontSize: 11, fontWeight: '600' }}>
              {isOfflineApi ? '📡 Çevrimdışı' : `⚙️ ${apiHost}`}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ flex: 1 }}>
        {activeTab === 'tours' && renderToursTab()}
        {activeTab === 'guide' && renderGuideTab()}
        {activeTab === 'mytours' && renderMyToursTab()}
        {activeTab === 'club' && renderClubTab()}
      </View>

      {/* Alt Navigasyon Barı */}
      <View style={[styles.bottomTabs, { backgroundColor: T.tabBg, borderTopColor: T.border }]}>
        {[
          { key: 'tours', icon: '🌍', label: 'Turlar' },
          { key: 'guide', icon: '🎙️', label: 'Rehberim' },
          { key: 'mytours', icon: '🎒', label: 'Turlarım' },
          { key: 'club', icon: '🏅', label: 'Kulüp' },
        ].map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity key={tab.key} style={styles.tabItem} onPress={() => setActiveTab(tab.key)}>
              <Text style={styles.tabIcon}>{tab.icon}</Text>
              <Text style={[styles.tabLabel, { color: active ? T.primary : T.textMuted, fontWeight: active ? '800' : '600' }]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Tur Detay & Rezervasyon Modalı */}
      <Modal visible={!!selectedTour} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: T.cardBg }]}>
            {selectedTour && (
              <View style={{ flex: 1 }}>
                <ScrollView>
                  {selectedTour.image ? (
                    <Image source={{ uri: selectedTour.image }} style={styles.modalCover} />
                  ) : null}

                  <View style={styles.modalHeader}>
                    <Text style={[styles.modalTitle, { color: T.text }]}>{selectedTour.title}</Text>
                    <TouchableOpacity onPress={() => setSelectedTour(null)}>
                      <Text style={{ color: T.textMuted, fontSize: 22, fontWeight: '700' }}>✕</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={{ color: T.textMuted, fontSize: 12 }}>
                    🕒 {selectedTour.duration} • 🚌 {selectedTour.transport || 'Özel Tur'}
                  </Text>

                  {!showReserveForm ? (
                    <>
                      <View style={styles.detailTabRow}>
                        {[
                          { key: 'info', label: 'Genel Bilgi' },
                          { key: 'program', label: 'Tur Planı' },
                          { key: 'prices', label: 'Fiyatlar' },
                        ].map((dt) => {
                          const active = detailTab === dt.key;
                          return (
                            <TouchableOpacity
                              key={dt.key}
                              style={[styles.detailTabChip, { backgroundColor: active ? T.primary : T.cardAlt }]}
                              onPress={() => setDetailTab(dt.key)}
                            >
                              <Text style={{ color: active ? '#FFF' : T.textMuted, fontSize: 12, fontWeight: '700' }}>
                                {dt.label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      {detailTab === 'info' && (
                        <View>
                          <Text style={[styles.modalBody, { color: T.textMuted }]}>
                            {selectedTour.summary || selectedTour.description || 'Bu tur için özet bilgi yakında güncellenecektir.'}
                          </Text>
                          <View style={styles.highlightRow}>
                            {[
                              { icon: '📅', label: selectedTour.duration },
                              { icon: '✈️', label: selectedTour.transport || 'Ulaşım' },
                              { icon: '🗣️', label: 'Türkçe\nRehber' },
                              { icon: '🎧', label: 'Canlı Ses\nYayını' },
                            ].map((h) => (
                              <View key={h.label} style={[styles.highlightBox, { backgroundColor: T.cardAlt, borderColor: T.border }]}>
                                <Text style={{ fontSize: 18 }}>{h.icon}</Text>
                                <Text style={[styles.highlightText, { color: T.text }]}>{h.label}</Text>
                              </View>
                            ))}
                          </View>
                        </View>
                      )}
                      {detailTab === 'program' && (
                        <Text style={[styles.modalBody, { color: T.textMuted }]}>
                          {selectedTour.description || selectedTour.program || 'Detaylı günlük program bilgisi yakında eklenecektir.'}
                        </Text>
                      )}
                      {detailTab === 'prices' && (
                        <View style={[styles.priceDetailBox, { backgroundColor: T.cardAlt }]}>
                          <Text style={{ color: T.primary, fontSize: 14, fontWeight: '700', marginBottom: 6 }}>
                            Tur Fiyatı & Düş Puan Avantajı
                          </Text>
                          <Text style={{ color: T.price, fontSize: 20, fontWeight: '800' }}>
                            {selectedTour.price > 0 ? `${selectedTour.price.toLocaleString('tr-TR')} ${selectedTour.currency}` : 'Fiyat Sorunuz'}
                          </Text>
                          {selectedTour.price > 0 && (
                            <Text style={{ color: T.textMuted, fontSize: 12, marginTop: 6 }}>
                              ✨ Tamamlandığında +%1 Düş Puan: {(selectedTour.price * 0.01).toFixed(2)} {selectedTour.currency}
                            </Text>
                          )}
                        </View>
                      )}
                    </>
                  ) : (
                    <View style={{ marginTop: 10 }}>
                      <Text style={{ color: T.primary, fontSize: 15, fontWeight: '800', marginBottom: 6 }}>
                        Hızlı Ön Rezervasyon
                      </Text>
                      <Text style={[styles.inputLabel, { color: T.textMuted }]}>Oda Tipi:</Text>
                      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
                        {['single', 'double', 'triple'].map((rt) => (
                          <TouchableOpacity
                            key={rt}
                            style={[
                              styles.filterChip,
                              { backgroundColor: resRoomType === rt ? T.primary : T.cardAlt, borderColor: T.border },
                            ]}
                            onPress={() => setResRoomType(rt)}
                          >
                            <Text style={{ color: resRoomType === rt ? '#FFF' : T.text, fontSize: 12, fontWeight: '700' }}>
                              {rt.toUpperCase()}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      <Text style={[styles.inputLabel, { color: T.textMuted }]}>Ad Soyad:</Text>
                      <TextInput style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]} value={resName} onChangeText={setResName} placeholder="Adınız Soyadınız" placeholderTextColor={T.textMuted} />
                      <Text style={[styles.inputLabel, { color: T.textMuted }]}>Telefon:</Text>
                      <TextInput style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]} value={resPhone} onChangeText={setResPhone} placeholder="05XX XXX XX XX" placeholderTextColor={T.textMuted} keyboardType="phone-pad" />
                      <Text style={[styles.inputLabel, { color: T.textMuted }]}>Kişi Sayısı:</Text>
                      <TextInput style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]} value={resGuests} onChangeText={setResGuests} keyboardType="number-pad" />

                      <TouchableOpacity style={[styles.coralActionBtn, { backgroundColor: T.price }]} onPress={submitReservation} disabled={resLoading}>
                        {resLoading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.coralActionBtnText}>Ön Rezervasyon Oluştur</Text>}
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => setShowReserveForm(false)} style={{ marginTop: 10, alignItems: 'center' }}>
                        <Text style={{ color: T.textMuted }}>← Tur detayına dön</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </ScrollView>

                {!showReserveForm && (
                  <View style={[styles.modalBottomBar, { borderTopColor: T.border }]}>
                    <View>
                      <Text style={{ color: T.textMuted, fontSize: 11 }}>Tur Fiyatı</Text>
                      <Text style={{ color: T.price, fontSize: 18, fontWeight: '800' }}>
                        {selectedTour.price > 0 ? `${selectedTour.price.toLocaleString('tr-TR')} ${selectedTour.currency}` : 'Sorunuz'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.reserveBottomBtn, { backgroundColor: T.primary }]}
                      onPress={() => {
                        setResName(user?.name || '');
                        setResPhone(user?.phone || '');
                        setResEmail(user?.email || '');
                        setShowReserveForm(true);
                      }}
                    >
                      <Text style={styles.coralActionBtnText}>📅 Rezervasyon Yap</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Çevrimdışı Tur Programı Modalı */}
      <Modal visible={!!offlineProgramModal} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: T.cardBg }]}>
            {offlineProgramModal && (
              <ScrollView>
                <View style={styles.modalHeader}>
                  <Text style={[styles.modalTitle, { color: T.text }]}>{offlineProgramModal.tour_title}</Text>
                  <TouchableOpacity onPress={() => setOfflineProgramModal(null)}>
                    <Text style={{ color: T.textMuted, fontSize: 22, fontWeight: '700' }}>✕</Text>
                  </TouchableOpacity>
                </View>
                <Text style={[styles.modalBody, { color: T.textMuted }]}>
                  {offlineProgramModal.program || 'Bu tur için özet program bilgisi bulunmamaktadır.'}
                </Text>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Sunucu IP Ayar Modalı */}
      <Modal visible={showHostModal} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: T.cardBg, maxHeight: 260 }]}>
            <Text style={[styles.modalTitle, { color: T.text }]}>Yerel / API Sunucu Adresi</Text>
            <Text style={[styles.inputLabel, { color: T.textMuted }]}>Sunucu IP veya Alan Adı:</Text>
            <TextInput
              style={[styles.input, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]}
              value={apiHost}
              onChangeText={(v) => { setApiHost(v); setLogoFailed(false); }}
              autoCapitalize="none"
            />
            <TouchableOpacity
              style={[styles.coralActionBtn, { backgroundColor: T.primary }]}
              onPress={() => {
                setShowHostModal(false);
                fetchTours();
              }}
            >
              <Text style={styles.coralActionBtnText}>Kaydet & Yenile</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  splashContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  splashLogoCard: {
    width: 210,
    height: 110,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    marginBottom: 18,
  },
  splashLogoImg: { width: '100%', height: '100%' },
  splashSubtitle: { fontSize: 18, fontWeight: '800', letterSpacing: 1 },
  splashDesc: { fontSize: 13, marginTop: 4 },
  logoFallbackText: { fontWeight: '900', letterSpacing: -0.5 },

  brandHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerLogoImg: { width: 102, height: 32 },
  brandSub: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  themeBtn: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },
  hostPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },

  heroBanner: { width: '100%', height: 155, marginBottom: 14 },
  heroOverlay: {
    flex: 1,
    borderRadius: 18,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    padding: 16,
    justifyContent: 'center',
  },
  heroTitle: { color: '#FFF', fontSize: 20, fontWeight: '800', lineHeight: 25 },
  heroSub: { color: '#E2E8F0', fontSize: 11, marginTop: 4, maxWidth: '80%' },
  heroBtn: {
    alignSelf: 'flex-start',
    marginTop: 10,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  heroBtnText: { color: '#FFF', fontSize: 11, fontWeight: '800' },

  searchBarRow: { flexDirection: 'row', marginBottom: 10, gap: 8 },
  searchInput: { flex: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, borderWidth: 1 },
  searchBtn: { justifyContent: 'center', paddingHorizontal: 18, borderRadius: 10 },
  searchBtnText: { color: '#FFF', fontWeight: '800', fontSize: 13 },

  catGrid: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  catBox: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center', borderWidth: 1 },
  catLabel: { fontSize: 11, fontWeight: '700', marginTop: 4 },

  sectionHeading: { fontSize: 16, fontWeight: '800', marginBottom: 10 },

  tourRowCard: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    gap: 12,
  },
  tourThumb: { width: 105, height: 95, borderRadius: 10 },
  tourRowInfo: { flex: 1, justifyContent: 'space-between' },
  durationTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  durationTagText: { fontSize: 10, fontWeight: '700' },
  tourRowTitle: { fontSize: 14, fontWeight: '800', marginTop: 4 },
  tourRowMeta: { fontSize: 11, marginTop: 2 },
  tourRowPrice: { fontSize: 15, fontWeight: '800', marginTop: 4 },

  offlineCard: { borderRadius: 14, padding: 14, marginBottom: 14, borderWidth: 1 },
  offlineCardTitle: { fontWeight: '800', fontSize: 14 },
  offlineCardDesc: { fontSize: 12, marginTop: 3, lineHeight: 17 },

  roleToggleBtn: { flex: 1, padding: 11, borderRadius: 10, alignItems: 'center' },
  roleToggleText: { fontWeight: '800', fontSize: 12 },

  card: { borderRadius: 16, padding: 16, borderWidth: 1, marginBottom: 14 },
  cardHeader: { fontSize: 17, fontWeight: '800', marginBottom: 10 },
  modeBtn: { flex: 1, padding: 9, borderRadius: 8, alignItems: 'center' },
  modeBtnText: { fontWeight: '700', fontSize: 12 },

  inputLabel: { fontSize: 12, fontWeight: '600', marginBottom: 5, marginTop: 8 },
  input: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, fontSize: 14 },
  coralActionBtn: { padding: 14, borderRadius: 12, alignItems: 'center', marginTop: 16 },
  coralActionBtnText: { color: '#FFF', fontSize: 14, fontWeight: '800' },

  liveStatusBox: { borderRadius: 12, padding: 16, alignItems: 'center', marginBottom: 14 },
  liveIndicator: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  pulseDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#10B981' },
  liveText: { fontWeight: '800', fontSize: 14 },
  activeTourCode: { fontSize: 16, fontWeight: '700' },
  listenerStat: { fontSize: 13, marginTop: 4 },
  soundStatus: { marginTop: 12, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  statsDivider: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, width: '100%' },

  micToggleBtn: { backgroundColor: '#0284C7', padding: 14, borderRadius: 10, alignItems: 'center', marginBottom: 10 },
  micOffBtn: { backgroundColor: '#B45309' },
  micToggleText: { color: '#FFF', fontWeight: '800', fontSize: 13 },
  stopBtn: { backgroundColor: '#991B1B', padding: 13, borderRadius: 10, alignItems: 'center' },
  stopBtnText: { color: '#FEE2E2', fontWeight: '800', fontSize: 13 },

  logBox: { borderRadius: 12, padding: 12, borderWidth: 1 },
  logHeader: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  logLine: { fontSize: 11, fontFamily: 'monospace', marginBottom: 3 },

  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  mutedText: { fontSize: 13, lineHeight: 19, marginTop: 6 },
  emptyTitle: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  emptyDesc: { fontSize: 13, textAlign: 'center', marginTop: 8, marginBottom: 12, lineHeight: 20 },
  errorCard: { padding: 16, borderRadius: 12, borderWidth: 1, marginBottom: 14 },
  retryBtn: { padding: 10, borderRadius: 8, alignItems: 'center' },
  retryBtnText: { color: '#FFF', fontWeight: '700', fontSize: 12 },

  smallBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  smallBtnText: { color: '#FFF', fontWeight: '700', fontSize: 12 },
  otpHintBox: { padding: 10, borderRadius: 8, marginTop: 10 },

  statTile: { flex: 1, borderRadius: 12, padding: 12 },
  progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: 8 },
  levelRow: { paddingVertical: 10, borderBottomWidth: 1 },

  filterChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1 },

  bottomTabs: { flexDirection: 'row', borderTopWidth: 1, paddingBottom: 6, paddingTop: 6 },
  tabItem: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  tabIcon: { fontSize: 19 },
  tabLabel: { fontSize: 11, marginTop: 2 },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  modalSheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, maxHeight: '88%', minHeight: 360 },
  modalCover: { width: '100%', height: 170, borderRadius: 14, marginBottom: 12 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 },
  modalTitle: { fontSize: 18, fontWeight: '800', flex: 1, paddingRight: 10 },
  detailTabRow: { flexDirection: 'row', gap: 8, marginVertical: 12 },
  detailTabChip: { flex: 1, paddingVertical: 8, borderRadius: 20, alignItems: 'center' },
  priceDetailBox: { padding: 14, borderRadius: 12 },
  modalBody: { fontSize: 13, lineHeight: 20, paddingBottom: 16 },
  highlightRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  highlightBox: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center', borderWidth: 1 },
  highlightText: { fontSize: 10, fontWeight: '700', textAlign: 'center', marginTop: 4 },
  modalBottomBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12, borderTopWidth: 1 },
  reserveBottomBtn: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: 10 },
});
