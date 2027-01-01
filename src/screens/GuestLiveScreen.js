import React, { useState, useEffect, useCallback, useRef , useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ActivityIndicator,
  Animated,
  Easing,
  PanResponder,
  Modal,
  Alert,
  Linking,
  Vibration,
  BackHandler,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { COLORS , useTheme } from '../theme';
import { api, LOGO_URL } from '../api';
import { connectGuestAudio, disconnectRoom, sendRoomData, setGuestSpeakerMode } from '../livekitAudio';
import { discoverLocalRooms, connectLocalGuest, copyToClipboard, getConnectedWifiSsid } from '../offlineAudio';
import { isBleSupported, scanBleRooms } from '../bleDiscovery';
import { getStoredItem, setStoredItem } from '../storage';
import RoomChatSheet from '../components/RoomChatSheet';
import FlatSwitch from '../components/FlatSwitch';
import { pickAndUploadChatPhoto } from '../utils/chatPhotoHelper';
import { addPendingRating, flushPendingRatings } from '../utils/pendingRatings';

const STORAGE_KEY = 'dp_guest_room';

export default function GuestLiveScreen({ user, initialMethod, initialRoomCode, onRequireAuth, onLiveStateChange, onOpenVouchers, onBack }) {
  const { isDark, colors } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [method, setMethod] = useState(initialMethod || (initialRoomCode ? 'code' : null)); // null | 'code' | 'nearby' | 'key'
  const [inputVal, setInputVal] = useState(initialRoomCode || '');
  const pinInputRef = useRef(null);

  useEffect(() => {
    if (initialRoomCode) {
      setMethod('code');
      setInputVal(String(initialRoomCode));
    }
  }, [initialRoomCode]);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [qrScanned, setQrScanned] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [muted, setMuted] = useState(false);
  const [nearbyList, setNearbyList] = useState([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [manualIp, setManualIp] = useState('');
  const [bleScanning, setBleScanning] = useState(false);
  const [audioReceiving, setAudioReceiving] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const [announcement, setAnnouncement] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [unreadChat, setUnreadChat] = useState(0);
  const [chatLocked, setChatLocked] = useState(false);
  const [allowSpeakRequests, setAllowSpeakRequests] = useState(true);
  const [meetingTimer, setMeetingTimer] = useState(null);
  const [timerRemainingSec, setTimerRemainingSec] = useState(0);
  const [pinnedNotice, setPinnedNotice] = useState('');
  const [speakerMode, setSpeakerMode] = useState(false);
  const [backgroundMode, setBackgroundMode] = useState(true);
  const [loudMode, setLoudMode] = useState(false);
  const [timerVibration, setTimerVibration] = useState(true);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(false);
  const [subtitleLang, setSubtitleLang] = useState('tr');
  const [subtitleText, setSubtitleText] = useState('');
  const [lastRoom, setLastRoom] = useState(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const subtitleTimerRef = useRef(null);
  const [guestSettingsOpen, setGuestSettingsOpen] = useState(false);
  const [guestProgramOpen, setGuestProgramOpen] = useState(false);
  const [quickRepliesEnabled, setQuickRepliesEnabled] = useState(true);
  const [lostSending, setLostSending] = useState(false);
  const [scannedWifiInfo, setScannedWifiInfo] = useState(null);
  const [copiedWifiPass, setCopiedWifiPass] = useState(false);
  const [connectedWifiSsid, setConnectedWifiSsid] = useState('');
  const [wifiKeepDismissed, setWifiKeepDismissed] = useState(false);
  const wifiKeepDrag = useRef(new Animated.Value(0)).current;
  const wifiKeepResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_, g) => {
        wifiKeepDrag.setValue(g.dx);
      },
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) > 70 || Math.abs(g.vx) > 0.6) {
          Animated.timing(wifiKeepDrag, {
            toValue: g.dx >= 0 ? 320 : -320,
            duration: 180,
            useNativeDriver: true,
          }).start(() => setWifiKeepDismissed(true));
        } else {
          Animated.spring(wifiKeepDrag, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        }
      },
    })
  ).current;
  const [offlineSuggest, setOfflineSuggest] = useState(false);
  const [sessionEndedNotice, setSessionEndedNotice] = useState('');
  const [endedSummary, setEndedSummary] = useState(null);
  const [ratingStars, setRatingStars] = useState(0);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingSending, setRatingSending] = useState(false);
  const [ratingSent, setRatingSent] = useState(false);
  const [ratingQueued, setRatingQueued] = useState(false);
  const [netState, setNetState] = useState('connected'); // 'connected' | 'reconnecting' | 'reconnected'
  const [guideOffline, setGuideOffline] = useState(false);
  const netTimerRef = useRef(null);
  const guideOfflineTimerRef = useRef(null);
  const chatOpenRef = useRef(false);
  const guestConnRef = useRef(null);
  const localGuestRef = useRef(null);

  useEffect(() => {
    flushPendingRatings(api.rateGuide, user?.token || '');
  }, [user?.token]);

  useEffect(() => {
    getStoredItem('dp_guest_quick_replies').then((val) => {
      if (val === false) setQuickRepliesEnabled(false);
    });
  }, []);

  useEffect(() => {
    if (!guestSettingsOpen && !guestProgramOpen) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (guestProgramOpen) {
        setGuestProgramOpen(false);
        return true;
      }
      if (guestSettingsOpen) {
        setGuestSettingsOpen(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [guestSettingsOpen, guestProgramOpen]);
  const listenPulse = useRef(new Animated.Value(0)).current;
  const announceDrag = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const announcePan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 || g.dy < -8,
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 8 || g.dy < -8,
      onPanResponderMove: (_, g) => {
        announceDrag.setValue({ x: g.dx, y: g.dy < 0 ? g.dy : 0 });
      },
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) > 65 || g.dy < -36 || Math.abs(g.vx) > 0.7) {
          Animated.timing(announceDrag, {
            toValue: { x: g.dx >= 0 ? 320 : -320, y: g.dy < -20 ? -80 : 0 },
            duration: 160,
            useNativeDriver: true,
          }).start(() => {
            announceDrag.setValue({ x: 0, y: 0 });
            setAnnouncement(null);
          });
        } else {
          Animated.spring(announceDrag, {
            toValue: { x: 0, y: 0 },
            useNativeDriver: true,
          }).start();
        }
      },
    })
  ).current;

  useEffect(() => {
    if (announcement) {
      announceDrag.setValue({ x: 0, y: 0 });
    }
  }, [announcement, announceDrag]);

  const [activeRoom, setActiveRoom] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        return saved ? JSON.parse(saved) : null;
      }
    } catch {}
    return null;
  });

  const isGuestAudioActive = Boolean(activeRoom?.is_live && !muted);
  useEffect(() => {
    if (onLiveStateChange) onLiveStateChange(Boolean(activeRoom));
  }, [activeRoom, onLiveStateChange]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (isGuestAudioActive && backgroundMode) {
      activateKeepAwakeAsync('dp_guest_live').catch(() => {});
    } else {
      deactivateKeepAwake('dp_guest_live').catch(() => {});
    }
    return () => {
      deactivateKeepAwake('dp_guest_live').catch(() => {});
    };
  }, [isGuestAudioActive, backgroundMode]);
  useEffect(() => {
    if (!isGuestAudioActive) {
      listenPulse.setValue(0);
      return;
    }
    listenPulse.setValue(0);
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(listenPulse, {
          toValue: 1,
          duration: 1800,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(listenPulse, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [isGuestAudioActive, listenPulse]);

  const isAuthed = Boolean(user && user.token);

  useEffect(() => {
    getStoredItem(STORAGE_KEY).then((saved) => {
      if (saved) setActiveRoom(saved);
    });
    getStoredItem('dp_last_guest_room').then((lr) => {
      if (lr?.oda_kodu) {
        api.roomStatus(lr.oda_kodu, user?.token || '')
          .then((res) => {
            const isDone =
              !res ||
              res.ok === false ||
              res.atama_durum === 'tamamlandi' ||
              res.kapanis_nedeni === 'tour_completed';
            if (isDone) {
              setLastRoom(null);
              setStoredItem('dp_last_guest_room', null);
            } else {
              setLastRoom(lr);
            }
          })
          .catch(() => setLastRoom(lr));
      }
    });
  }, []);

  useEffect(() => {
    if (!meetingTimer?.endTs) {
      setTimerRemainingSec(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.floor((meetingTimer.endTs - Date.now()) / 1000));
      setTimerRemainingSec(diff);
      if (diff <= 0) {
        const lbl = meetingTimer.label || 'Toplanma Zamanı';
        setMeetingTimer(null);
        if (timerVibration && Platform.OS !== 'web') {
          try {
            Vibration.vibrate([0, 350, 150, 350]);
          } catch {}
        }
        Alert.alert('⏰ Toplanma Zamanı Geldi!', lbl);
      }
    };
    tick();
    const iv = setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [meetingTimer, timerVibration]);

  const formatClock = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleToggleSpeakerMode = async () => {
    const next = !speakerMode;
    setSpeakerMode(next);
    await setGuestSpeakerMode(next, loudMode);
  };

  const handleToggleLoudMode = async () => {
    const next = !loudMode;
    setLoudMode(next);
    await setGuestSpeakerMode(speakerMode, next);
  };

  const handleToggleBackgroundMode = async () => {
    const next = !backgroundMode;
    setBackgroundMode(next);
  };

  const handleSendLostLocation = async () => {
    if (Platform.OS === 'web') {
      Alert.alert('Konum', 'Bu özellik mobil uygulamada kullanılabilir.');
      return;
    }
    setLostSending(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Konum İzni', 'Rehbere konumunuzu iletmek için konum izni vermelisiniz.');
        setLostSending(false);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const lat = pos?.coords?.latitude;
      const lng = pos?.coords?.longitude;
      const guestName = `${user?.ad || ''} ${user?.soyad || ''}`.trim() || user?.email || 'Katılımcı';
      await sendRoomData(guestConnRef.current?.room, {
        type: 'LOST_GUEST_ALERT',
        name: guestName,
        lat: lat ? Number(lat.toFixed(6)) : null,
        lng: lng ? Number(lng.toFixed(6)) : null,
      });
      setGuestSettingsOpen(false);
      Alert.alert('Konum İletildi', 'Rehberinize gruptan ayrıldığınız ve güncel konumunuz bildirildi.');
    } catch {
      Alert.alert('Hata', 'Konum alınamadı, lütfen GPS ayarınızı kontrol edin.');
    } finally {
      setLostSending(false);
    }
  };

  const persistRoom = (roomObj) => {
    setActiveRoom(roomObj);
    setStoredItem(STORAGE_KEY, roomObj || null);
  };

  // Odadayken her 4 sn'de bir rehber yayını açtı/kapattı mı kontrol et ve LiveKit sesini bağla
  useEffect(() => {
    if (!activeRoom?.oda_kodu || activeRoom?.is_local || !isAuthed) return;
    let alive = true;
    const poll = async () => {
      try {
        const res = await api.roomStatus(activeRoom.oda_kodu, user?.token || '');
        if (!alive || !res?.ok) return;

        const nowLive = Boolean(res.is_live);
        const isCompleted =
          res.atama_durum === 'tamamlandi' ||
          res.kapanis_nedeni === 'tour_completed';
        const isPaused = !nowLive && !isCompleted && res.kapanis_nedeni === 'guide_paused';
        let endedNow = false;
        setActiveRoom((prev) => {
          if (!prev) return prev;
          if (isCompleted) {
            endedNow = true;
            return null;
          }
          return {
            ...prev,
            is_live: nowLive,
            paused_by_guide: isPaused,
            dinleyici: res.dinleyici ?? prev.dinleyici,
            tur_adi: res.tur_adi || prev.tur_adi,
            rehber_adi: res.rehber_adi || prev.rehber_adi,
            rehber_telefon: res.rehber_telefon || prev.rehber_telefon || '',
            program: res.program || prev.program || '',
          };
        });

        if (endedNow) {
          if (guestConnRef.current) {
            await disconnectRoom(guestConnRef.current.room);
            guestConnRef.current = null;
          }
          setEndedSummary({
            atama_id: activeRoom?.atama_id || null,
            oda_kodu: activeRoom?.oda_kodu || '',
            tur_adi: activeRoom?.tur_adi || 'Canlı Rehber Yayını',
            rehber_adi: activeRoom?.rehber_adi || 'Rehber',
            grup_adi: activeRoom?.grup_adi || 'Ana Grup',
          });
          setRatingStars(0);
          setRatingComment('');
          setRatingSent(false);
          setActiveRoom(null);
          setStoredItem(STORAGE_KEY, null);
          setLastRoom(null);
          setStoredItem('dp_last_guest_room', null);
          setInputVal('');
          setAudioReceiving(false);
          setCanSpeak(false);
          setHandRaised(false);
          setChatOpen(false);
          chatOpenRef.current = false;
          setChatMessages([]);
          setUnreadChat(0);
          setAnnouncement(null);
          setSessionEndedNotice('');
          return;
        }

        if (nowLive && res.livekit_url && res.livekit_token && !guestConnRef.current) {
          try {
            const conn = await connectGuestAudio({
              url: res.livekit_url,
              token: res.livekit_token,
              onTrackActive: (act) => alive && setAudioReceiving(act),
              onAnnouncement: (txt) => alive && setAnnouncement(txt),
              onChatMessage: (msg) => {
                if (!alive) return;
                setChatMessages((prev) => {
                  if (prev.some((m) => m.id === msg.id)) return prev;
                  return [...prev, msg].slice(-80);
                });
                if (!chatOpenRef.current) setUnreadChat((c) => c + 1);
              },
              onChatSettings: ({ chatLocked: locked }) => {
                if (alive) setChatLocked(Boolean(locked));
              },
              onSpeakPolicy: ({ allowSpeakRequests: allow }) => {
                if (alive) setAllowSpeakRequests(Boolean(allow));
              },
              onMeetingTimer: ({ endTs, label }) => {
                if (!alive) return;
                setMeetingTimer(endTs > Date.now() ? { endTs, label } : null);
              },
              onPinnedNotice: ({ text }) => {
                if (alive) setPinnedNotice(text || '');
              },
              onSubtitle: ({ text }) => {
                if (!alive) return;
                setSubtitleText(text || '');
                if (subtitleTimerRef.current) clearTimeout(subtitleTimerRef.current);
                subtitleTimerRef.current = setTimeout(() => {
                  if (alive) setSubtitleText('');
                }, 6000);
              },
              onChatHistory: ({ messages: hist, chatLocked: locked, allowSpeakRequests: allowSpeak, meetingTimer: mTimer, pinnedNotice: pNotice }) => {
                if (!alive) return;
                setChatLocked(Boolean(locked));
                if (allowSpeak !== undefined) setAllowSpeakRequests(Boolean(allowSpeak));
                if (mTimer?.endTs > Date.now()) setMeetingTimer(mTimer);
                if (pNotice !== undefined) setPinnedNotice(pNotice || '');
                if (Array.isArray(hist) && hist.length > 0) {
                  setChatMessages((prev) => {
                    const seen = new Set(prev.map((m) => m.id));
                    const merged = [...prev];
                    hist.forEach((m) => {
                      if (m?.id && !seen.has(m.id)) {
                        seen.add(m.id);
                        merged.push(m);
                      }
                    });
                    return merged.slice(-80);
                  });
                }
              },
              onSpeakPermissionChange: (allowed) => {
                if (!alive) return;
                setCanSpeak(allowed);
                if (!allowed) setHandRaised(false);
              },
              onConnectionState: (st) => {
                if (!alive) return;
                if (netTimerRef.current) clearTimeout(netTimerRef.current);
                setNetState(st);
                if (st === 'reconnected') {
                  netTimerRef.current = setTimeout(() => {
                    if (alive) setNetState('connected');
                  }, 3200);
                }
              },
              onGuidePresence: (present) => {
                if (!alive) return;
                if (present) {
                  if (guideOfflineTimerRef.current) {
                    clearTimeout(guideOfflineTimerRef.current);
                    guideOfflineTimerRef.current = null;
                  }
                  setGuideOffline(false);
                } else if (!guideOfflineTimerRef.current) {
                  guideOfflineTimerRef.current = setTimeout(() => {
                    guideOfflineTimerRef.current = null;
                    if (alive) setGuideOffline(true);
                  }, 1500);
                }
              },
              onSessionEnded: ({ completeTour }) => {
                if (!alive) return;
                if (guideOfflineTimerRef.current) {
                  clearTimeout(guideOfflineTimerRef.current);
                  guideOfflineTimerRef.current = null;
                }
                setGuideOffline(false);
                if (completeTour) {
                  if (guestConnRef.current) {
                    disconnectRoom(guestConnRef.current.room);
                    guestConnRef.current = null;
                  }
                  setEndedSummary({
                    atama_id: activeRoom?.atama_id || null,
                    oda_kodu: activeRoom?.oda_kodu || '',
                    tur_adi: activeRoom?.tur_adi || 'Canlı Rehber Yayını',
                    rehber_adi: activeRoom?.rehber_adi || 'Rehberiniz',
                    message: 'Tur rehber tarafından tamamlandı. Katıldığınız için teşekkür ederiz!',
                  });
                  setRatingStars(0);
                  setRatingComment('');
                  setRatingSent(false);
                  persistRoom(null);
                  setLastRoom(null);
                  setStoredItem('dp_last_guest_room', null);
                } else {
                  setSessionEndedNotice('Rehber yayına kısa bir mola verdi. Tekrar bağlanabilirsiniz.');
                  setAudioReceiving(false);
                  setCanSpeak(false);
                  setHandRaised(false);
                  setActiveRoom((prev) => (prev ? { ...prev, canli: false } : prev));
                }
              },
              onDisconnected: () => {
                guestConnRef.current = null;
                if (guideOfflineTimerRef.current) {
                  clearTimeout(guideOfflineTimerRef.current);
                  guideOfflineTimerRef.current = null;
                }
                if (alive) {
                  setAudioReceiving(false);
                  setCanSpeak(false);
                  setHandRaised(false);
                  setGuideOffline(false);
                  setNetState('connected');
                }
              },
            });
            if (alive) {
              guestConnRef.current = conn;
            } else {
              disconnectRoom(conn.room);
            }
          } catch (e) {
            console.log('Guest LiveKit connect error:', e);
          }
        } else if (!nowLive && guestConnRef.current) {
          await disconnectRoom(guestConnRef.current.room);
          guestConnRef.current = null;
          setAudioReceiving(false);
        }
      } catch {}
    };
    poll();
    const iv = setInterval(poll, 4000);
    return () => {
      alive = false;
      clearInterval(iv);
      if (guideOfflineTimerRef.current) {
        clearTimeout(guideOfflineTimerRef.current);
        guideOfflineTimerRef.current = null;
      }
      if (guestConnRef.current) {
        disconnectRoom(guestConnRef.current.room);
        guestConnRef.current = null;
      }
    };
  }, [activeRoom?.oda_kodu, isAuthed, user?.token]);

  useEffect(() => {
    if (!isAuthed) {
      setMethod(null);
      setNearbyList([]);
      setErrorMsg('');
      if (activeRoom) {
        persistRoom(null);
      }
      return;
    }
    if (initialMethod && !activeRoom) {
      setMethod(initialMethod);
    }
  }, [isAuthed, initialMethod]);

  const handlePickMethod = (m) => {
    if (!isAuthed) {
      if (onRequireAuth) onRequireAuth(m);
      return;
    }
    setEndedSummary(null);
    setInputVal('');
    setErrorMsg('');
    setMethod(m);
  };

  const openQrScanner = async () => {
    if (!isAuthed) {
      if (onRequireAuth) onRequireAuth('code');
      return;
    }
    if (Platform.OS === 'web') {
      setMethod('code');
      setErrorMsg('QR kod okuma özelliği mobil uygulamada kullanılabilir. Lütfen 4 haneli kodu girin.');
      return;
    }
    setErrorMsg('');
    if (!cameraPermission?.granted) {
      const res = await requestCameraPermission();
      if (!res?.granted) {
        setErrorMsg('QR kod okutmak için kamera izni vermeniz gerekiyor.');
        return;
      }
    }
    setQrScanned(false);
    setQrScannerOpen(true);
  };

  const handleBarCodeScanned = (scanResult) => {
    if (qrScanned) return;
    const raw = String(scanResult?.raw || scanResult?.data || '').trim();
    if (!raw) return;
    if (raw.toUpperCase().startsWith('WIFI:')) {
      const ssidMatch = raw.match(/S:([^;]*)/i);
      const passMatch = raw.match(/P:([^;]*)/i);
      setScannedWifiInfo({
        ssid: ssidMatch ? ssidMatch[1] : '',
        password: passMatch ? passMatch[1] : '',
      });
      setOfflineSuggest(false);
      setQrScanned(true);
      setQrScannerOpen(false);
      setMethod('nearby');
      setErrorMsg('');
      return;
    }
    const match = raw.match(/(?:DP-|YK-)?(\d{4})/i);
    const extracted = match ? match[1] : raw;
    setQrScanned(true);
    setQrScannerOpen(false);
    setMethod('code');
    setInputVal(extracted);
    joinWithCode(extracted);
  };

  const loadNearby = useCallback(async () => {
    getConnectedWifiSsid().then(setConnectedWifiSsid).catch(() => {});
    if (!isAuthed) return;
    setNearbyLoading(true);
    try {
      const [localFound, cloudRes] = await Promise.all([
        discoverLocalRooms(2500).catch(() => []),
        api.nearbyRooms(user?.token || '').catch(() => ({ ok: false, rooms: [] })),
      ]);

      const combined = [];
      (localFound || []).forEach((lr, idx) => {
        combined.push({
          atama_id: `local_${idx}_${lr.ip}`,
          real_atama_id: Number(lr.atama_id || 0),
          local_oda_kodu: lr.oda_kodu || 'HOTSPOT',
          is_local: true,
          is_break: Boolean(lr.is_break),
          ip: lr.ip,
          port: lr.port || 3976,
          oda_kodu: `${lr.ip}:${lr.port || 3976}`,
          tur_adi: lr.tur_adi || 'Yerel Wi-Fi Yayını',
          rehber_adi: lr.rehber_adi || 'Rehber',
          grup_adi: lr.is_break ? 'Mola Verildi' : 'Yerel Wi-Fi (İnternetsiz)',
          is_live: !lr.is_break,
        });
      });

      if (cloudRes?.ok && Array.isArray(cloudRes.rooms)) {
        cloudRes.rooms.forEach((cr) => combined.push(cr));
      }
      setNearbyList(combined);
    } catch {}
    setNearbyLoading(false);
  }, [isAuthed, user?.token]);

  const scanByBluetooth = async () => {
    setErrorMsg('');
    setBleScanning(true);
    try {
      const bleRooms = await scanBleRooms(2500);
      if (bleRooms.length === 0) {
        setErrorMsg('Bluetooth üzerinden yakında aktif rehber bulunamadı. Rehberin "Bluetooth ile Yakındakilere Göster"i açtığından emin olun.');
      } else {
        setNearbyList((prev) => {
          const existing = new Set(prev.map((x) => x.oda_kodu));
          const merged = [...prev];
          bleRooms.forEach((b) => {
            if (!existing.has(b.oda_kodu)) merged.unshift(b);
          });
          return merged;
        });
      }
    } catch (e) {
      setErrorMsg(e?.message || 'Bluetooth taraması başlatılamadı.');
    } finally {
      setBleScanning(false);
    }
  };

  const joinByManualIp = () => {
    const raw = manualIp.trim();
    if (!raw) {
      setErrorMsg('Lütfen rehberin paylaştığı yerel IP adresini girin (ör. 192.168.43.1).');
      return;
    }
    const [hostPart, portPart] = raw.split(':');
    const ip = (hostPart || '').trim();
    const port = Number(portPart || 3976) || 3976;
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
      setErrorMsg('Geçerli bir IP adresi girin (ör. 192.168.43.1).');
      return;
    }
    joinLocalRoom({
      ip,
      port,
      tur_adi: 'Yerel Wi-Fi Yayını',
      rehber_adi: 'Rehber',
      grup_adi: 'Yerel Ağ',
      oda_kodu: `${ip}:${port}`,
      is_local: true,
    });
  };

  const joinLocalRoom = async (item) => {
    setErrorMsg('');
    setLoading(true);
    try {
      const handle = await connectLocalGuest({
        ip: item.ip,
        port: item.port || 3976,
        onDisconnected: (reason) => {
          localGuestRef.current = null;
          setAudioReceiving(false);
          setCanSpeak(false);
          setHandRaised(false);
          persistRoom(null);
          if (reason === 'BREAK') {
            setNearbyList((prev) => prev.filter((r) => !r.is_local));
            setSessionEndedNotice('Rehber mola verdi — yayın devam ettiğinde tekrar bağlanabilirsiniz.');
            setTimeout(() => { loadNearby(); }, 250);
            return;
          }
          setNearbyList((prev) => prev.filter((r) => !r.is_local));
          setScannedWifiInfo(null);
          setRatingStars(0);
          setRatingComment('');
          setRatingSent(false);
          setRatingQueued(false);
          setEndedSummary({
            tur_adi: item.tur_adi || 'Yerel Wi-Fi Yayını',
            rehber_adi: item.rehber_adi || 'Rehber',
            oda_kodu: item.local_oda_kodu || 'HOTSPOT',
            atama_id: item.real_atama_id || 0,
            is_local: true,
            ended_at: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
          });
        },
      });
      localGuestRef.current = handle;
      setWifiKeepDismissed(false);
      wifiKeepDrag.setValue(0);
      setAudioReceiving(true);
      setMuted(false);
      persistRoom({
        is_local: true,
        ip: item.ip,
        port: item.port || 3976,
        oda_kodu: 'HOTSPOT',
        tur_adi: item.tur_adi || 'Yerel Wi-Fi Yayını',
        rehber_adi: item.rehber_adi || 'Rehber',
        grup_adi: 'Yerel Wi-Fi (İnternetsiz)',
        is_live: true,
      });
    } catch (e) {
      setErrorMsg(e?.message || 'Yerel Wi-Fi yayınına bağlanılamadı.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (method === 'nearby') {
      loadNearby();
    }
  }, [method, loadNearby]);

  const joinWithCode = async (rawCode) => {
    if (!isAuthed) {
      if (onRequireAuth) onRequireAuth(method || 'code');
      return;
    }
    const code = String(rawCode || '').trim();
    if (!code) {
      setErrorMsg('Lütfen geçerli bir oda kodu giriniz.');
      return;
    }
    setErrorMsg('');
    setOfflineSuggest(false);
    setLoading(true);
    try {
      const res = await api.roomJoin(code, user?.token || '');
      if (res?.ok && res.room) {
        persistRoom(res.room);
        const lr = {
          oda_kodu: res.room.oda_kodu,
          tur_adi: res.room.tur_adi,
          rehber_adi: res.room.rehber_adi,
        };
        setLastRoom(lr);
        setStoredItem('dp_last_guest_room', lr);
        setMuted(false);
      } else {
        setOfflineSuggest(true);
        setErrorMsg(
          (res?.error || 'Oda bulunamadı. Kodu kontrol edip tekrar deneyin.') +
            '\nRehberiniz çevrimdışı (Hotspot) yayın açtıysa aşağıdaki butondan Yakındakileri Bul (Wi-Fi) seçeneğine geçebilirsiniz.'
        );
      }
    } catch {
      setOfflineSuggest(true);
      setErrorMsg('İnternet bağlantınız yok. Rehberiniz çevrimdışı (Hotspot) yayın açtıysa Yakındakileri Bul (Wi-Fi) seçeneğini kullanın.');
    } finally {
      setLoading(false);
    }
  };

  const leaveRoom = async () => {
    const code = activeRoom?.oda_kodu;
    const wasLocal = Boolean(activeRoom?.is_local);
    if (code && !wasLocal) {
      api.roomLeave(code).catch(() => {});
    }
    if (guestConnRef.current) {
      await disconnectRoom(guestConnRef.current.room);
      guestConnRef.current = null;
    }
    if (localGuestRef.current) {
      await localGuestRef.current.stop().catch(() => {});
      localGuestRef.current = null;
    }
    setAudioReceiving(false);
    setHandRaised(false);
    setCanSpeak(false);
    setAnnouncement(null);
    persistRoom(null);
    setMuted(false);
    setMethod(null);
    setInputVal('');
    if (code && !wasLocal) {
      try {
        await api.roomLeave(code);
      } catch {}
    }
  };

  // ================= ODADAYKEN DİNLEME EKRANI =================
  if (activeRoom) {
    const isLive = Boolean(activeRoom.is_live);
    return (
      <View style={styles.root}>
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.headerBtn}
            activeOpacity={0.7}
            onPress={() => onBack && onBack()}
          >
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Dinleme Odası</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={styles.codeChip}>
              <Text style={styles.codeChipText}>{activeRoom.oda_kodu}</Text>
            </View>
            {!activeRoom.is_local && (
              <TouchableOpacity
                style={styles.headerBtn}
                activeOpacity={0.75}
                onPress={() => setGuestSettingsOpen(true)}
              >
                <Ionicons name="settings-outline" size={20} color={colors.text} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
          {activeRoom.is_local && !wifiKeepDismissed ? (
            <Animated.View
              {...wifiKeepResponder.panHandlers}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                backgroundColor: '#EFF6FF',
                borderWidth: 1,
                borderColor: '#BFDBFE',
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 10,
                transform: [{ translateX: wifiKeepDrag }],
              }}
            >
              <Ionicons name="wifi" size={16} color="#1D4ED8" />
              <Text style={{ flex: 1, fontSize: 12.5, fontWeight: '600', color: '#1E3A8A', lineHeight: 17 }}>
                Çevrimdışı dinleme aktif — sesin kesilmemesi için bu Wi-Fi ağından ayrılmayın.
              </Text>
              <TouchableOpacity
                onPress={() => setWifiKeepDismissed(true)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={17} color="#1D4ED8" />
              </TouchableOpacity>
            </Animated.View>
          ) : null}
          {meetingTimer ? (
            <View style={styles.guestTimerBanner}>
              <Ionicons name="timer-outline" size={18} color="#B45309" />
              <Text style={styles.guestTimerText}>
                {meetingTimer.label}: {formatClock(timerRemainingSec)} kaldı
              </Text>
            </View>
          ) : null}

          {pinnedNotice ? (
            <View style={styles.guestPinnedBanner}>
              <Ionicons name="pin" size={16} color="#1D4ED8" />
              <Text style={styles.guestPinnedText}>{pinnedNotice}</Text>
            </View>
          ) : null}
          {netState === 'reconnecting' ? (
            <View style={styles.netBannerWarn}>
              <Ionicons name="cloud-offline-outline" size={17} color="#B45309" />
              <Text style={styles.netBannerWarnText}>Bağlantı koptu · Yeniden bağlanıyor...</Text>
            </View>
          ) : netState === 'reconnected' ? (
            <View style={styles.netBannerOk}>
              <Ionicons name="checkmark-circle-outline" size={17} color="#15804E" />
              <Text style={styles.netBannerOkText}>Bağlantı yeniden sağlandı</Text>
            </View>
          ) : guideOffline && isLive ? (
            <View style={styles.endedNoticeBanner}>
              <Ionicons name="alert-circle-outline" size={17} color={COLORS.primary} />
              <Text style={styles.endedNoticeText}>
                Rehberin bağlantısı kesildi · Tekrar bağlanması bekleniyor...
              </Text>
            </View>
          ) : null}

          {announcement ? (
            <Animated.View
              {...announcePan.panHandlers}
              style={[
                styles.announceBanner,
                { transform: [{ translateX: announceDrag.x }, { translateY: announceDrag.y }] },
              ]}
            >
              <Ionicons name="megaphone-outline" size={18} color="#B45309" />
              <Text style={styles.announceText}>{announcement}</Text>
              <TouchableOpacity onPress={() => setAnnouncement(null)}>
                <Ionicons name="close" size={18} color="#92400E" />
              </TouchableOpacity>
            </Animated.View>
          ) : null}

          <View style={styles.statusCard}>
            <View style={styles.rowBetween}>
              <View
                style={[
                  styles.badge,
                  isLive
                    ? styles.badgeLive
                    : activeRoom.ended_by_guide
                    ? { backgroundColor: '#FDECEF', borderColor: '#FECDD3' }
                    : styles.badgeWait,
                ]}
              >
                <View
                  style={[
                    styles.dot,
                    isLive
                      ? styles.dotLive
                      : activeRoom.ended_by_guide
                      ? { backgroundColor: COLORS.primary }
                      : styles.dotWait,
                  ]}
                />
                <Text
                  style={[
                    styles.badgeText,
                    isLive
                      ? styles.badgeTextLive
                      : activeRoom.ended_by_guide
                      ? { color: COLORS.primary }
                      : styles.badgeTextWait,
                  ]}
                >
                  {isLive
                    ? 'Canlı Yayın Aktif'
                    : activeRoom.paused_by_guide
                    ? 'Rehber Mola Verdi'
                    : 'Rehber Bekleniyor'}
                </Text>
              </View>
              <Text style={styles.metaSmall}>{activeRoom.grup_adi || 'Ana Grup'}</Text>
            </View>

            <Text style={styles.roomTourTitle} numberOfLines={2}>
              {activeRoom.tur_adi}
            </Text>
            <Text style={styles.roomGuideSub}>
              Rehber: {activeRoom.rehber_adi}
            </Text>
          </View>

          <View style={styles.playerCard}>
            <View style={styles.listenOrbStage}>
              {isLive && !muted ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.listenPulseRing,
                    {
                      transform: [
                        {
                          scale: listenPulse.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 1.58],
                          }),
                        },
                      ],
                      opacity: listenPulse.interpolate({
                        inputRange: [0, 0.2, 1],
                        outputRange: [0, 0.9, 0],
                      }),
                    },
                  ]}
                />
              ) : (
                <View
                  pointerEvents="none"
                  style={[
                    styles.listenPulseRing,
                    { borderColor: '#E5E7EB', backgroundColor: 'transparent', opacity: 0.7, transform: [{ scale: 1.12 }] },
                  ]}
                />
              )}
              <TouchableOpacity
                style={[
                  styles.listenOrb,
                  isLive && !muted && styles.listenOrbActive,
                  muted && styles.listenOrbMuted,
                ]}
                activeOpacity={0.85}
                onPress={() => {
                  const next = !muted;
                  setMuted(next);
                  if (guestConnRef.current) guestConnRef.current.setMuted(next);
                  if (localGuestRef.current) localGuestRef.current.setMuted(next);
                }}
              >
                <Ionicons
                  name={muted ? 'volume-mute' : isLive ? 'volume-high' : 'headset-outline'}
                  size={36}
                  color={muted ? '#B45309' : isLive ? '#FFFFFF' : '#141518'}
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.playerTitle}>
              {!isLive
                ? activeRoom.paused_by_guide
                  ? 'Rehber Mola Verdi'
                  : 'Yayın Başlaması Bekleniyor'
                : muted
                ? 'Ses Kapatıldı'
                : audioReceiving
                ? 'Canlı Ses Alınıyor'
                : 'Rehber Dinleniyor'}
            </Text>
            <Text style={styles.playerSub}>
              {!isLive
                ? activeRoom.paused_by_guide
                  ? 'Rehber yayına kısa bir mola verdi. Yayın tekrar başladığında ses otomatik olarak devam edecektir.'
                  : 'Rehber yayını başlattığında ses otomatik olarak kulaklığınıza gelecektir.'
                : muted
                ? 'Ses geçici olarak kapatıldı. Tekrar dinlemek için sesi açabilirsiniz.'
                : 'Canlı ses bağlantınız aktif. İstediğiniz zaman sesi kapatıp açabilirsiniz.'}
            </Text>

            {isLive && (
              <TouchableOpacity
                style={[styles.mutePillBtn, muted && styles.mutePillBtnActive]}
                activeOpacity={0.82}
                onPress={() => {
                  const next = !muted;
                  setMuted(next);
                  if (guestConnRef.current) guestConnRef.current.setMuted(next);
                  if (localGuestRef.current) localGuestRef.current.setMuted(next);
                }}
              >
                <Ionicons
                  name={muted ? 'volume-high-outline' : 'volume-mute-outline'}
                  size={16}
                  color={muted ? '#B45309' : '#141518'}
                />
                <Text style={[styles.mutePillText, muted && { color: '#B45309' }]}>
                  {muted ? 'Sesi Aç' : 'Sesi Kapat'}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {isLive && !activeRoom.is_local ? (
            <View style={styles.guestActionPair}>
              {(allowSpeakRequests || canSpeak) && (
                <TouchableOpacity
                  style={[
                    styles.handBtn,
                    { flex: 1 },
                    canSpeak && styles.handBtnSpeaking,
                    handRaised && !canSpeak && styles.handBtnActive,
                  ]}
                  activeOpacity={0.85}
                  onPress={async () => {
                    const guestName = `${user?.ad || ''} ${user?.soyad || ''}`.trim() || user?.email || 'Dinleyici';
                    if (canSpeak) {
                      try {
                        await guestConnRef.current?.room?.localParticipant?.setMicrophoneEnabled(false);
                      } catch {}
                      setCanSpeak(false);
                      setHandRaised(false);
                      const myId = guestConnRef.current?.room?.localParticipant?.identity || '';
                      await sendRoomData(guestConnRef.current?.room, {
                        type: 'RELEASE_SPEAK',
                        identity: myId,
                      });
                      return;
                    }
                    const next = !handRaised;
                    setHandRaised(next);
                    await sendRoomData(guestConnRef.current?.room, {
                      type: 'HAND_RAISE',
                      name: guestName,
                      raised: next,
                    });
                  }}
                >
                  <Ionicons
                    name={canSpeak ? 'mic' : 'hand-left-outline'}
                    size={17}
                    color={canSpeak ? '#15804E' : handRaised ? '#B45309' : '#141518'}
                  />
                  <Text
                    style={[
                      styles.handBtnText,
                      canSpeak && { color: '#15804E' },
                      handRaised && !canSpeak && { color: '#B45309' },
                    ]}
                    numberOfLines={1}
                  >
                    {canSpeak
                      ? 'Söz Açık'
                      : handRaised
                      ? 'İstek İletildi'
                      : 'Söz İste'}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.handBtn, { flex: 1 }]}
                activeOpacity={0.85}
                onPress={() => {
                  chatOpenRef.current = true;
                  setChatOpen(true);
                  setUnreadChat(0);
                }}
              >
                <Ionicons name="chatbubbles-outline" size={17} color={colors.text} />
                <Text style={styles.handBtnText}>Sohbet</Text>
                {unreadChat > 0 && (
                  <View style={styles.chatUnreadBadge}>
                    <Text style={styles.chatUnreadBadgeText}>
                      {unreadChat > 99 ? '99+' : unreadChat}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          ) : null}

          <TouchableOpacity
            style={styles.leaveBtn}
            activeOpacity={0.85}
            onPress={leaveRoom}
          >
            <Ionicons name="exit-outline" size={18} color={COLORS.primary} />
            <Text style={styles.leaveBtnText}>Yayından Ayrıl</Text>
          </TouchableOpacity>

          {subtitlesEnabled && isLive ? (
            <View style={styles.subtitleBar}>
              <View style={styles.subtitleHead}>
                <Ionicons name="closed-captioning-outline" size={15} color="#CBD5E1" />
                <Text style={styles.subtitleLangTag}>
                  Canlı Altyazı · {subtitleLang === 'en' ? 'EN' : 'TR'}
                </Text>
              </View>
              <Text style={styles.subtitleBody}>
                {subtitleText || 'Rehber konuştuğunda altyazı burada akacaktır...'}
              </Text>
            </View>
          ) : null}
        </ScrollView>

        <RoomChatSheet
          visible={chatOpen}
          onClose={() => {
            chatOpenRef.current = false;
            setChatOpen(false);
          }}
          messages={chatMessages}
          photoBusy={photoBusy}
          authToken={user?.token || ''}
          onSendVoice={async (audioUrl, audioDurationSec) => {
            const guestName =
              `${user?.ad || ''} ${user?.soyad || ''}`.trim() ||
              user?.email ||
              'Dinleyici';
            const myId =
              guestConnRef.current?.room?.localParticipant?.identity ||
              `guest_${user?.id || '0'}`;
            const msg = {
              id: `${myId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              senderIdentity: myId,
              senderName: guestName,
              isGuide: false,
              text: '🎙️ Sesli Mesaj',
              audioUrl,
              audioDurationSec,
              ts: Date.now(),
            };
            setChatMessages((prev) => [...prev, msg].slice(-80));
            await sendRoomData(guestConnRef.current?.room, {
              type: 'CHAT_MESSAGE',
              ...msg,
            });
          }}
          onSendPhoto={() => {
            pickAndUploadChatPhoto(
              user?.token || '',
              async (imageUrl) => {
                const guestName =
                  `${user?.ad || ''} ${user?.soyad || ''}`.trim() ||
                  user?.email ||
                  'Dinleyici';
                const myId =
                  guestConnRef.current?.room?.localParticipant?.identity ||
                  `guest_${user?.id || '0'}`;
                const msg = {
                  id: `${myId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  senderIdentity: myId,
                  senderName: guestName,
                  isGuide: false,
                  text: '📷 Fotoğraf',
                  imageUrl,
                  ts: Date.now(),
                };
                setChatMessages((prev) => [...prev, msg].slice(-80));
                await sendRoomData(guestConnRef.current?.room, {
                  type: 'CHAT_MESSAGE',
                  ...msg,
                });
              },
              setPhotoBusy
            );
          }}
          onSendMessage={async (text) => {
            const guestName =
              `${user?.ad || ''} ${user?.soyad || ''}`.trim() ||
              user?.email ||
              'Dinleyici';
            const myId =
              guestConnRef.current?.room?.localParticipant?.identity ||
              `guest_${user?.id || '0'}`;
            const msg = {
              id: `${myId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              senderIdentity: myId,
              senderName: guestName,
              isGuide: false,
              text,
              ts: Date.now(),
            };
            setChatMessages((prev) => [...prev, msg].slice(-80));
            await sendRoomData(guestConnRef.current?.room, {
              type: 'CHAT_MESSAGE',
              ...msg,
            });
          }}
          isGuide={false}
          myIdentity={
            guestConnRef.current?.room?.localParticipant?.identity ||
            `guest_${user?.id || '0'}`
          }
          chatLocked={chatLocked}
          participantCount={activeRoom.dinleyici || 0}
          showQuickReplies={quickRepliesEnabled}
        />

        {/* Katılımcı Ayarlar & Acil Konum Paneli (Düz ScrollView — Keşfet gibi akıcı) */}
        {guestSettingsOpen && (
          <View style={styles.fullPanelOverlay}>
            <View style={styles.fullPanelHeader}>
              <TouchableOpacity style={styles.headerBtn} onPress={() => setGuestSettingsOpen(false)}>
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.headerTitle, { flex: 1 }]}>Dinleme Ayarları</Text>
              <TouchableOpacity style={styles.headerBtn} onPress={() => setGuestSettingsOpen(false)}>
                <Ionicons name="close" size={18} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ flex: 1 }}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: 12, paddingBottom: 64 }}
            >
              <View style={styles.guestSetGroup}>
                <Text style={styles.guestSetGroupLabel}>SES VE DİNLEME</Text>

                <View style={styles.guestSetRow}>
                  <Ionicons name={speakerMode ? 'volume-high-outline' : 'headset-outline'} size={21} color={colors.text} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.guestSetTitle}>Hoparlör Modu</Text>
                    <Text style={styles.guestSetSub}>
                      {speakerMode ? 'Ses telefon hoparlöründen veriliyor' : 'Kulaklık / ahize modu aktif'}
                    </Text>
                  </View>
                  <FlatSwitch value={speakerMode} onValueChange={handleToggleSpeakerMode} activeColor="#15804E" />
                </View>

                <View style={styles.guestSetRow}>
                  <Ionicons name="camera-outline" size={21} color={colors.text} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.guestSetTitle}>Arka Plan / Kamera Dinleme</Text>
                    <Text style={styles.guestSetSub}>Fotoğraf çekerken veya ekran kilitliyken ses devam eder</Text>
                  </View>
                  <FlatSwitch value={backgroundMode} onValueChange={handleToggleBackgroundMode} activeColor="#15804E" />
                </View>

                <View style={styles.guestSetRow}>
                  <Ionicons name="megaphone-outline" size={21} color={colors.text} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.guestSetTitle}>Kalabalık / Yüksek Ses</Text>
                    <Text style={styles.guestSetSub}>Gürültülü alanlarda rehber sesini ön planda tutar</Text>
                  </View>
                  <FlatSwitch value={loudMode} onValueChange={handleToggleLoudMode} activeColor={COLORS.primary} />
                </View>

                <View style={styles.guestSetRow}>
                  <Ionicons name="notifications-outline" size={21} color={colors.text} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.guestSetTitle}>Toplanma Sayacı Titreşimi</Text>
                    <Text style={styles.guestSetSub}>Serbest zaman süresi dolduğunda titreşimle uyarır</Text>
                  </View>
                  <FlatSwitch value={timerVibration} onValueChange={setTimerVibration} activeColor="#15804E" />
                </View>

                <View style={styles.guestSetRow}>
                  <Ionicons name="flash-outline" size={21} color={colors.text} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.guestSetTitle}>Sohbet Hızlı Kısayolları</Text>
                    <Text style={styles.guestSetSub}>Sohbette tek dokunuşlu hazır mesaj çubuğunu göster</Text>
                  </View>
                  <FlatSwitch
                    value={quickRepliesEnabled}
                    onValueChange={(val) => {
                      setQuickRepliesEnabled(val);
                      setStoredItem('dp_guest_quick_replies', val);
                    }}
                    activeColor="#15804E"
                  />
                </View>

                <View style={styles.guestSetRow}>
                  <Ionicons name="chatbox-ellipses-outline" size={21} color={colors.text} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.guestSetTitle}>Canlı Altyazı (Erişilebilirlik)</Text>
                    <Text style={styles.guestSetSub}>Rehberin konuşmalarını ekranda anlık metin olarak gösterir</Text>
                  </View>
                  <FlatSwitch value={subtitlesEnabled} onValueChange={setSubtitlesEnabled} activeColor="#15804E" />
                </View>

                {subtitlesEnabled && (
                  <View style={{ flexDirection: 'row', gap: 8, paddingLeft: 33 }}>
                    {[
                      { k: 'tr', label: 'Türkçe' },
                      { k: 'en', label: 'English' },
                    ].map((l) => (
                      <TouchableOpacity
                        key={l.k}
                        style={[
                          styles.subLangPill,
                          subtitleLang === l.k && styles.subLangPillActive,
                        ]}
                        onPress={() => setSubtitleLang(l.k)}
                      >
                        <Text
                          style={[
                            styles.subLangText,
                            subtitleLang === l.k && { color: '#FFFFFF' },
                          ]}
                        >
                          {l.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              <View style={styles.guestSetGroup}>
                <Text style={styles.guestSetGroupLabel}>SABİT TUR BİLGİLERİ</Text>
                <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>{activeRoom.tur_adi}</Text>
                <Text style={{ fontSize: 12.5, color: colors.textMuted, fontWeight: '600' }}>
                  Rehber: {activeRoom.rehber_adi} · Oda: {activeRoom.oda_kodu}
                </Text>
                {pinnedNotice ? (
                  <View style={[styles.guestPinnedBanner, { marginTop: 4 }]}>
                    <Ionicons name="pin" size={15} color="#1D4ED8" />
                    <Text style={styles.guestPinnedText}>{pinnedNotice}</Text>
                  </View>
                ) : null}
                {activeRoom.is_local && !wifiKeepDismissed ? (
            <Animated.View
              {...wifiKeepResponder.panHandlers}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                backgroundColor: '#EFF6FF',
                borderWidth: 1,
                borderColor: '#BFDBFE',
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 10,
                transform: [{ translateX: wifiKeepDrag }],
              }}
            >
              <Ionicons name="wifi" size={16} color="#1D4ED8" />
              <Text style={{ flex: 1, fontSize: 12.5, fontWeight: '600', color: '#1E3A8A', lineHeight: 17 }}>
                Çevrimdışı dinleme aktif — sesin kesilmemesi için bu Wi-Fi ağından ayrılmayın.
              </Text>
              <TouchableOpacity
                onPress={() => setWifiKeepDismissed(true)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={17} color="#1D4ED8" />
              </TouchableOpacity>
            </Animated.View>
          ) : null}
          {meetingTimer ? (
                  <View style={[styles.guestTimerBanner, { marginTop: 2 }]}>
                    <Ionicons name="timer-outline" size={15} color="#B45309" />
                    <Text style={styles.guestTimerText}>
                      {meetingTimer.label}: {formatClock(timerRemainingSec)} kaldı
                    </Text>
                  </View>
                ) : null}
              </View>

              {activeRoom.rehber_telefon ? (
                <View style={styles.guestSetGroup}>
                  <Text style={styles.guestSetGroupLabel}>REHBERE HIZLI ULAŞ</Text>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TouchableOpacity
                      style={[styles.quickContactBtn, { backgroundColor: colors.surface, flex: 1 }]}
                      activeOpacity={0.85}
                      onPress={() => {
                        const tel = String(activeRoom.rehber_telefon).replace(/\s+/g, '');
                        Linking.openURL(`tel:${tel}`).catch(() => {});
                      }}
                    >
                      <Ionicons name="call-outline" size={17} color={colors.text} />
                      <Text style={styles.quickContactText}>Rehberi Ara</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.quickContactBtn, { backgroundColor: '#E8F7EF', borderColor: '#BBF7D0', borderWidth: 1, flex: 1 }]}
                      activeOpacity={0.85}
                      onPress={() => {
                        let digits = String(activeRoom.rehber_telefon).replace(/\D/g, '');
                        if (digits.startsWith('0')) digits = '90' + digits.slice(1);
                        else if (digits.length === 10) digits = '90' + digits;
                        Linking.openURL(`https://wa.me/${digits}`).catch(() => {});
                      }}
                    >
                      <Ionicons name="logo-whatsapp" size={17} color="#15804E" />
                      <Text style={[styles.quickContactText, { color: '#15804E' }]}>WhatsApp</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}

              <TouchableOpacity
                style={styles.guestSetCard}
                activeOpacity={0.85}
                onPress={() => {
                  setGuestSettingsOpen(false);
                  setGuestProgramOpen(true);
                }}
              >
                <Ionicons name="map-outline" size={22} color={COLORS.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.guestSetTitle}>Tur Programı / Duraklar</Text>
                  <Text style={styles.guestSetSub}>Katıldığınız turun günlük gezi akışını görün</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
              </TouchableOpacity>

              {onOpenVouchers && (
                <TouchableOpacity
                  style={styles.guestSetCard}
                  activeOpacity={0.85}
                  onPress={() => {
                    setGuestSettingsOpen(false);
                    onOpenVouchers();
                  }}
                >
                  <Ionicons name="ticket-outline" size={22} color={colors.text} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.guestSetTitle}>Seyahat Voucher'ım / Biletlerim</Text>
                    <Text style={styles.guestSetSub}>Ses kesilmeden rezervasyon voucher'ınızı açın</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                </TouchableOpacity>
              )}

              {isLive && (
                <TouchableOpacity
                  style={[styles.guestSetCard, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}
                  activeOpacity={0.85}
                  disabled={lostSending}
                  onPress={handleSendLostLocation}
                >
                  <Ionicons name="warning-outline" size={22} color="#B91C1C" />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.guestSetTitle, { color: '#991B1B' }]}>Gruptan Koptum / Konumumu İlet</Text>
                    <Text style={[styles.guestSetSub, { color: '#B91C1C' }]}>
                      Güncel konumunuzu anlık olarak rehbere gönderir
                    </Text>
                  </View>
                  {lostSending ? (
                    <ActivityIndicator size="small" color="#B91C1C" />
                  ) : (
                    <Ionicons name="send" size={18} color="#B91C1C" />
                  )}
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>
        )}

        {/* Katılımcı Tur Programı Paneli (Düz ScrollView) */}
        {guestProgramOpen && (
          <View style={styles.fullPanelOverlay}>
            <View style={styles.fullPanelHeader}>
              <TouchableOpacity style={styles.headerBtn} onPress={() => setGuestProgramOpen(false)}>
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.headerTitle, { flex: 1 }]}>Tur Programı</Text>
              <TouchableOpacity style={styles.headerBtn} onPress={() => setGuestProgramOpen(false)}>
                <Ionicons name="close" size={18} color={colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView
              style={{ flex: 1 }}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 48, gap: 8 }}
            >
              <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text, marginBottom: 6 }}>
                {activeRoom.tur_adi}
              </Text>
              {(activeRoom.program || 'Bu tur için detaylı program metni bulunmuyor.')
                .split(/\n+/)
                .map((s) => s.trim())
                .filter(Boolean)
                .map((item, idx) => {
                  const isHeading = /^(TUR HAKKINDA|\d+\.\s*GÜN|[A-ZÇĞİÖŞÜ\s]{5,40})$/i.test(item) && item.length <= 60;
                  return (
                    <Text
                      key={`gsp_${idx}`}
                      style={{
                        fontSize: isHeading ? 14.5 : 13.5,
                        fontWeight: isHeading ? '800' : '400',
                        color: isHeading ? '#141518' : '#334155',
                        lineHeight: 21,
                        marginTop: isHeading ? 6 : 0,
                      }}
                    >
                      {item}
                    </Text>
                  );
                })}
            </ScrollView>
          </View>
        )}
      </View>
    );
  }

  // ================= YAYIN SONA ERDİ (FLAT UI ÖZET & PUANLAMA) =================
  if (endedSummary) {
    const submitRating = async () => {
      if (ratingStars < 1 || ratingSending || ratingSent) return;
      setRatingSending(true);
      const payload = {
        atama_id: endedSummary.atama_id,
        oda_kodu: endedSummary.oda_kodu,
        rehber_adi: endedSummary.rehber_adi,
        tur_adi: endedSummary.tur_adi,
        puan: ratingStars,
        yorum: ratingComment.trim(),
      };
      try {
        const res = await api.rateGuide(user?.token || '', payload);
        if (res?.ok) {
          setRatingQueued(false);
          setRatingSent(true);
          setRatingSending(false);
          return;
        }
      } catch {}
      await addPendingRating({ ...payload, token: user?.token || '' });
      setRatingQueued(true);
      setRatingSent(true);
      setRatingSending(false);
    };

    return (
      <View style={styles.root}>
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => {
              setEndedSummary(null);
              setInputVal('');
              setMethod(null);
              onBack && onBack();
            }}
          >
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Canlı Yayın</Text>
          <View style={{ width: 38 }} />
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 32 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.endedHeroCard}>
              <View style={styles.endedIconWrap}>
                <Ionicons name="checkmark-circle" size={34} color={COLORS.primary} />
              </View>
              <Text style={styles.endedHeroTitle}>Canlı Yayın Sona Erdi</Text>
              <Text style={styles.endedHeroSub}>
                Rehberiniz oturumu sonlandırdı. Katılımınız için teşekkür ederiz.
              </Text>
              <View style={styles.endedMetaBox}>
                <Text style={styles.endedMetaTour} numberOfLines={2}>
                  {endedSummary.tur_adi}
                </Text>
                <Text style={styles.endedMetaGuide}>
                  Rehber: {endedSummary.rehber_adi} · {endedSummary.grup_adi}
                </Text>
              </View>
            </View>

            <View style={styles.endedRateCard}>
              <Text style={styles.endedRateTitle}>Rehberinizi Değerlendirin</Text>
              <Text style={styles.endedRateSub}>
                Yayın ses kalitesi ve rehber anlatımı nasıldı?
              </Text>

              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity
                    key={star}
                    disabled={ratingSent}
                    activeOpacity={0.75}
                    onPress={() => setRatingStars(star)}
                    style={styles.starBtn}
                  >
                    <Ionicons
                      name={star <= ratingStars ? 'star' : 'star-outline'}
                      size={32}
                      color={star <= ratingStars ? '#F59E0B' : '#CBD5E1'}
                    />
                  </TouchableOpacity>
                ))}
              </View>

              {!ratingSent ? (
                <>
                  <TextInput
                    style={styles.rateCommentInput}
                    value={ratingComment}
                    onChangeText={setRatingComment}
                    placeholder="Kısa bir yorum ekleyin (isteğe bağlı)..."
                    placeholderTextColor={colors.textMuted}
                    multiline
                    maxLength={240}
                  />
                  <TouchableOpacity
                    style={[
                      styles.primaryBtn,
                      (ratingStars < 1 || ratingSending) && { opacity: 0.5 },
                    ]}
                    disabled={ratingStars < 1 || ratingSending}
                    activeOpacity={0.86}
                    onPress={submitRating}
                  >
                    {ratingSending ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Değerlendirmeyi Gönder</Text>
                    )}
                  </TouchableOpacity>
                </>
              ) : (
                <View style={styles.rateThanksBox}>
                  <Ionicons name="checkmark-circle" size={18} color="#15804E" />
                  <Text style={styles.rateThanksText}>
                    {ratingQueued
                      ? 'Değerlendirmeniz alındı! İnternet bağlantınız geldiğinde otomatik kaydedilecektir.'
                      : 'Teşekkürler, değerlendirmeniz kaydedildi!'}
                  </Text>
                </View>
              )}
            </View>

            <View style={{ gap: 10 }}>
              <TouchableOpacity
                style={styles.primaryBtn}
                activeOpacity={0.86}
                onPress={() => {
                  setEndedSummary(null);
                  setInputVal('');
                  setErrorMsg('');
                  setMethod(null);
                }}
              >
                <Ionicons name="keypad-outline" size={18} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Yeni Odaya Katıl</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.flatBtn}
                activeOpacity={0.86}
                onPress={() => {
                  setEndedSummary(null);
                  setInputVal('');
                  setErrorMsg('');
                  setMethod(null);
                  onBack && onBack();
                }}
              >
                <Ionicons name="home-outline" size={18} color={colors.text} />
                <Text style={styles.flatBtnText}>Ana Sayfaya Dön</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    );
  }

  // ================= KATILIM YÖNTEMİ & GİRİŞ =================
  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.headerBtn}
          activeOpacity={0.7}
          onPress={() => {
            setErrorMsg('');
            setOfflineSuggest(false);
            setScannedWifiInfo(null);
            if (method) setMethod(null);
            else if (onBack) onBack();
          }}
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {method === 'code'
            ? 'Oda Kodu ile Katıl'
            : method === 'nearby'
            ? 'Yakındaki Rehberler'
            : method === 'key'
            ? 'Yedek Anahtar'
            : 'Canlı Dinleme'}
        </Text>
        <View style={styles.headerBtn} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollBody,
          ((method === 'code' || method === 'key') || (!method && !isAuthed)) && { flexGrow: 1, justifyContent: 'center' },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {sessionEndedNotice ? (
          <View style={styles.endedNoticeBanner}>
            <Ionicons name="radio-outline" size={18} color={COLORS.primary} />
            <Text style={styles.endedNoticeText}>{sessionEndedNotice}</Text>
            <TouchableOpacity onPress={() => setSessionEndedNotice('')}>
              <Ionicons name="close" size={18} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        ) : null}
        {!method && (
          <View style={styles.sectionStack}>
            {!isAuthed ? (
              <View style={{ alignItems: 'center', paddingVertical: 8, marginBottom: 6, gap: 8 }}>
                <Image
                  source={{ uri: LOGO_URL }}
                  style={{ width: 230, height: 68, marginBottom: 8 }}
                  resizeMode="contain"
                />
                <Text style={styles.heroTitle}>Nasıl katılmak istersiniz?</Text>
                <Text style={styles.heroSub}>
                  Rehberinizin sesini kulaklığınızla canlı dinlemek için bağlantı yöntemini seçin.
                </Text>
              </View>
            ) : (
              <View style={styles.heroIntro}>
                <View style={styles.heroIconBox}>
                  <Ionicons name="headset-outline" size={26} color={colors.text} />
                </View>
                <Text style={styles.heroTitle}>Yayına nasıl katılmak istersiniz?</Text>
                <Text style={styles.heroSub}>
                  Rehberinizin paylaştığı 4 haneli oda kodunu girerek veya yakındaki odalardan seçerek canlı dinlemeye bağlanın.
                </Text>
              </View>
            )}

            {isAuthed && lastRoom?.oda_kodu ? (
              <TouchableOpacity
                style={styles.lastRoomCard}
                activeOpacity={0.86}
                onPress={() => joinWithCode(lastRoom.oda_kodu)}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.lastRoomBadge}>SON KATILDIĞINIZ ODA · {lastRoom.oda_kodu}</Text>
                  <Text style={styles.lastRoomTitle} numberOfLines={1}>{lastRoom.tur_adi}</Text>
                  <Text style={styles.lastRoomSub}>Rehber: {lastRoom.rehber_adi}</Text>
                </View>
                <View style={styles.lastRoomBtn}>
                  <Text style={styles.lastRoomBtnText}>Tekrar Bağlan →</Text>
                </View>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={styles.primaryBtn}
              activeOpacity={0.86}
              onPress={() => handlePickMethod('code')}
            >
              <Ionicons name="keypad-outline" size={18} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Oda Kodu ile Katıl →</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.flatBtn}
              activeOpacity={0.84}
              onPress={openQrScanner}
            >
              <Ionicons name="qr-code-outline" size={18} color={colors.text} />
              <Text style={styles.flatBtnText}>QR Kod ile Katıl</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.flatBtn}
              activeOpacity={0.84}
              onPress={() => handlePickMethod('nearby')}
            >
              <Ionicons name="wifi-outline" size={18} color={colors.text} />
              <Text style={styles.flatBtnText}>Yakındakileri Bul (Wi-Fi)</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.flatBtn}
              activeOpacity={0.84}
              onPress={() => handlePickMethod('key')}
            >
              <Ionicons name="key-outline" size={18} color={colors.text} />
              <Text style={styles.flatBtnText}>Yedek Anahtar Kullan</Text>
            </TouchableOpacity>
          </View>
        )}

        {(method === 'code' || method === 'key') && (
          <View style={styles.sectionStack}>
            <View style={styles.entryCard}>
              <Text style={[styles.entryTitle, { textAlign: 'center' }]}>
                {method === 'code' ? '4 Haneli Oda Kodunu Girin' : '4 Haneli Yedek Anahtarı Girin'}
              </Text>
              <Text style={[styles.entrySub, { textAlign: 'center', marginBottom: 16 }]}>
                {method === 'code'
                  ? 'Rehberinizin paylaştığı 4 haneli kodu yazın.'
                  : 'Rehberinizin verdiği 4 haneli yedek anahtarı yazın.'}
              </Text>

              <TouchableOpacity
                activeOpacity={1}
                onPress={() => pinInputRef.current?.focus()}
                style={{
                  position: 'relative',
                  flexDirection: 'row',
                  justifyContent: 'center',
                  gap: 10,
                  marginBottom: 14,
                }}
              >
                <TextInput
                  ref={pinInputRef}
                  value={inputVal.replace(/\D/g, '').slice(0, 4)}
                  onChangeText={(t) => {
                    setErrorMsg('');
                    setOfflineSuggest(false);
                    setInputVal(t.replace(/\D/g, '').slice(0, 4));
                  }}
                  keyboardType="number-pad"
                  maxLength={4}
                  autoFocus
                  caretHidden
                  style={{
                    position: 'absolute',
                    width: '100%',
                    height: '100%',
                    opacity: 0.01,
                    zIndex: 2,
                  }}
                />
                {[0, 1, 2, 3].map((idx) => {
                  const cleanDigits = inputVal.replace(/\D/g, '').slice(0, 4);
                  const ch = cleanDigits[idx] || '';
                  const isActive = cleanDigits.length === idx;
                  return (
                    <View
                      key={idx}
                      style={{
                        width: 56,
                        height: 60,
                        borderRadius: 14,
                        backgroundColor: ch ? '#FFFFFF' : '#F8FAFC',
                        borderWidth: 1.5,
                        borderColor: isActive ? COLORS.primary : ch ? '#0F172A' : '#E2E8F0',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text }}>
                        {ch}
                      </Text>
                    </View>
                  );
                })}
              </TouchableOpacity>

              {errorMsg ? (
                <View style={{ gap: 8 }}>
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle-outline" size={16} color="#DC2626" />
                    <Text style={styles.errorText}>{errorMsg}</Text>
                  </View>
                  {offlineSuggest && (
                    <>
                      <TouchableOpacity
                        style={styles.primaryBtn}
                        activeOpacity={0.85}
                        onPress={() => {
                          setErrorMsg('');
                          setOfflineSuggest(false);
                          setMethod('nearby');
                        }}
                      >
                        <Ionicons name="wifi-outline" size={18} color="#FFFFFF" />
                        <Text style={styles.primaryBtnText}>Yakındakileri Bul (Wi-Fi)'a Geç →</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ alignSelf: 'center', paddingVertical: 6 }}
                        activeOpacity={0.75}
                        onPress={() => {
                          setErrorMsg('');
                          setOfflineSuggest(false);
                          setInputVal('');
                          setTimeout(() => pinInputRef.current?.focus(), 50);
                        }}
                      >
                        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textMuted }}>Farklı kod dene</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              ) : null}

              {!offlineSuggest && (
                <>
                  <TouchableOpacity
                    style={[styles.primaryBtn, loading && { opacity: 0.7 }]}
                    disabled={loading}
                    activeOpacity={0.86}
                    onPress={() => joinWithCode(inputVal)}
                  >
                    {loading ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Yayına Bağlan →</Text>
                    )}
                  </TouchableOpacity>

                  {method === 'code' && (
                    <TouchableOpacity
                      style={styles.flatBtn}
                      activeOpacity={0.84}
                      onPress={openQrScanner}
                    >
                      <Ionicons name="qr-code-outline" size={18} color={colors.text} />
                      <Text style={styles.flatBtnText}>Kamera ile QR Kod Okut</Text>
                    </TouchableOpacity>
                  )}
                </>
              )}
            </View>
          </View>
        )}

        {method === 'nearby' && (
          <View style={styles.sectionStack}>
            {scannedWifiInfo && (
              <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 16, gap: 12, shadowColor: '#0F172A', shadowOpacity: 0.04, shadowRadius: 8, elevation: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: isDark ? 'rgba(225,29,72,0.14)' : '#FFF1F2', alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="wifi" size={18} color={COLORS.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>
                      Rehber Wi-Fi Bilgileri
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 1 }}>
                      Önce bu ağa bağlanın, ardından Yenile'ye dokunun
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setScannedWifiInfo(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Ionicons name="close" size={18} color="#94A3B8" />
                  </TouchableOpacity>
                </View>

                <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: colors.textMuted }}>Ağ Adı</Text>
                    <Text style={{ fontSize: 13.5, fontWeight: '800', color: colors.text, flexShrink: 1 }} numberOfLines={1}>
                      {scannedWifiInfo.ssid || 'Rehber Wi-Fi'}
                    </Text>
                  </View>
                  {scannedWifiInfo.password ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.textMuted }}>Şifre</Text>
                        <Text style={{ fontSize: 13.5, fontWeight: '800', color: colors.text, marginTop: 1 }} selectable>
                          {scannedWifiInfo.password}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: copiedWifiPass ? '#DCFCE7' : '#FFFFFF', borderWidth: 1, borderColor: copiedWifiPass ? '#86EFAC' : '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}
                        activeOpacity={0.8}
                        onPress={async () => {
                          await copyToClipboard(scannedWifiInfo.password);
                          setCopiedWifiPass(true);
                          setTimeout(() => setCopiedWifiPass(false), 2000);
                        }}
                      >
                        <Ionicons name={copiedWifiPass ? 'checkmark-circle' : 'copy-outline'} size={14} color={copiedWifiPass ? '#15803D' : '#141518'} />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: copiedWifiPass ? '#15803D' : '#141518' }}>
                          {copiedWifiPass ? 'Kopyalandı' : 'Kopyala'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, { height: 44 }]}
                  activeOpacity={0.85}
                  onPress={() => {
                    if (Platform.OS === 'android') {
                      Linking.sendIntent('android.settings.WIFI_SETTINGS').catch(() => Linking.openSettings().catch(() => {}));
                    } else {
                      Linking.openSettings().catch(() => {});
                    }
                  }}
                >
                  <Ionicons name="settings-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Wi-Fi Ayarlarını Aç</Text>
                </TouchableOpacity>
              </View>
            )}
            <View style={styles.rowBetween}>
              <Text style={styles.listHeading}>Çevrenizdeki Rehberler</Text>
              <TouchableOpacity onPress={loadNearby}>
                <Text style={styles.refreshLink}>Yenile</Text>
              </TouchableOpacity>
            </View>
            {connectedWifiSsid ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 }}>
                <Ionicons name="wifi" size={15} color="#0284C7" />
                <Text style={{ fontSize: 12.5, fontWeight: '600', color: '#334155', flex: 1 }}>
                  Şu an <Text style={{ fontWeight: '800', color: colors.text }}>"{connectedWifiSsid}"</Text> ağına bağlısınız.
                </Text>
              </View>
            ) : null}

            {nearbyLoading ? (
              <View style={styles.emptyBox}>
                <ActivityIndicator color={COLORS.primary} />
                <Text style={styles.entrySub}>Yakındaki rehberler aranıyor...</Text>
              </View>
            ) : nearbyList.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="wifi-outline" size={28} color="#94A3B8" />
                <Text style={styles.entryTitle}>Yakında rehber yayını bulunamadı</Text>
                <Text style={styles.entrySub}>
                  QR okutabilir veya rehberinizin söylediği Wi-Fi ağına Wi-Fi Ayarları'ndan bağlanıp Tekrar Tara'ya basabilirsiniz.
                </Text>
                {Platform.OS !== 'web' && !scannedWifiInfo && (
                  <TouchableOpacity
                    style={[styles.primaryBtn, { width: '100%', height: 44, marginTop: 6 }]}
                    activeOpacity={0.85}
                    onPress={openQrScanner}
                  >
                    <Ionicons name="qr-code-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Wi-Fi QR Kodunu Okut</Text>
                  </TouchableOpacity>
                )}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, width: '100%' }}>
                  {Platform.OS !== 'web' && (
                    <TouchableOpacity
                      style={[styles.flatBtn, { flex: 1, backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}
                      activeOpacity={0.85}
                      onPress={() => {
                        if (Platform.OS === 'android') {
                          Linking.sendIntent('android.settings.WIFI_SETTINGS').catch(() => Linking.openSettings());
                        } else {
                          Linking.openSettings();
                        }
                      }}
                    >
                      <Ionicons name="settings-outline" size={16} color="#1D4ED8" />
                      <Text style={[styles.flatBtnText, { color: '#1D4ED8', fontSize: 13 }]}>Wi-Fi Ayarları</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[styles.flatBtn, { flex: 1 }]}
                    activeOpacity={0.85}
                    onPress={loadNearby}
                  >
                    <Ionicons name="refresh-outline" size={16} color={colors.text} />
                    <Text style={[styles.flatBtnText, { fontSize: 13 }]}>Tekrar Tara</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {nearbyList.map((r) => (
                  r.is_break ? (
                    <View
                      key={r.atama_id}
                      style={[styles.nearbyCard, { backgroundColor: isDark ? 'rgba(245,158,11,0.14)' : '#FFFBEB', borderColor: '#FDE68A' }]}
                    >
                      <View style={{ flex: 1, gap: 4 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <View style={[styles.badge, { backgroundColor: '#FEF3C7' }]}>
                            <View style={[styles.dot, { backgroundColor: '#D97706' }]} />
                            <Text style={[styles.badgeText, { color: '#92400E' }]}>Rehber Molada</Text>
                          </View>
                        </View>
                        <Text style={styles.nearbyTitle} numberOfLines={1}>Yayın geçici olarak duraklatıldı</Text>
                        <Text style={styles.metaSmall}>Rehber yayını tekrar başlattığında Yenile'ye dokunun.</Text>
                      </View>
                    </View>
                  ) : (
                    <TouchableOpacity
                      key={r.atama_id}
                      style={styles.nearbyCard}
                      activeOpacity={0.85}
                      onPress={() => (r.is_local ? joinLocalRoom(r) : joinWithCode(r.oda_kodu))}
                    >
                      <View style={{ flex: 1, gap: 4 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <View style={[styles.badge, r.is_live ? styles.badgeLive : styles.badgeWait]}>
                            <View style={[styles.dot, r.is_live ? styles.dotLive : styles.dotWait]} />
                            <Text style={[styles.badgeText, r.is_live ? styles.badgeTextLive : styles.badgeTextWait]}>
                              {r.is_live ? 'Canlı Yayında' : 'Hazır'}
                            </Text>
                          </View>
                          <Text style={styles.metaSmall}>{r.oda_kodu}</Text>
                        </View>
                        <Text style={styles.nearbyTitle} numberOfLines={1}>{r.tur_adi}</Text>
                        <Text style={styles.metaSmall}>{r.rehber_adi} · {r.grup_adi}</Text>
                      </View>
                      <Text style={styles.joinLink}>Katıl →</Text>
                    </TouchableOpacity>
                  )
                ))}
              </View>
            )}

            {errorMsg ? (
              <View style={[styles.errorBox, { marginTop: 14 }]}>
                <Ionicons name="alert-circle-outline" size={17} color="#B91C1C" style={{ marginTop: 1 }} />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            ) : null}

            {/* Ayrı Bluetooth Oda Arama Butonu */}
            {isBleSupported() ? (
              <TouchableOpacity
                style={{
                  marginTop: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: bleScanning ? '#EFF6FF' : '#F8FAFC',
                  borderWidth: 1,
                  borderColor: bleScanning ? '#93C5FD' : '#E2E8F0',
                }}
                activeOpacity={0.82}
                disabled={bleScanning}
                onPress={scanByBluetooth}
              >
                <Ionicons name="bluetooth-outline" size={17} color={bleScanning ? '#1D4ED8' : '#141518'} />
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: bleScanning ? '#1D4ED8' : '#141518' }}>
                  {bleScanning ? 'Bluetooth Taranıyor...' : 'Bluetooth ile Yakındaki Odayı Ara'}
                </Text>
              </TouchableOpacity>
            ) : null}

            {/* Manuel Adres (IP) ile Bağlan — B Planı */}
            <View style={{ marginTop: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="globe-outline" size={16} color={colors.textMuted} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>Adresle Bağlan (Rehber IP)</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TextInput
                  style={{ flex: 1, height: 42, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, fontSize: 13.5, color: colors.text }}
                  placeholder="Örn: 192.168.43.1"
                  placeholderTextColor={colors.textMuted}
                  value={manualIp}
                  onChangeText={setManualIp}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
                  returnKeyType="go"
                  onSubmitEditing={joinByManualIp}
                />
                <TouchableOpacity
                  style={{ height: 42, paddingHorizontal: 18, borderRadius: 10, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' }}
                  activeOpacity={0.85}
                  onPress={joinByManualIp}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13.5 }}>Katıl</Text>
                </TouchableOpacity>
              </View>
              <Text style={{ fontSize: 11.5, color: colors.textMuted, lineHeight: 16 }}>
                Otomatik tarama rehberi bulamazsa aynı Wi-Fi ağındaki rehberin IP adresini yazarak doğrudan bağlanabilirsiniz.
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={qrScannerOpen}
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setQrScannerOpen(false)}
      >
        <View style={styles.qrModalRoot}>
          {Platform.OS !== 'web' && (
            <CameraView
              style={StyleSheet.absoluteFillObject}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={qrScanned ? undefined : handleBarCodeScanned}
            />
          )}
          <View style={styles.qrOverlay}>
            <View style={styles.qrTopBar}>
              <TouchableOpacity
                style={styles.qrCloseBtn}
                onPress={() => setQrScannerOpen(false)}
              >
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
              <Text style={styles.qrTopTitle}>QR Kod Okut</Text>
              <View style={{ width: 40 }} />
            </View>

            <View style={styles.qrFrameWrap}>
              <View style={styles.qrFrameBox} />
            </View>

            <View style={styles.qrBottomHint}>
              <Ionicons name="qr-code-outline" size={18} color="#FFFFFF" />
              <Text style={styles.qrBottomHintText}>
                Rehberinizin gösterdiği oda QR kodunu çerçeveye tutun
              </Text>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (colors, isDark) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.card },
  topBar: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '700', color: colors.text, letterSpacing: -0.2 },
  codeChip: { backgroundColor: '#FDECEF', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  codeChipText: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  scrollBody: { padding: 20, gap: 14, paddingBottom: 32 },
  sectionStack: { gap: 12 },
  heroIntro: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  heroIconBox: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  heroTitle: { fontSize: 18, fontWeight: '800', color: colors.text, textAlign: 'center' },
  heroSub: { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 19 },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '700' },
  flatBtn: {
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  flatBtnText: { color: colors.text, fontSize: 14.5, fontWeight: '700' },
  entryCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
  entryTitle: { fontSize: 16.5, fontWeight: '800', color: colors.text },
  entrySub: { fontSize: 12.5, color: colors.textMuted, lineHeight: 18 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    outlineStyle: 'none',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 10,
  },
  errorText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: '#DC2626' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  listHeading: { fontSize: 14, fontWeight: '800', color: colors.text },
  refreshLink: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  emptyBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 26,
    alignItems: 'center',
    gap: 8,
  },
  nearbyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 14,
  },
  nearbyTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  joinLink: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  statusCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 15,
    gap: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeLive: { backgroundColor: '#E8F7EF' },
  badgeWait: { backgroundColor: '#ECEFF3' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotLive: { backgroundColor: '#15804E' },
  dotWait: { backgroundColor: '#64748B' },
  badgeText: { fontSize: 11.5, fontWeight: '700' },
  badgeTextLive: { color: '#15804E' },
  badgeTextWait: { color: colors.textMuted },
  metaSmall: { fontSize: 12, color: colors.textMuted, fontWeight: '500' },
  roomTourTitle: { fontSize: 16, fontWeight: '800', color: colors.text, lineHeight: 22 },
  roomGuideSub: { fontSize: 12.5, color: colors.textMuted, fontWeight: '600' },
  playerCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingVertical: 26,
    paddingHorizontal: 18,
    alignItems: 'center',
    gap: 10,
  },
  listenOrbStage: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  listenPulseRing: {
    position: 'absolute',
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    borderColor: COLORS.primary,
    backgroundColor: 'rgba(200, 30, 50, 0.12)',
  },
  listenOrb: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listenOrbActive: { backgroundColor: COLORS.primary },
  listenOrbMuted: { backgroundColor: '#FEF3C7', borderWidth: 2, borderColor: '#FDE68A' },
  playerTitle: { fontSize: 16, fontWeight: '800', color: colors.text, textAlign: 'center' },
  playerSub: { fontSize: 12.5, color: colors.textMuted, textAlign: 'center', lineHeight: 18 },
  leaveBtn: {
    height: 50,
    borderRadius: 14,
    backgroundColor: '#FDECEF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  leaveBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  announceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  announceText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#92400E', lineHeight: 18 },
  handBtn: {
    height: 50,
    borderRadius: 14,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  handBtnActive: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  handBtnSpeaking: {
    backgroundColor: '#E8F7EF',
    borderWidth: 1,
    borderColor: '#BBEAD1',
  },
  handBtnText: { fontSize: 14, fontWeight: '700', color: colors.text },
  guestActionPair: {
    flexDirection: 'row',
    gap: 10,
  },
  chatUnreadBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatUnreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  endedNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FDECEF',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginBottom: 12,
  },
  endedNoticeText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
    lineHeight: 18,
  },
  netBannerWarn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  netBannerWarnText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#B45309' },
  netBannerOk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#E8F7EF',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  netBannerOkText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#15804E' },
  mutePillBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    height: 36,
    borderRadius: 999,
  },
  mutePillBtnActive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  mutePillText: { fontSize: 12.5, fontWeight: '700', color: colors.text },
  endedHeroCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  endedIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FDECEF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  endedHeroTitle: { fontSize: 18, fontWeight: '800', color: colors.text, textAlign: 'center' },
  endedHeroSub: { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 19 },
  endedMetaBox: {
    marginTop: 6,
    width: '100%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    gap: 4,
    alignItems: 'center',
  },
  endedMetaTour: { fontSize: 14, fontWeight: '800', color: colors.text, textAlign: 'center' },
  endedMetaGuide: { fontSize: 12, fontWeight: '600', color: colors.textMuted, textAlign: 'center' },
  endedRateCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 18,
    gap: 10,
  },
  endedRateTitle: { fontSize: 15.5, fontWeight: '800', color: colors.text, textAlign: 'center' },
  endedRateSub: { fontSize: 12.5, color: colors.textMuted, textAlign: 'center' },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  starBtn: { padding: 4 },
  rateCommentInput: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 74,
    textAlignVertical: 'top',
    fontSize: 13.5,
    color: colors.text,
  },
  rateThanksBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#E8F7EF',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  rateThanksText: { fontSize: 13, fontWeight: '700', color: '#15804E' },
  qrModalRoot: {
    flex: 1,
    backgroundColor: '#000000',
  },
  qrOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'android' ? 44 : 56,
    paddingBottom: 42,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  qrTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  qrCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(15,23,42,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrTopTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  qrFrameWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrFrameBox: {
    width: 240,
    height: 240,
    borderRadius: 22,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    backgroundColor: 'transparent',
  },
  qrBottomHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  qrBottomHintText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
  guestTimerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  guestTimerText: { flex: 1, fontSize: 13, fontWeight: '800', color: '#92400E' },
  guestPinnedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  guestPinnedText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#1E40AF' },
  fullPanelRoot: {
    flex: 1,
    backgroundColor: colors.card,
    paddingTop: Platform.OS === 'android' ? 38 : 50,
    paddingHorizontal: 18,
  },
  fullPanelOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
    backgroundColor: colors.card,
    paddingTop: 12,
    paddingHorizontal: 18,
  },
  fullPanelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 14,
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  guestSetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
  },
  guestSetTitle: { fontSize: 14.5, fontWeight: '700', color: colors.text },
  guestSetSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  guestTogglePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  guestTogglePillOn: { backgroundColor: '#15804E', borderColor: '#15804E' },
  guestToggleText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  guestSetGroup: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  guestSetGroupLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: colors.textMuted,
    letterSpacing: 0.4,
  },
  guestSetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 2,
  },
  quickContactBtn: {
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  quickContactText: { fontSize: 13.5, fontWeight: '700', color: colors.text },
  lastRoomCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 14,
  },
  lastRoomBadge: { fontSize: 10.5, fontWeight: '800', color: COLORS.primary, letterSpacing: 0.4 },
  lastRoomTitle: { fontSize: 14, fontWeight: '800', color: colors.text },
  lastRoomSub: { fontSize: 12, color: colors.textMuted },
  lastRoomBtn: {
    backgroundColor: '#FDECEF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  lastRoomBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  subLangPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  subLangPillActive: { backgroundColor: '#141518', borderColor: '#141518' },
  subLangText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  subtitleBar: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  subtitleHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  subtitleLangTag: { fontSize: 11, fontWeight: '700', color: '#94A3B8' },
  subtitleBody: { fontSize: 14, fontWeight: '600', color: '#FFFFFF', lineHeight: 20 },
});
