import React, { useState, useEffect, useRef , useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Pressable,
  TextInput,
  ScrollView,
  FlatList,
  Modal,
  PanResponder,
  StyleSheet,
  Image,
  Share,
  Animated,
  Easing,
  Platform,
  Alert,
  ActivityIndicator,
  Linking,
  BackHandler,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import { COLORS, SHADOWS , useTheme } from '../theme';
import { api, LOGO_URL } from '../api';
import { connectGuideAudio, setGuideMicMuted, disconnectRoom, sendRoomData } from '../livekitAudio';
import { getStoredItem, setStoredItem } from '../storage';
import OfflineQrCode from '../components/OfflineQrCode';
import RoomChatSheet from '../components/RoomChatSheet';
import FlatSwitch from '../components/FlatSwitch';
import { pickAndUploadChatPhoto } from '../utils/chatPhotoHelper';
import { addPendingEndTour, flushPendingEndTours } from '../utils/pendingEndTours';
import {
  isOfflineHostSupported,
  startLocalHotspot,
  stopLocalHotspot,
  openLocationSettings,
  startLocalGuideStream,
  getLocalHotspotInfo,
  getConnectedWifiSsid,
} from '../offlineAudio';
import { isBleSupported, startBleRoomBroadcast, stopBleRoomBroadcast } from '../bleDiscovery';

function shortRoomCode(raw) {
  const s = String(raw || '').trim();
  if (/^DP-\d{4}$/i.test(s)) return s.toUpperCase();
  return 'DP-' + Math.floor(1000 + Math.random() * 9000);
}

const DEFAULT_GUIDE_QUICK_TEMPLATES = [
  'Toplanıyoruz',
  'Otobüse geçiyoruz',
  'Serbest zaman bitti',
  'Buluşma noktasındayım',
];

export default function GuideAudioScreen({ user, selectedTour, resumeSession, initialStep, onLiveStateChange, onJoinRoom, onGuideLogin, onAuthSuccess, onGoSessions, onBack }) {
  const { isDark, colors } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [step, setStep] = useState(() => {
    if (resumeSession) return resumeSession.oda_kodu === 'HOTSPOT' ? 'broadcast_offline' : 'broadcast_online';
    return initialStep || (user?.isGuide ? 'mode' : 'online');
  });
  const [assignedTours, setAssignedTours] = useState([]);
  const [activeTour, setActiveTour] = useState(() =>
    resumeSession
      ? { atama_id: resumeSession.atama_id, baslik: resumeSession.baslik, grup_adi: resumeSession.grup_adi, oda_kodu: resumeSession.oda_kodu }
      : selectedTour || null
  );
  const [roomCode, setRoomCode] = useState(() =>
    resumeSession?.oda_kodu ? resumeSession.oda_kodu : shortRoomCode(selectedTour?.oda_kodu)
  );
  const roomCodeRef = useRef(roomCode);
  useEffect(() => {
    roomCodeRef.current = roomCode;
  }, [roomCode]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotStatus, setForgotStatus] = useState(null);
  const [isLive, setIsLive] = useState(Boolean(resumeSession));
  const [isMuted, setIsMuted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(resumeSession?.elapsed_sec || 0);
  const [activeSessionId, setActiveSessionId] = useState(resumeSession?.id || null);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [summaryData, setSummaryData] = useState(null);
  const [micBars, setMicBars] = useState([6, 8, 12, 8, 18, 12, 6, 10, 14, 18, 6, 10, 6, 9, 18, 11, 6]);
  const [liveListeners, setLiveListeners] = useState(resumeSession?.dinleyici || 0);
  const [micMode, setMicMode] = useState('continuous'); // 'continuous' | 'ptt'
  useEffect(() => {
    getStoredItem('dp_mic_mode').then((saved) => {
      if (saved === 'ptt' || saved === 'continuous') setMicMode(saved);
    });
  }, []);

  useEffect(() => {
    if (onLiveStateChange) onLiveStateChange(isLive);
  }, [isLive, onLiveStateChange]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (isLive) {
      activateKeepAwakeAsync('dp_guide_live').catch(() => {});
    } else {
      deactivateKeepAwake('dp_guide_live').catch(() => {});
    }
    return () => {
      deactivateKeepAwake('dp_guide_live').catch(() => {});
    };
  }, [isLive]);
  const [pttActive, setPttActive] = useState(false);
  const [roomParticipants, setRoomParticipants] = useState([]);
  const [handRequests, setHandRequests] = useState([]); // [{ identity, name }]
  const [listenersOpen, setListenersOpen] = useState(false);
  const [listenersViewMode, setListenersViewMode] = useState('grid'); // 'grid' | 'list'
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [announceText, setAnnounceText] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [unreadChat, setUnreadChat] = useState(0);
  const [chatLocked, setChatLocked] = useState(false);
  const [listenerSearch, setListenerSearch] = useState('');
  const [locationBusy, setLocationBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [programOpen, setProgramOpen] = useState(false);
  const [allowSpeakRequests, setAllowSpeakRequests] = useState(true);
  const [meetingTimer, setMeetingTimer] = useState(null);
  const [timerMins, setTimerMins] = useState(30);
  const [timerLabel, setTimerLabel] = useState('');
  const [timerRemainingSec, setTimerRemainingSec] = useState(0);
  const [pinnedNotice, setPinnedNotice] = useState('');
  const [pinnedDraft, setPinnedDraft] = useState('');
  const [lostAlert, setLostAlert] = useState(null);
  const [quickTemplates, setQuickTemplates] = useState(() =>
    DEFAULT_GUIDE_QUICK_TEMPLATES.map((text) => ({ text, enabled: true }))
  );
  const [templateDraft, setTemplateDraft] = useState('');
  const [quickRepliesEnabled, setQuickRepliesEnabled] = useState(true);
  const allowSpeakRequestsRef = useRef(true);
  const meetingTimerRef = useRef(null);
  const pinnedNoticeRef = useRef('');
  const wasMutedBeforeRecRef = useRef(false);

  useEffect(() => {
    Promise.all([
      getStoredItem('dp_guide_quick_templates_v2'),
      getStoredItem('dp_guide_custom_templates'),
    ]).then(([savedV2, legacyCustom]) => {
      if (Array.isArray(savedV2)) {
        const normalized = savedV2
          .filter((item) => item && typeof item.text === 'string' && item.text.trim())
          .map((item) => ({ text: item.text.trim(), enabled: item.enabled !== false }));
        setQuickTemplates(normalized);
      } else {
        const legacyArr = Array.isArray(legacyCustom)
          ? legacyCustom.map((t) => String(t || '').trim()).filter(Boolean)
          : [];
        const merged = [...legacyArr];
        DEFAULT_GUIDE_QUICK_TEMPLATES.forEach((d) => {
          if (!merged.includes(d)) merged.push(d);
        });
        const initialList = merged.map((text) => ({ text, enabled: true }));
        setQuickTemplates(initialList);
        setStoredItem('dp_guide_quick_templates_v2', initialList);
      }
    });
    getStoredItem('dp_guide_quick_replies').then((val) => {
      if (val === false) setQuickRepliesEnabled(false);
    });
  }, []);

  useEffect(() => {
    if (!settingsOpen && !programOpen) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (programOpen) {
        setProgramOpen(false);
        return true;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [settingsOpen, programOpen]);
  const [gKullanimOnay, setGKullanimOnay] = useState(false);
  const [gKvkkOnay, setGKvkkOnay] = useState(false);
  const [gTicariOnay, setGTicariOnay] = useState(false);
  const [gContractModal, setGContractModal] = useState(null); // 'kullanim' | 'kvkk' | 'ticari' | null
  const [gContractScrolled, setGContractScrolled] = useState(false);
  const [gContracts, setGContracts] = useState({ kullanim: '', kvkk: '', ticari_ileti: '', sirket_unvani: 'Düş Patikası Turizm' });

  useEffect(() => {
    api.contracts().then((res) => {
      if (res?.ok) {
        setGContracts({
          kullanim: res.kullanim || '',
          kvkk: res.kvkk || '',
          ticari_ileti: res.ticari_ileti || '',
          sirket_unvani: res.sirket_unvani || 'Düş Patikası Turizm',
        });
      }
    }).catch(() => {});
  }, []);
  const listenersDragY = useRef(new Animated.Value(0)).current;
  const listenersScrollYRef = useRef(0);
  const listenersPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) =>
        g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.15 && listenersScrollYRef.current <= 2,
      onMoveShouldSetPanResponderCapture: (_, g) =>
        g.dy > 10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2 && listenersScrollYRef.current <= 2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        if (g.dy > 0) listenersDragY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 45 || g.vy > 0.4) {
          Animated.timing(listenersDragY, {
            toValue: 420,
            duration: 150,
            useNativeDriver: true,
          }).start(() => {
            listenersDragY.setValue(0);
            setListenersOpen(false);
          });
        } else {
          Animated.spring(listenersDragY, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        }
      },
      onPanResponderTerminate: (_, g) => {
        if (g.dy > 45) {
          listenersDragY.setValue(0);
          setListenersOpen(false);
        } else {
          Animated.spring(listenersDragY, { toValue: 0, useNativeDriver: true }).start();
        }
      },
    })
  ).current;

  const listenersHeaderPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 3,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        if (g.dy > 0) listenersDragY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 45 || g.vy > 0.4) {
          Animated.timing(listenersDragY, {
            toValue: 420,
            duration: 150,
            useNativeDriver: true,
          }).start(() => {
            listenersDragY.setValue(0);
            setListenersOpen(false);
          });
        } else {
          Animated.spring(listenersDragY, { toValue: 0, useNativeDriver: true }).start();
        }
      },
      onPanResponderTerminate: (_, g) => {
        if (g.dy > 45) {
          listenersDragY.setValue(0);
          setListenersOpen(false);
        } else {
          Animated.spring(listenersDragY, { toValue: 0, useNativeDriver: true }).start();
        }
      },
    })
  ).current;
  const chatOpenRef = useRef(false);
  const chatMessagesRef = useRef([]);
  const chatLockedRef = useRef(false);
  const [leftToast, setLeftToast] = useState(null); // { text, type }
  const leftToastTimerRef = useRef(null);
  const [hotspotInfo, setHotspotInfo] = useState(null);
  const [bleSharing, setBleSharing] = useState(false); // { ssid, password, ip }
  const [hotspotError, setHotspotError] = useState(null); // { code, message }
  const [hotspotBusy, setHotspotBusy] = useState(false);
  const [connectedWifiSsid, setConnectedWifiSsid] = useState('');
  const lkRoomRef = useRef(null);
  const localStreamRef = useRef(null);
  const lkLevelRef = useRef(0);

  useEffect(() => {
    if (step === 'broadcast_offline' && !hotspotInfo) {
      getLocalHotspotInfo().then((info) => {
        if (info?.ssid) setHotspotInfo(info);
      }).catch(() => {});
      getConnectedWifiSsid().then(setConnectedWifiSsid).catch(() => {});
    }
  }, [step, hotspotInfo]);

  useEffect(() => {
    if (resumeSession) {
      setActiveTour({
        atama_id: resumeSession.atama_id,
        baslik: resumeSession.baslik,
        grup_adi: resumeSession.grup_adi,
        oda_kodu: resumeSession.oda_kodu,
      });
      setRoomCode(resumeSession.oda_kodu || 'DP-4829');
      setActiveSessionId(resumeSession.id);
      setElapsedSec(resumeSession.elapsed_sec || 0);
      setIsLive(true);
      setStep(resumeSession.oda_kodu === 'HOTSPOT' ? 'broadcast_offline' : 'broadcast_online');
    }
  }, [resumeSession]);

  const wave1 = useRef(new Animated.Value(0)).current;
  const lobbyWave = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (listenersOpen) {
      listenersDragY.setValue(0);
    }
  }, [listenersOpen, listenersDragY]);

  useEffect(() => {
    if (step !== 'broadcast_online' || isLive) {
      lobbyWave.setValue(0);
      return;
    }
    lobbyWave.setValue(0);
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(lobbyWave, {
          toValue: 1,
          duration: 2000,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(lobbyWave, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [step, isLive, lobbyWave]);

  const isMicActive = isLive && ((micMode === 'continuous' && !isMuted) || (micMode === 'ptt' && pttActive));

  useEffect(() => {
    if (!isMicActive) {
      wave1.setValue(0);
      return;
    }
    wave1.setValue(0);
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(wave1, {
          toValue: 1,
          duration: 1800,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(wave1, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [isMicActive, wave1]);

  useEffect(() => {
    if (selectedTour) {
      setActiveTour(selectedTour);
      setRoomCode(shortRoomCode(selectedTour.oda_kodu));
    }
  }, [selectedTour]);

  useEffect(() => {
    if (user?.isGuide) {
      (async () => {
        const pendingIds = await flushPendingEndTours(user?.token || '');
        const keepValid = (arr) =>
          Array.isArray(arr)
            ? arr.filter((t) => t.durum !== 'tamamlandi' && (!t.is_past || t.durum === 'aktif') && !pendingIds.includes(Number(t.atama_id)))
            : [];

        const cached = await getStoredItem('dp_guide_tours');
        const validCached = keepValid(cached);
        if (validCached.length > 0) {
          setAssignedTours(validCached);
          if (!selectedTour && !activeTour) {
            setActiveTour(validCached[0]);
            setRoomCode(shortRoomCode(validCached[0].oda_kodu));
          }
        }

        try {
          const res = await api.guideDashboard(user?.token || '', user?.email || '');
          if (res?.ok && Array.isArray(res.assigned_tours)) {
            const validTours = keepValid(res.assigned_tours);
            setAssignedTours(validTours);
            setStoredItem('dp_guide_tours', res.assigned_tours.filter((t) => !pendingIds.includes(Number(t.atama_id))));
            if (!selectedTour && !activeTour) {
              setActiveTour(validTours[0] || null);
              setRoomCode(validTours[0] ? shortRoomCode(validTours[0].oda_kodu) : '');
            }
          }
        } catch {}
      })();
    }
  }, [user?.isGuide, user?.token, user?.email]);

  useEffect(() => {
    if (!isLive) {
      setElapsedSec(0);
      return;
    }
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isLive]);

  // Lobi sırasında canlı dinleyici sayısını 4 sn'de bir senkronize et (yayındayken LiveKit anlık sayar)
  useEffect(() => {
    if (step !== 'broadcast_online' || !roomCode || isLive) return;
    let alive = true;
    const poll = async () => {
      try {
        const res = await api.roomStatus(roomCode);
        if (alive && res?.ok) {
          setLiveListeners(Number(res.dinleyici || 0));
        }
      } catch {}
    };
    poll();
    const iv = setInterval(poll, 4000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [isLive, step, roomCode]);

  // Canlı Yayın Ekolayzır Çubukları: Yalnızca rehber konuşurken oynar, susunca düz durur
  useEffect(() => {
    if (!isLive || isMuted) {
      setMicBars(Array(17).fill(5));
      return;
    }
    const iv = setInterval(() => {
      const lvl = lkLevelRef.current || 0;
      lkLevelRef.current = lvl * 0.72;
      if (lvl <= 0.015) {
        setMicBars(Array(17).fill(5));
        return;
      }
      const weights = [0.28, 0.42, 0.68, 0.48, 0.96, 0.64, 0.25, 0.56, 0.78, 1.0, 0.3, 0.62, 0.26, 0.52, 0.94, 0.6, 0.32];
      setMicBars(
        weights.map((w) => {
          const jitter = 0.75 + Math.random() * 0.5;
          return Math.round(5 + Math.min(1, lvl) * 31 * w * jitter);
        })
      );
    }, 110);
    return () => clearInterval(iv);
  }, [isLive, isMuted]);

  // Ekrandan çıkılırsa aktif LiveKit/yerel ses akışını kapat (Hotspot molada açık kalır; Wi-Fi'yi Kapat veya Turu Tamamla ile kapanır)
  useEffect(() => {
    return () => {
      if (lkRoomRef.current) {
        disconnectRoom(lkRoomRef.current);
        lkRoomRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.stop(false).catch(() => {});
        localStreamRef.current = null;
      }
    };
  }, []);

  const showLeftToast = (text, type = 'join') => {
    setLeftToast({ text, type });
    if (leftToastTimerRef.current) clearTimeout(leftToastTimerRef.current);
    leftToastTimerRef.current = setTimeout(() => {
      setLeftToast(null);
    }, 3400);
  };

  useEffect(() => {
    if (!meetingTimer?.endTs) {
      setTimerRemainingSec(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.floor((meetingTimer.endTs - Date.now()) / 1000));
      setTimerRemainingSec(diff);
      if (diff <= 0) {
        setMeetingTimer(null);
        meetingTimerRef.current = null;
      }
    };
    tick();
    const iv = setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [meetingTimer]);

  const guideCallbacks = {
    onListenerCount: (c) => setLiveListeners(c),
    onParticipantsChange: (list) => setRoomParticipants(list),
    onParticipantEvent: (ev) => {
      if (ev.type === 'joined') {
        showLeftToast(`${ev.name} katıldı`, 'join');
        if (ev.identity && lkRoomRef.current) {
          sendRoomData(
            lkRoomRef.current,
            {
              type: 'CHAT_HISTORY',
              messages: chatMessagesRef.current.slice(-30),
              chatLocked: chatLockedRef.current,
              allowSpeakRequests: allowSpeakRequestsRef.current,
              meetingTimer: meetingTimerRef.current,
              pinnedNotice: pinnedNoticeRef.current,
            },
            [ev.identity]
          );
        }
      } else {
        showLeftToast(`${ev.name} yayından çıktı`, 'leave');
      }
    },
    onLostGuestAlert: ({ name, lat, lng }) => {
      setLostAlert({ name: name || 'Bir katılımcı', lat, lng });
      showLeftToast(`${name || 'Bir katılımcı'} konum paylaştı!`, 'hand');
    },
    onHandRaise: ({ identity, name, raised }) => {
      setHandRequests((prev) => {
        const filtered = prev.filter((x) => x.identity !== identity);
        if (!raised) return filtered;
        showLeftToast(`${name} söz istiyor`, 'hand');
        return [...filtered, { identity, name }];
      });
    },
    onSpeakRelease: ({ identity }) => {
      if (identity) {
        handleGrantSpeak(identity, false);
      }
    },
    onChatMessage: (msg) => {
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        const next = [...prev, msg].slice(-80);
        chatMessagesRef.current = next;
        return next;
      });
      if (!chatOpenRef.current) {
        setUnreadChat((c) => c + 1);
      }
    },
    onConnectionState: (st) => {
      if (st === 'reconnecting') {
        showLeftToast('Bağlantı koptu, yeniden bağlanıyor...', 'hand');
      } else if (st === 'reconnected') {
        showLeftToast('Bağlantı yeniden sağlandı', 'join');
      }
    },
    onAudioLevel: (lvl) => {
      const scaled = lvl > 0.002 ? Math.min(1, Math.sqrt(lvl) * 2.2) : 0;
      lkLevelRef.current = Math.max(scaled, (lkLevelRef.current || 0) * 0.6);
    },
  };

  // Eğer resumeSession ile canlı moda dönüldüyse LiveKit'e otomatik bağlan
  useEffect(() => {
    if (resumeSession?.livekit_url && resumeSession?.livekit_token && !lkRoomRef.current && isLive) {
      getStoredItem('dp_guide_noise_filter')
        .then((nf) =>
          connectGuideAudio({
            url: resumeSession.livekit_url,
            token: resumeSession.livekit_token,
            noiseSuppression: nf !== 'off' && nf !== false && nf !== 'false',
            ...guideCallbacks,
          })
        )
        .then((r) => {
          lkRoomRef.current = r;
        })
        .catch(() => {});
    }
  }, [resumeSession?.id, isLive]);

  const formatTimer = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const [guideUser, setGuideUser] = useState(() => {
    if (user?.isGuide) return user;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const s = window.localStorage.getItem('dp_guide_user');
        return s ? JSON.parse(s) : null;
      }
    } catch {}
    return null;
  });

  useEffect(() => {
    if (user?.isGuide) {
      setGuideUser(user);
      return;
    }
    getStoredItem('dp_guide_user').then((s) => {
      if (s) setGuideUser(s);
    });
  }, [user]);

  const handleGuideForgot = async () => {
    if (!email.trim()) {
      setForgotStatus({ type: 'error', text: 'Lütfen kayıtlı rehber e-posta adresinizi giriniz.' });
      Alert.alert('Uyarı', 'Lütfen kayıtlı rehber e-posta adresinizi giriniz.');
      return;
    }
    setForgotLoading(true);
    setForgotStatus({ type: 'info', text: 'Lütfen bekleyiniz, gönderiliyor...' });
    try {
      const res = await api.forgotPassword(email.trim());
      const msg = res?.message || 'Şifre sıfırlama bağlantısı e-posta adresinize gönderildi. Bağlantı 10 dakika geçerlidir.';
      if (res?.ok === false) {
        setForgotStatus({ type: 'error', text: msg });
        Alert.alert('Hata', msg);
      } else {
        setForgotStatus(null);
        setStep('forgot_sent');
      }
    } catch {
      const errMsg = 'Sunucuya bağlanılamadı. Lütfen internet bağlantınızı kontrol edip tekrar deneyiniz.';
      setForgotStatus({ type: 'error', text: errMsg });
      Alert.alert('Bağlantı Hatası', errMsg);
    } finally {
      setForgotLoading(false);
    }
  };

  const handleGuideAuth = async () => {
    setAuthError('');
    if (!email.trim() || !password) {
      setAuthError('Lütfen e-posta ve şifrenizi giriniz.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await api.login(email.trim(), password);
      if (res?.ok && res.user) {
        if (!res.user.is_guide) {
          setAuthError('Bu hesap rehber olarak tanımlı değil. Lütfen rehber hesabınızla giriş yapın.');
          return;
        }
        const guideObj = { ...res.user, token: res.token || '', isGuide: true };
        setGuideUser(guideObj);
        setStoredItem('dp_guide_user', guideObj);
        onAuthSuccess && onAuthSuccess(guideObj);
      } else {
        setAuthError(res?.error || 'E-posta veya şifre hatalı.');
      }
    } catch {
      setAuthError('Sunucuya bağlanılamadı.');
    } finally {
      setAuthLoading(false);
    }
  };
  const [adSoyad, setAdSoyad] = useState('');
  const [telefon, setTelefon] = useState('');
  const [sehir, setSehir] = useState('');
  const [kokartNo, setKokartNo] = useState('');
  const [deneyim, setDeneyim] = useState('');
  const [diller, setDiller] = useState('');
  const [uzmanlik, setUzmanlik] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const formatPhone = (val) => {
    const d = val.replace(/\D/g, '').slice(0, 11);
    const parts = [];
    if (d.length > 0) parts.push(d.slice(0, 4));
    if (d.length > 4) parts.push(d.slice(4, 7));
    if (d.length > 7) parts.push(d.slice(7, 9));
    if (d.length > 9) parts.push(d.slice(9, 11));
    setTelefon(parts.join(' '));
  };

  const handleGuideRegister = async () => {
    if (!adSoyad.trim() || !email.trim() || !telefon.trim() || password.length < 6) {
      alert('Lütfen Ad Soyad, E-Posta, Telefon ve en az 6 karakterli Şifre alanlarını doldurunuz.');
      return;
    }
    if (!gKullanimOnay || !gKvkkOnay || !gTicariOnay) {
      alert('Lütfen Kullanım Koşulları, KVKK Aydınlatma Metni ve Ticari Elektronik İleti onaylarını işaretleyiniz.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.guideRegister({
        ad_soyad: adSoyad.trim(),
        eposta: email.trim(),
        telefon: telefon.trim(),
        sifre: password,
        sehir: sehir.trim(),
        kokart_no: kokartNo.trim(),
        deneyim_yili: deneyim.trim(),
        diller: diller.trim(),
        uzmanlik_alanlari: uzmanlik.trim(),
      });
      if (res?.ok) {
        alert('Başvurunuz alındı! Admin onayından sonra giriş yapabilirsiniz.');
        setStep('online');
      } else {
        alert(res?.error || 'Başvuru gönderilemedi.');
      }
    } catch {
      alert('Sunucuya bağlanılamadı.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartHotspot = async () => {
    setHotspotError(null);
    setHotspotBusy(true);
    try {
      const info = await startLocalHotspot();
      setHotspotInfo(info);
    } catch (e) {
      setHotspotError({
        code: e?.code || 'ERROR',
        message: e?.message || 'Wi-Fi oluşturulamadı.',
      });
    } finally {
      setHotspotBusy(false);
    }
  };

  const handleStopHotspot = async () => {
    await stopLocalHotspot();
    setHotspotInfo(null);
    setHotspotError(null);
  };

  const confirmAndEndBroadcast = async (completeTour = false) => {
    setConfirmEndOpen(false);
    const finishedDuration = formatTimer(elapsedSec);
    setIsLive(false);
    setIsMuted(false);
    if (lkRoomRef.current) {
      try {
        await sendRoomData(lkRoomRef.current, {
          type: 'SESSION_ENDED',
          completeTour: Boolean(completeTour),
        });
        await new Promise((r) => setTimeout(r, 150));
      } catch {}
      await disconnectRoom(lkRoomRef.current);
      lkRoomRef.current = null;
    }
    if (localStreamRef.current) {
      await localStreamRef.current.stop(Boolean(completeTour)).catch(() => {});
      localStreamRef.current = null;
    }
    if (bleSharing) {
      await stopBleRoomBroadcast().catch(() => {});
      setBleSharing(false);
    }
    if (step === 'broadcast_offline' && completeTour) {
      await stopLocalHotspot().catch(() => {});
      setHotspotInfo(null);
      await new Promise((r) => setTimeout(r, 700));
    }
    if (activeSessionId || (completeTour && activeTour?.atama_id)) {
      let syncedOk = false;
      try {
        const token = user?.token || guideUser?.token || '';
        const endRes = await api.guideSessionEnd(token, {
          session_id: activeSessionId || 0,
          atama_id: activeTour?.atama_id || 0,
          dinleyici_sayisi: liveListeners,
          complete_tour: Boolean(completeTour),
        });
        syncedOk = Boolean(endRes?.ok);
      } catch {}
      if (!syncedOk && completeTour && activeTour?.atama_id) {
        await addPendingEndTour({
          atama_id: activeTour.atama_id,
          session_id: activeSessionId || 0,
          dinleyici_sayisi: liveListeners,
        });
      }
      setActiveSessionId(null);
    }
    if (completeTour && activeTour?.atama_id) {
      setAssignedTours((prev) => {
        const next = prev.filter((t) => t.atama_id !== activeTour.atama_id);
        setStoredItem('dp_guide_tours', next);
        setActiveTour(next[0] || null);
        setRoomCode(next[0] ? shortRoomCode(next[0].oda_kodu) : '');
        return next;
      });
      getStoredItem('dp_guide_dashboard').then((dash) => {
        if (dash && Array.isArray(dash.assigned_tours)) {
          setStoredItem('dp_guide_dashboard', {
            ...dash,
            assigned_tours: dash.assigned_tours.map((t) =>
              t.atama_id === activeTour.atama_id ? { ...t, durum: 'tamamlandi' } : t
            ),
          });
        }
      }).catch(() => {});
    }
    setSummaryData({
      turAdi: activeTour?.baslik || 'Canlı Rehber Yayını',
      odaKodu: step === 'broadcast_online' ? roomCode : 'HOTSPOT',
      sure: finishedDuration,
      dinleyici: liveListeners,
      completed: Boolean(completeTour),
    });
  };

  const handleToggleBroadcast = async () => {
    const token = user?.token || guideUser?.token || '';
    const emailVal = user?.email || guideUser?.email || '';
    if (isLive) {
      setConfirmEndOpen(true);
    } else {
      if (step === 'broadcast_offline') {
        if (!isOfflineHostSupported) {
          alert('Çevrimdışı Hotspot yayını yalnızca Android cihazda çalışır.');
          return;
        }
        try {
          const guideName = `${user?.ad || ''} ${user?.soyad || ''}`.trim() || 'Rehber';
          const streamHandle = await startLocalGuideStream({
            tourTitle: activeTour?.baslik || 'Canlı Rehber',
            guideName,
            port: 3976,
            atamaId: activeTour?.atama_id || 0,
            odaKodu: roomCode || 'HOTSPOT',
            onListenerCount: (c) => setLiveListeners(c),
            onAudioLevel: (lvl) => {
              lkLevelRef.current = Math.max(lvl, (lkLevelRef.current || 0) * 0.6);
            },
          });
          localStreamRef.current = streamHandle;
          setIsLive(true);
          api.guideSessionStart(token, {
            email: emailVal,
            atama_id: activeTour?.atama_id || 0,
            oda_kodu: 'HOTSPOT',
          }).then((r) => {
            if (r?.ok && r.session_id) setActiveSessionId(r.session_id);
          }).catch(() => {});
        } catch (e) {
          alert(e?.message || 'Yerel yayın başlatılamadı.');
        }
        return;
      }

      try {
        const res = await api.guideSessionStart(token, {
          email: emailVal,
          atama_id: activeTour?.atama_id || 0,
          oda_kodu: roomCode,
          instant_mode: Boolean(activeTour?.instant_mode),
        });
        if (res?.ok && res.session_id) {
          setActiveSessionId(res.session_id);
          if (res.atama_id || res.oda_kodu) {
            setActiveTour((prev) => ({
              ...(prev || {}),
              atama_id: res.atama_id || prev?.atama_id || 0,
              oda_kodu: res.oda_kodu || prev?.oda_kodu || '',
              yedek_anahtar: res.yedek_anahtar || prev?.yedek_anahtar || '',
            }));
            if (res.oda_kodu) {
              const sc = shortRoomCode(res.oda_kodu);
              roomCodeRef.current = sc;
              setRoomCode(sc);
            }
          }
          setIsLive(true);
          if (res.livekit_url && res.livekit_token) {
            try {
              const nf = await getStoredItem('dp_guide_noise_filter');
              const r = await connectGuideAudio({
                url: res.livekit_url,
                token: res.livekit_token,
                noiseSuppression: nf !== 'off' && nf !== false && nf !== 'false',
                ...guideCallbacks,
              });
              lkRoomRef.current = r;
            } catch (e) {
              console.log('Guide LiveKit connect error:', e);
            }
          }
        } else {
          alert(res?.error || 'Yayın oturumu başlatılamadı.');
        }
      } catch {
        setIsLive(true);
      }
    }
  };

  const handleGrantSpeak = async (identity, allow) => {
    const token = user?.token || guideUser?.token || '';
    const effectiveRoomCode = roomCodeRef.current || roomCode;
    if (!effectiveRoomCode || !identity) return;
    try {
      const res = await api.grantSpeak(token, {
        oda_kodu: effectiveRoomCode,
        identity,
        can_publish: allow,
      });
      if (res?.ok) {
        if (!allow) {
          setHandRequests((prev) => prev.filter((x) => x.identity !== identity));
        } else {
          setHandRequests((prev) =>
            prev.map((x) => (x.identity === identity ? { ...x, granted: true } : x))
          );
        }
        setRoomParticipants((prev) =>
          prev.map((p) => (p.identity === identity ? { ...p, canPublish: allow } : p))
        );
      } else {
        alert(res?.error || 'Söz yetkisi güncellenemedi.');
      }
    } catch {
      alert('Sunucuya bağlanılamadı.');
    }
  };

  const handleSendAnnouncement = async (msgText) => {
    const clean = String(msgText || '').trim();
    if (!clean) return;
    await sendRoomData(lkRoomRef.current, { type: 'ANNOUNCEMENT', text: clean });
    setAnnounceText('');
    setAnnounceOpen(false);
    showLeftToast('Duyuru gönderildi', 'join');
  };

  const handleOpenChat = () => {
    chatOpenRef.current = true;
    setChatOpen(true);
    setUnreadChat(0);
  };

  const handleCloseChat = () => {
    chatOpenRef.current = false;
    setChatOpen(false);
  };

  const handleSendChatMessage = async (text) => {
    const guideName = `${guideUser?.ad || user?.ad || ''} ${guideUser?.soyad || user?.soyad || ''}`.trim() || 'Rehber';
    const msg = {
      id: `g_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderIdentity: 'guide',
      senderName: guideName,
      isGuide: true,
      text,
      ts: Date.now(),
    };
    setChatMessages((prev) => {
      const next = [...prev, msg].slice(-80);
      chatMessagesRef.current = next;
      return next;
    });
    await sendRoomData(lkRoomRef.current, { type: 'CHAT_MESSAGE', ...msg });
  };

  const handleToggleChatLock = async () => {
    const next = !chatLocked;
    chatLockedRef.current = next;
    setChatLocked(next);
    await sendRoomData(lkRoomRef.current, { type: 'CHAT_SETTINGS', chatLocked: next });
    showLeftToast(next ? 'Sohbet sadece rehbere açık' : 'Sohbet herkese açıldı', 'join');
  };

  const handleSendChatLocation = async () => {
    if (Platform.OS === 'web') {
      Alert.alert('Konum Paylaşımı', 'Konum paylaşımı mobil cihazda kullanılabilir.');
      return;
    }
    setLocationBusy(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Konum İzni', 'Buluşma noktası paylaşmak için konum izni gereklidir.');
        setLocationBusy(false);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const lat = pos?.coords?.latitude;
      const lng = pos?.coords?.longitude;
      if (lat && lng) {
        const guideName = `${guideUser?.ad || user?.ad || ''} ${guideUser?.soyad || user?.soyad || ''}`.trim() || 'Rehber';
        const msg = {
          id: `g_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderIdentity: 'guide',
          senderName: guideName,
          isGuide: true,
          text: '📍 Buluşma Noktası Konumu',
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          ts: Date.now(),
        };
        setChatMessages((prev) => {
          const next = [...prev, msg].slice(-80);
          chatMessagesRef.current = next;
          return next;
        });
        await sendRoomData(lkRoomRef.current, { type: 'CHAT_MESSAGE', ...msg });
        showLeftToast('Buluşma noktası sohbete gönderildi', 'join');
      }
    } catch {
      Alert.alert('Hata', 'Konum alınamadı, lütfen GPS ayarınızı kontrol edin.');
    } finally {
      setLocationBusy(false);
    }
  };

  const handleToggleSpeakPolicy = async () => {
    const next = !allowSpeakRequests;
    allowSpeakRequestsRef.current = next;
    setAllowSpeakRequests(next);
    await sendRoomData(lkRoomRef.current, { type: 'SPEAK_POLICY', allowSpeakRequests: next });
  };

  const handleStartMeetingTimer = async (mins) => {
    const endTs = Date.now() + mins * 60 * 1000;
    const label = timerLabel.trim() || 'Toplanma Zamanı';
    const nextTimer = { endTs, label };
    meetingTimerRef.current = nextTimer;
    setMeetingTimer(nextTimer);
    await sendRoomData(lkRoomRef.current, { type: 'MEETING_TIMER', ...nextTimer });
    showLeftToast(`${mins} dk toplanma sayacı başlatıldı`, 'join');
  };

  const handleClearMeetingTimer = async () => {
    meetingTimerRef.current = null;
    setMeetingTimer(null);
    await sendRoomData(lkRoomRef.current, { type: 'MEETING_TIMER', endTs: 0, label: '' });
  };

  const handleSavePinnedNotice = async (txt) => {
    const clean = String(txt || '').trim();
    pinnedNoticeRef.current = clean;
    setPinnedNotice(clean);
    await sendRoomData(lkRoomRef.current, { type: 'PINNED_NOTICE', text: clean });
    showLeftToast(clean ? 'Sabit bilgi şeridi güncellendi' : 'Sabit bilgi kaldırıldı', 'join');
  };

  const handleSendChatPhoto = () => {
    const token = user?.token || guideUser?.token || '';
    pickAndUploadChatPhoto(
      token,
      async (imageUrl) => {
        const guideName = `${guideUser?.ad || user?.ad || ''} ${guideUser?.soyad || user?.soyad || ''}`.trim() || 'Rehber';
        const msg = {
          id: `g_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderIdentity: 'guide',
          senderName: guideName,
          isGuide: true,
          text: '📷 Fotoğraf',
          imageUrl,
          ts: Date.now(),
        };
        setChatMessages((prev) => {
          const next = [...prev, msg].slice(-80);
          chatMessagesRef.current = next;
          return next;
        });
        await sendRoomData(lkRoomRef.current, { type: 'CHAT_MESSAGE', ...msg });
        showLeftToast('Fotoğraf sohbete gönderildi', 'join');
      },
      setPhotoBusy
    );
  };

  const handleSendChatVoice = async (audioUrl, audioDurationSec) => {
    const guideName = `${guideUser?.ad || user?.ad || ''} ${guideUser?.soyad || user?.soyad || ''}`.trim() || 'Rehber';
    const msg = {
      id: `g_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderIdentity: 'guide',
      senderName: guideName,
      isGuide: true,
      text: '🎙️ Sesli Mesaj',
      audioUrl,
      audioDurationSec,
      ts: Date.now(),
    };
    setChatMessages((prev) => {
      const next = [...prev, msg].slice(-80);
      chatMessagesRef.current = next;
      return next;
    });
    await sendRoomData(lkRoomRef.current, { type: 'CHAT_MESSAGE', ...msg });
    showLeftToast('Sesli mesaj gönderildi', 'join');
  };

  const handleBeforeChatRecord = async (starting) => {
    if (!isLive || !lkRoomRef.current) return;
    if (starting) {
      wasMutedBeforeRecRef.current = isMuted;
      if (!isMuted) {
        setIsMuted(true);
        await setGuideMicMuted(lkRoomRef.current, true);
      }
    } else if (!wasMutedBeforeRecRef.current) {
      setIsMuted(false);
      await setGuideMicMuted(lkRoomRef.current, false);
    }
  };

  const activeQuickTemplates = quickTemplates.filter((t) => t.enabled).map((t) => t.text);
  const hasMissingDefaults = DEFAULT_GUIDE_QUICK_TEMPLATES.some(
    (d) => !quickTemplates.some((t) => t.text === d)
  );

  const handleAddCustomTemplate = () => {
    const clean = templateDraft.trim();
    if (!clean) return;
    const filtered = quickTemplates.filter((t) => t.text.toLowerCase() !== clean.toLowerCase());
    const next = [{ text: clean, enabled: true }, ...filtered].slice(0, 16);
    setQuickTemplates(next);
    setStoredItem('dp_guide_quick_templates_v2', next);
    setTemplateDraft('');
  };

  const handleToggleQuickTemplate = (tplText) => {
    const next = quickTemplates.map((t) =>
      t.text === tplText ? { ...t, enabled: !t.enabled } : t
    );
    setQuickTemplates(next);
    setStoredItem('dp_guide_quick_templates_v2', next);
  };

  const handleRemoveCustomTemplate = (tplText) => {
    const next = quickTemplates.filter((t) => t.text !== tplText);
    setQuickTemplates(next);
    setStoredItem('dp_guide_quick_templates_v2', next);
  };

  const handleRestoreDefaultTemplates = () => {
    const next = [...quickTemplates];
    DEFAULT_GUIDE_QUICK_TEMPLATES.forEach((d) => {
      if (!next.some((t) => t.text === d)) {
        next.push({ text: d, enabled: true });
      }
    });
    setQuickTemplates(next);
    setStoredItem('dp_guide_quick_templates_v2', next);
  };

  const isBroadcastView = step === 'broadcast_online' || step === 'broadcast_offline';
  const shortNumericCode = roomCode.replace(/^DP-/i, '');

  if (isBroadcastView) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        {/* Standart Flat Üst Bar */}
        <View style={styles.lobbyTopBar}>
          <TouchableOpacity
            style={styles.lobbyHeaderBtn}
            activeOpacity={0.7}
            onPress={() => {
              if (isLive) {
                onBack && onBack();
              } else {
                setStep('mode');
              }
            }}
          >
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.lobbyHeaderTitle}>Yayın Odası</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {(step === 'broadcast_offline' || Boolean(roomCode)) && (
              <View style={styles.lobbyCodeChip}>
                <Text style={styles.lobbyCodeChipText}>
                  {step === 'broadcast_online' ? roomCode : 'HOTSPOT'}
                </Text>
              </View>
            )}
            {step === 'broadcast_online' && (
              <TouchableOpacity
                style={styles.lobbyHeaderBtn}
                activeOpacity={0.75}
                onPress={() => {
                  setPinnedDraft(pinnedNotice);
                  setSettingsOpen(true);
                }}
              >
                <Ionicons name="settings-outline" size={20} color={colors.text} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 28 }}
          showsVerticalScrollIndicator={false}
        >
          {lostAlert && (
            <View style={styles.lostAlertCard}>
              <Ionicons name="warning-outline" size={20} color="#B91C1C" />
              <View style={{ flex: 1 }}>
                <Text style={styles.lostAlertTitle}>{lostAlert.name} gruptan ayrıldı</Text>
                <Text style={styles.lostAlertSub}>Katılımcı acil konumunu iletti.</Text>
              </View>
              {lostAlert.lat && lostAlert.lng ? (
                <TouchableOpacity
                  style={styles.lostAlertBtn}
                  onPress={() => {
                    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${lostAlert.lat},${lostAlert.lng}`).catch(() => {});
                  }}
                >
                  <Text style={styles.lostAlertBtnText}>Haritada Gör</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={() => setLostAlert(null)} style={{ padding: 4 }}>
                <Ionicons name="close" size={18} color="#991B1B" />
              </TouchableOpacity>
            </View>
          )}

          {(meetingTimer || pinnedNotice) && (
            <View style={styles.activeMetaStrip}>
              {meetingTimer ? (
                <View style={styles.timerChip}>
                  <Ionicons name="timer-outline" size={15} color="#B45309" />
                  <Text style={styles.timerChipText}>
                    {meetingTimer.label}: {formatTimer(timerRemainingSec)}
                  </Text>
                  <TouchableOpacity onPress={handleClearMeetingTimer}>
                    <Ionicons name="close-circle" size={16} color="#B45309" />
                  </TouchableOpacity>
                </View>
              ) : null}
              {pinnedNotice ? (
                <View style={styles.pinnedChip}>
                  <Ionicons name="pin" size={14} color="#1D4ED8" />
                  <Text style={styles.pinnedChipText} numberOfLines={1}>{pinnedNotice}</Text>
                </View>
              ) : null}
            </View>
          )}
          {/* Tur & Durum Özeti */}
          <View style={styles.lobbyCardMuted}>
            <View style={styles.lobbyRowBetween}>
              <View style={[styles.lobbyStatusBadge, isLive && styles.lobbyStatusBadgeLive]}>
                <View style={[styles.lobbyDot, isLive && styles.lobbyDotLive]} />
                <Text style={[styles.lobbyStatusText, isLive && styles.lobbyStatusTextLive]}>
                  {isLive ? 'Canlı Yayında' : (activeTour?.instant_mode && !roomCode ? 'Oda Kodu Başlatınca Oluşur' : 'Yayına Hazır')}
                </Text>
              </View>
              <Text style={styles.lobbyModeTag}>
                {step === 'broadcast_online' ? 'Çevrimiçi Mod' : 'Yerel Wi-Fi'}
              </Text>
            </View>
            <Text style={styles.lobbyTourTitle} numberOfLines={2}>
              {activeTour?.baslik || 'Canlı Rehber Yayını'}
            </Text>
            <Text style={styles.lobbyTourMeta}>
              {activeTour?.grup_adi || 'Ana Grup'} · {isLive
                ? `${liveListeners} Dinleyici Bağlı`
                : step === 'broadcast_offline'
                ? 'Yerel Wi-Fi Hazırlığı'
                : liveListeners > 0
                ? `${liveListeners} Katılımcı Lobide`
                : 'Katılımcılar bekleniyor'}
            </Text>
          </View>

          {!isLive ? (
            step === 'broadcast_offline' ? (
              <>
                {/* ÇEVRİMDIŞI (HOTSPOT) LOBİ: Wi-Fi Oluştur & QR */}
                <View style={[styles.lobbyCard, { paddingVertical: 18, gap: 10 }]}>
                  <View style={styles.waitingWaveStage}>
                    <View style={styles.waitingIconCircle}>
                      <Ionicons name="wifi" size={24} color={colors.text} />
                    </View>
                  </View>

                  {!hotspotInfo ? (
                    <>
                      <Text style={styles.waitingTitle}>Yerel Wi-Fi Ağı Oluşturun</Text>
                      {connectedWifiSsid ? (
                        <View style={{ width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }}>
                          <Ionicons name="wifi" size={18} color="#0284C7" />
                          <Text style={{ flex: 1, fontSize: 12.5, fontWeight: '600', color: '#334155', lineHeight: 18 }}>
                            <Text style={{ fontWeight: '800', color: colors.text }}>"{connectedWifiSsid}"</Text> ağına bağlısınız. Dinleyiciler aynı Wi-Fi'ye bağlanır.
                          </Text>
                        </View>
                      ) : null}
                      <Text style={styles.lobbyHint}>
                        İnternet gerekmez. Bu telefondan geçici bir Wi-Fi oluşturun; katılımcılar QR okutarak veya şifreyi girerek bağlanır.
                      </Text>

                      {hotspotError ? (
                        <View style={{ width: '100%', backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 12, padding: 12, gap: 10 }}>
                          <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#92400E', textAlign: 'center' }}>
                            {hotspotError.message}
                          </Text>
                          <View style={styles.lobbyActionPair}>
                            {hotspotError.code === 'LOCATION_DISABLED' && (
                              <TouchableOpacity
                                style={styles.lobbyFlatBtn}
                                activeOpacity={0.82}
                                onPress={openLocationSettings}
                              >
                                <Text style={styles.lobbyFlatBtnText}>Ayarları Aç</Text>
                              </TouchableOpacity>
                            )}
                            <TouchableOpacity
                              style={[styles.primaryBtn, { flex: 1, height: 44, marginBottom: 0 }]}
                              activeOpacity={0.85}
                              onPress={handleStartHotspot}
                            >
                              <Text style={styles.primaryBtnText}>Tekrar Dene</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={[styles.primaryBtn, { width: '100%', marginBottom: 0 }, hotspotBusy && { opacity: 0.7 }]}
                          disabled={hotspotBusy}
                          activeOpacity={0.85}
                          onPress={handleStartHotspot}
                        >
                          <View style={styles.btnInner}>
                            <Ionicons name="wifi-outline" size={18} color="#FFFFFF" />
                            <Text style={styles.primaryBtnText}>
                              {hotspotBusy ? 'Wi-Fi Oluşturuluyor...' : 'Wi-Fi Oluştur'}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      )}
                    </>
                  ) : (
                    <>
                      <Text style={styles.waitingTitle}>Wi-Fi Ağı Hazır</Text>
                      <Text style={styles.lobbyHint}>
                        Dinleyiciler bağlanmak için telefon kamerasıyla bu QR kodu tarayabilir.
                      </Text>

                      <OfflineQrCode
                        value={`WIFI:T:WPA;S:${hotspotInfo.ssid};P:${hotspotInfo.password};;`}
                        size={156}
                      />

                      <View style={styles.codePillBox}>
                        <Text style={styles.lobbyEyebrow}>AĞ ADI: {hotspotInfo.ssid}</Text>
                        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text, marginTop: 2 }}>
                          Şifre: {hotspotInfo.password}
                        </Text>
                        <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                          Yerel IP: {hotspotInfo.ip}:3976 · İnternet gerekmez
                        </Text>
                      </View>

                      <TouchableOpacity
                        style={[styles.lobbyFlatBtn, { width: '100%', backgroundColor: '#FDECEF' }]}
                        activeOpacity={0.82}
                        onPress={handleStopHotspot}
                      >
                        <Ionicons name="close-circle-outline" size={17} color={COLORS.primary} />
                        <Text style={[styles.lobbyFlatBtnText, { color: COLORS.primary }]}>Wi-Fi'yi Kapat</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>

                <View style={styles.lobbyMicCard}>
                  <TouchableOpacity
                    style={styles.lobbyMicCircle}
                    activeOpacity={0.85}
                    onPress={handleToggleBroadcast}
                  >
                    <Ionicons name="mic-outline" size={30} color={colors.text} />
                  </TouchableOpacity>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lobbyMicTitle}>Mikrofon Hazır</Text>
                    <Text style={styles.lobbyMicSub}>
                      Katılımcılar Wi-Fi'a bağlandıktan sonra Yayını Başlat'a dokunun.
                    </Text>
                  </View>
                </View>
              </>
            ) : (
              <>
              {/* LOBİ GÖRÜNÜMÜ: Oda Kodu & Katılımcı Bekleme */}
              <View style={styles.lobbyCard}>
                <View style={styles.waitingWaveStage}>
                  <Animated.View
                    style={[
                      styles.waitingWaveRing,
                      {
                        transform: [
                          {
                            scale: lobbyWave.interpolate({
                              inputRange: [0, 1],
                              outputRange: [1, 1.85],
                            }),
                          },
                        ],
                        opacity: lobbyWave.interpolate({
                          inputRange: [0, 0.25, 1],
                          outputRange: [0, 0.45, 0],
                        }),
                      },
                    ]}
                  />
                  <View style={styles.waitingIconCircle}>
                    <Ionicons name="people" size={23} color={colors.text} />
                  </View>
                </View>
                <Text style={styles.waitingTitle}>
                  {step === 'broadcast_online' && !shortNumericCode ? 'Yayına Hazır' : 'Katılımcılar bekleniyor...'}
                </Text>
                {step === 'broadcast_online' && !shortNumericCode ? (
                  <Text style={styles.lobbyHint}>
                    Yayını Başlat'a bastığınızda 4 haneli oda kodunuz ve QR kodunuz otomatik oluşturulacaktır.
                  </Text>
                ) : (
                  <>
                    <Text style={styles.lobbyHint}>
                      Davet etmek için{' '}
                      <Text style={styles.waitingCodeInline}>
                        {step === 'broadcast_online' ? shortNumericCode : '192.168.43.1:8080'}
                      </Text>{' '}
                      oda kodunu paylaşın
                    </Text>

                    <View style={styles.codePillBox}>
                      <Text style={styles.lobbyEyebrow}>ODA KODU</Text>
                      <Text style={styles.lobbyBigCode}>
                        {step === 'broadcast_online' ? shortNumericCode : '192.168.43.1:8080'}
                      </Text>
                    </View>

                    <View style={styles.lobbyActionPair}>
                      <TouchableOpacity
                        style={styles.lobbyFlatBtn}
                        activeOpacity={0.82}
                        onPress={() =>
                          Share.share({
                            message: `Düş Patikası Canlı Rehber Oda Kodu: ${shortNumericCode}`,
                          }).catch(() => {})
                        }
                      >
                        <Ionicons name="share-outline" size={17} color={colors.text} />
                        <Text style={styles.lobbyFlatBtnText}>Kodu Paylaş</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.lobbyFlatBtn}
                        activeOpacity={0.82}
                        onPress={() => setQrModalOpen(true)}
                      >
                        <Ionicons name="qr-code-outline" size={17} color={colors.text} />
                        <Text style={styles.lobbyFlatBtnText}>QR Kod Göster</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                )}
              </View>

              {/* Lobi Mikrofon Hazır Kartı */}
              <View style={styles.lobbyMicCard}>
                <TouchableOpacity
                  style={styles.lobbyMicCircle}
                  activeOpacity={0.85}
                  onPress={handleToggleBroadcast}
                >
                  <Ionicons name="mic-outline" size={30} color={colors.text} />
                </TouchableOpacity>

                <View style={{ flex: 1 }}>
                  <Text style={styles.lobbyMicTitle}>Mikrofon Hazır</Text>
                  <Text style={styles.lobbyMicSub}>
                    Yayını başlattığınızda sesiniz anında dinleyicilere ulaşır.
                  </Text>
                </View>
              </View>
            </>
            )
          ) : (
            <>
              {/* CANLI YAYIN STÜDYOSU GÖRÜNÜMÜ */}
              <View style={styles.liveStudioCard}>
                <View style={styles.liveTopControls}>
                  <View>
                    <Text style={styles.liveTimerLabel}>YAYIN SÜRESİ</Text>
                    <Text style={styles.liveTimerBig}>{formatTimer(elapsedSec)}</Text>
                  </View>

                  <View style={styles.micModeSeg}>
                    <TouchableOpacity
                      style={[styles.micModeBtn, micMode === 'continuous' && styles.micModeBtnActive]}
                      onPress={() => {
                        setMicMode('continuous');
                        setPttActive(false);
                        setIsMuted(false);
                        setGuideMicMuted(lkRoomRef.current, false);
                      }}
                    >
                      <Text style={[styles.micModeText, micMode === 'continuous' && styles.micModeTextActive]}>
                        Sürekli
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.micModeBtn, micMode === 'ptt' && styles.micModeBtnActive]}
                      onPress={() => {
                        setMicMode('ptt');
                        setPttActive(false);
                        setIsMuted(true);
                        setGuideMicMuted(lkRoomRef.current, true);
                      }}
                    >
                      <Text style={[styles.micModeText, micMode === 'ptt' && styles.micModeTextActive]}>
                        Bas-Konuş
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.liveMicStage}>
                  {isMicActive ? (
                    <Animated.View
                      style={[
                        styles.liveWaveRing,
                        {
                          transform: [
                            {
                              scale: wave1.interpolate({
                                inputRange: [0, 1],
                                outputRange: [1, 1.55],
                              }),
                            },
                          ],
                          opacity: wave1.interpolate({
                            inputRange: [0, 0.2, 1],
                            outputRange: [0, 0.45, 0],
                          }),
                        },
                      ]}
                    />
                  ) : (
                    <View
                      style={[
                        styles.liveWaveRing,
                        { borderColor: '#E5E7EB', opacity: 0.7, transform: [{ scale: 1.12 }] },
                      ]}
                    />
                  )}
                  <TouchableOpacity
                    style={[
                      styles.liveMicOrb,
                      micMode === 'continuous' && isMuted && styles.liveMicOrbMuted,
                      micMode === 'ptt' && !pttActive && styles.liveMicOrbIdle,
                    ]}
                    activeOpacity={0.86}
                    onPress={() => {
                      if (micMode !== 'continuous') return;
                      const next = !isMuted;
                      setIsMuted(next);
                      setGuideMicMuted(lkRoomRef.current, next);
                    }}
                    onPressIn={() => {
                      if (micMode !== 'ptt') return;
                      setPttActive(true);
                      setIsMuted(false);
                      setGuideMicMuted(lkRoomRef.current, false);
                    }}
                    onPressOut={() => {
                      if (micMode !== 'ptt') return;
                      setPttActive(false);
                      setIsMuted(true);
                      setGuideMicMuted(lkRoomRef.current, true);
                    }}
                  >
                    <Ionicons
                      name={
                        micMode === 'ptt'
                          ? pttActive
                            ? 'mic'
                            : 'mic-outline'
                          : isMuted
                          ? 'mic-off'
                          : 'mic'
                      }
                      size={38}
                      color={
                        micMode === 'ptt'
                          ? pttActive
                            ? '#FFFFFF'
                            : '#141518'
                          : isMuted
                          ? '#B45309'
                          : '#FFFFFF'
                      }
                    />
                  </TouchableOpacity>
                </View>

                {/* Ses Aktivite Çubukları */}
                <View style={styles.eqRow}>
                  {micBars.map((h, i) => (
                    <View
                      key={i}
                      style={[
                        styles.eqBar,
                        {
                          height: isMuted ? 5 : Math.min(36, Math.max(5, h)),
                          backgroundColor: isMuted ? '#CBD5E1' : COLORS.primary,
                          opacity: isMuted ? 0.6 : i % 2 === 0 ? 0.95 : 0.65,
                        },
                      ]}
                    />
                  ))}
                </View>

                <Text style={styles.liveMicStateText}>
                  {micMode === 'ptt'
                    ? pttActive
                      ? 'Konuşuyorsunuz (Basılı Tutun)'
                      : 'Bas-Konuş Hazır'
                    : isMuted
                    ? 'Mikrofon Sessizde'
                    : 'Sesiniz İletiliyor'}
                </Text>
                <Text style={styles.liveMicHint}>
                  {micMode === 'ptt'
                    ? 'Konuşmak için mikrofon butonuna basılı tutun.'
                    : isMuted
                    ? 'Tekrar konuşmak için mikrofon simgesine dokunun.'
                    : 'Sessize almak için mikrofona dokunun.'}
                </Text>
              </View>

              {/* Dinleyici Özet Şeridi (Avatar Yığını + Söz İsteyenler) */}
              <TouchableOpacity
                style={styles.listenerSummaryStrip}
                activeOpacity={0.85}
                onPress={() => setListenersOpen(true)}
              >
                <View style={styles.avatarStack}>
                  {(roomParticipants.length > 0 ? roomParticipants.slice(0, 4) : [{ initials: '0' }]).map((p, idx) => (
                    <View
                      key={p.identity || idx}
                      style={[
                        styles.stackCircle,
                        {
                          marginLeft: idx === 0 ? 0 : -8,
                          backgroundColor: ['#FDECEF', '#FEF3C7', '#E8F7EF', '#EFF6FF'][idx % 4],
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.stackInitial,
                          { color: [COLORS.primary, '#B45309', '#15804E', '#1D4ED8'][idx % 4] },
                        ]}
                      >
                        {p.initials}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.listenerSummaryTitle}>{liveListeners} Dinleyici Bağlı</Text>
                  <Text style={styles.listenerSummarySub}>
                    {liveListeners > 0 ? 'Oda listesini görmek için dokunun' : 'Dinleyici bekleniyor'}
                  </Text>
                </View>

                {(() => {
                  const pendingCnt = handRequests.filter((x) => !x.granted).length;
                  const activeSpeakersCnt = roomParticipants.filter((p) => p.canPublish).length;
                  if (pendingCnt > 0) {
                    return (
                      <View style={styles.handBadge}>
                        <Ionicons name="hand-left-outline" size={13} color="#B45309" />
                        <Text style={styles.handBadgeText}>{pendingCnt} Söz İstiyor</Text>
                      </View>
                    );
                  }
                  if (activeSpeakersCnt > 0) {
                    return (
                      <View style={[styles.handBadge, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
                        <Ionicons name="mic-outline" size={13} color="#15804E" />
                        <Text style={[styles.handBadgeText, { color: '#15804E' }]}>{activeSpeakersCnt} Konuşuyor</Text>
                      </View>
                    );
                  }
                  return null;
                })()}

                <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
              </TouchableOpacity>

              {/* Yayın Sırasında 3'lü Sade Flat Aksiyon: Oda & QR + Duyuru + Sohbet */}
              <View style={styles.lobbyActionPair}>
                <TouchableOpacity
                  style={styles.lobbyFlatBtn}
                  activeOpacity={0.82}
                  onPress={() => setQrModalOpen(true)}
                >
                  <Ionicons name="qr-code-outline" size={16} color={colors.text} />
                  <Text style={styles.lobbyFlatBtnText}>Oda &amp; QR</Text>
                </TouchableOpacity>

                {step === 'broadcast_online' ? (
                  <>
                    <TouchableOpacity
                      style={styles.lobbyFlatBtn}
                      activeOpacity={0.82}
                      onPress={() => setAnnounceOpen(true)}
                    >
                      <Ionicons name="megaphone-outline" size={16} color={colors.text} />
                      <Text style={styles.lobbyFlatBtnText}>Duyuru</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.lobbyFlatBtn}
                      activeOpacity={0.82}
                      onPress={handleOpenChat}
                    >
                      <Ionicons name="chatbubbles-outline" size={16} color={colors.text} />
                      <Text style={styles.lobbyFlatBtnText}>Sohbet</Text>
                      {unreadChat > 0 && (
                        <View style={styles.chatUnreadBadge}>
                          <Text style={styles.chatUnreadBadgeText}>
                            {unreadChat > 99 ? '99+' : unreadChat}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  </>
                ) : !(activeTour?.instant_mode || Number(activeTour?.tur_id) === 0) ? (
                  <TouchableOpacity
                    style={styles.lobbyFlatBtn}
                    activeOpacity={0.82}
                    onPress={() => setProgramOpen(true)}
                  >
                    <Ionicons name="map-outline" size={16} color={colors.text} />
                    <Text style={styles.lobbyFlatBtnText}>Tur Programı</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </>
          )}

          {/* Ana Yayın Butonu */}
          {(() => {
            const offlineNeedsHotspot = step === 'broadcast_offline' && !hotspotInfo && !isLive;
            return (
              <TouchableOpacity
                style={[
                  styles.primaryBtn,
                  { marginBottom: 0 },
                  isLive && { backgroundColor: '#141518' },
                  offlineNeedsHotspot && { backgroundColor: '#E2E8F0' },
                ]}
                onPress={handleToggleBroadcast}
                disabled={offlineNeedsHotspot}
                activeOpacity={0.85}
              >
                <View style={styles.btnInner}>
                  <Ionicons
                    name={isLive ? 'stop-circle-outline' : 'radio-outline'}
                    size={19}
                    color={offlineNeedsHotspot ? '#64748B' : '#FFFFFF'}
                  />
                  <Text style={[styles.primaryBtnText, offlineNeedsHotspot && { color: colors.textMuted }]}>
                    {isLive
                      ? 'Yayını Bitir'
                      : offlineNeedsHotspot
                      ? 'Önce Wi-Fi Oluşturun'
                      : 'Yayını Başlat →'}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })()}
        </ScrollView>

        {/* Sol Alt Canlı Bildirim (Katılımcı Geldi / Ayrıldı) */}
        {leftToast && (
          <View style={styles.leftToastPill}>
            <View
              style={[
                styles.leftToastDot,
                {
                  backgroundColor:
                    leftToast.type === 'leave'
                      ? '#94A3B8'
                      : leftToast.type === 'hand'
                      ? '#D97706'
                      : '#15804E',
                },
              ]}
            />
            <Text style={styles.leftToastText}>{leftToast.text}</Text>
          </View>
        )}

        {/* Dinleyici Odası — Tam Ekran Sabit Panel */}
        <Modal
          visible={listenersOpen}
          animationType="slide"
          statusBarTranslucent
          onRequestClose={() => setListenersOpen(false)}
        >
          <View style={styles.fullPanelRoot}>
            <View style={styles.fullPanelHeader}>
              <TouchableOpacity
                style={styles.sheetIconBtn}
                onPress={() => setListenersOpen(false)}
              >
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.sheetTitle, { flex: 1 }]}>Dinleyici Odası ({liveListeners})</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  style={styles.sheetIconBtn}
                  onPress={() => setListenersViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
                >
                  <Ionicons
                    name={listenersViewMode === 'grid' ? 'list-outline' : 'grid-outline'}
                    size={18}
                    color={colors.text}
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.sheetIconBtn}
                  onPress={() => setListenersOpen(false)}
                >
                  <Ionicons name="close" size={18} color={colors.text} />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
                {(handRequests.length > 0 || roomParticipants.some((p) => p.canPublish)) && (
                  <View style={{ marginBottom: 16 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                      <Text style={[styles.sheetSectionLabel, { marginBottom: 0 }]}>
                        SÖZ İSTEYENLER &amp; KONUŞANLAR
                      </Text>
                      {roomParticipants.some((p) => p.canPublish) && (
                        <TouchableOpacity
                          style={styles.revokeAllBtn}
                          activeOpacity={0.8}
                          onPress={() => {
                            roomParticipants
                              .filter((p) => p.canPublish)
                              .forEach((p) => handleGrantSpeak(p.identity, false));
                          }}
                        >
                          <Text style={styles.revokeAllBtnText}>Tüm Sözleri Al</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    <View style={{ gap: 8 }}>
                      {roomParticipants
                        .filter((p) => p.canPublish)
                        .map((speaker) => (
                          <View key={`sp_${speaker.identity}`} style={styles.handRowCard}>
                            <View style={[styles.stackCircle, { backgroundColor: '#E8F7EF', marginLeft: 0 }]}>
                              <Text style={[styles.stackInitial, { color: '#15804E' }]}>{speaker.initials}</Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.handRowName}>{speaker.name}</Text>
                              <Text style={[styles.handRowSub, { color: '#15804E' }]}>Şu an konuşuyor</Text>
                            </View>
                            <TouchableOpacity
                              style={styles.revokeBtn}
                              onPress={() => handleGrantSpeak(speaker.identity, false)}
                            >
                              <Text style={styles.revokeBtnText}>Sözü Geri Al</Text>
                            </TouchableOpacity>
                          </View>
                        ))}

                      {handRequests
                        .filter((req) => !roomParticipants.some((p) => p.identity === req.identity && p.canPublish))
                        .map((req) => (
                          <View key={`hr_${req.identity}`} style={styles.handRowCard}>
                            <View style={[styles.stackCircle, { backgroundColor: req.granted ? '#E8F7EF' : '#FEF3C7', marginLeft: 0 }]}>
                              <Text style={[styles.stackInitial, { color: req.granted ? '#15804E' : '#B45309' }]}>
                                {req.name.slice(0, 2).toUpperCase()}
                              </Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.handRowName}>{req.name}</Text>
                              <Text style={[styles.handRowSub, req.granted && { color: '#15804E' }]}>
                                {req.granted ? 'Şu an konuşuyor' : 'Söz istiyor'}
                              </Text>
                            </View>
                            <TouchableOpacity
                              style={req.granted ? styles.revokeBtn : styles.grantBtn}
                              onPress={() => handleGrantSpeak(req.identity, !req.granted)}
                            >
                              <Text style={req.granted ? styles.revokeBtnText : styles.grantBtnText}>
                                {req.granted ? 'Sözü Geri Al' : 'Söz Ver'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                        ))}
                    </View>
                  </View>
                )}

                <Text style={styles.sheetSectionLabel}>
                  TÜM DİNLEYİCİLER ({step === 'broadcast_offline' ? liveListeners : roomParticipants.length})
                </Text>
                {step === 'broadcast_offline' ? (
                  <View style={{ paddingVertical: 22, paddingHorizontal: 12, alignItems: 'center', gap: 6 }}>
                    <Ionicons name={liveListeners > 0 ? 'people-outline' : 'radio-outline'} size={26} color={colors.textMuted} />
                    <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text, textAlign: 'center' }}>
                      {liveListeners > 0
                        ? `Yerel Wi-Fi üzerinden ${liveListeners} dinleyici bağlı`
                        : 'Odada henüz bağlı dinleyici yok.'}
                    </Text>
                    {liveListeners > 0 ? (
                      <Text style={{ fontSize: 12, color: colors.textMuted, textAlign: 'center', lineHeight: 17 }}>
                        Çevrimdışı modda yalnızca bağlı cihaz sayısı gösterilir; isim listesi internetli yayında görünür.
                      </Text>
                    ) : null}
                  </View>
                ) : (
                  <>
                {roomParticipants.length > 0 && (
                  <View style={styles.listenerSearchWrap}>
                    <Ionicons name="search-outline" size={16} color="#94A3B8" />
                    <TextInput
                      style={styles.listenerSearchInput}
                      placeholder="Katılımcı ara..."
                      placeholderTextColor={colors.textMuted}
                      value={listenerSearch}
                      onChangeText={setListenerSearch}
                    />
                    {listenerSearch.length > 0 && (
                      <TouchableOpacity onPress={() => setListenerSearch('')}>
                        <Ionicons name="close-circle" size={16} color="#94A3B8" />
                      </TouchableOpacity>
                    )}
                  </View>
                )}
                {(() => {
                  const q = listenerSearch.trim().toLowerCase();
                  const filtered = q
                    ? roomParticipants.filter((p) => (p.name || '').toLowerCase().includes(q))
                    : roomParticipants;
                  if (filtered.length === 0) {
                    return (
                      <View style={{ paddingVertical: 26, alignItems: 'center' }}>
                        <Text style={{ fontSize: 13, color: colors.textMuted }}>
                          {roomParticipants.length === 0
                            ? 'Odada henüz bağlı dinleyici yok.'
                            : 'Aramanızla eşleşen katılımcı yok.'}
                        </Text>
                      </View>
                    );
                  }
                  return (
                    <FlatList
                      key={listenersViewMode}
                      data={filtered}
                      numColumns={listenersViewMode === 'grid' ? 3 : 1}
                      scrollEnabled={false}
                      keyExtractor={(item, idx) => item.identity || String(idx)}
                      columnWrapperStyle={
                        listenersViewMode === 'grid' ? { gap: 10, marginBottom: 8 } : undefined
                      }
                      renderItem={({ item: p, index: idx }) => {
                        const sigColor =
                          p.connectionQuality === 'lost'
                            ? '#DC2626'
                            : p.connectionQuality === 'poor'
                            ? '#D97706'
                            : '#15804E';
                        const sigText =
                          p.connectionQuality === 'lost'
                            ? 'Bağlantı zayıf/koptu'
                            : p.connectionQuality === 'poor'
                            ? 'Bağlantı zayıf'
                            : 'Ses net';
                        const sigBars =
                          p.connectionQuality === 'lost'
                            ? 1
                            : p.connectionQuality === 'poor'
                            ? 2
                            : 4;
                        const sigEmptyColor = isDark ? 'rgba(148,163,184,0.28)' : '#CBD5E1';
                        return listenersViewMode === 'grid' ? (
                          <View style={styles.gridItem}>
                            <View
                              style={[
                                styles.gridCircle,
                                { backgroundColor: ['#FDECEF', '#FEF3C7', '#E8F7EF', '#EFF6FF'][idx % 4] },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.gridInitial,
                                  { color: [COLORS.primary, '#B45309', '#15804E', '#1D4ED8'][idx % 4] },
                                ]}
                              >
                                {p.initials}
                              </Text>
                              <View style={styles.signalMiniBadge}>
                                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 1.5, height: 10 }}>
                                  {[1, 2, 3, 4].map((b) => (
                                    <View
                                      key={b}
                                      style={{
                                        width: 2,
                                        height: 2 + b * 2,
                                        borderRadius: 1,
                                        backgroundColor: b <= sigBars ? sigColor : sigEmptyColor,
                                      }}
                                    />
                                  ))}
                                </View>
                              </View>
                            </View>
                            <Text style={styles.gridName} numberOfLines={1}>{p.name}</Text>
                          </View>
                        ) : (
                          <View style={styles.listRowItem}>
                            <View
                              style={[
                                styles.stackCircle,
                                {
                                  marginLeft: 0,
                                  backgroundColor: ['#FDECEF', '#FEF3C7', '#E8F7EF', '#EFF6FF'][idx % 4],
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.stackInitial,
                                  { color: [COLORS.primary, '#B45309', '#15804E', '#1D4ED8'][idx % 4] },
                                ]}
                              >
                                {p.initials}
                              </Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.handRowName}>{p.name}</Text>
                              <Text style={styles.handRowSub}>
                                {p.canPublish ? 'Konuşmacı · Ses aktif' : `Dinleyici · ${sigText}`}
                              </Text>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 14, paddingHorizontal: 2 }}>
                              {[1, 2, 3, 4].map((b) => (
                                <View
                                  key={b}
                                  style={{
                                    width: 2.5,
                                    height: 3 + b * 2.5,
                                    borderRadius: 1,
                                    backgroundColor: b <= sigBars ? sigColor : sigEmptyColor,
                                  }}
                                />
                              ))}
                            </View>
                          </View>
                        );
                      }}
                    />
                  );
                })()}
                  </>
                )}
              </ScrollView>
          </View>
        </Modal>

        {/* Oda Sohbeti — Tam Ekran Sabit Panel */}
        <RoomChatSheet
          visible={chatOpen}
          onClose={handleCloseChat}
          messages={chatMessages}
          onSendMessage={handleSendChatMessage}
          onSendLocation={handleSendChatLocation}
          locationBusy={locationBusy}
          onSendPhoto={handleSendChatPhoto}
          photoBusy={photoBusy}
          onSendVoice={handleSendChatVoice}
          onBeforeRecord={handleBeforeChatRecord}
          authToken={user?.token || guideUser?.token || ''}
          customTemplates={activeQuickTemplates}
          isGuide
          myIdentity="guide"
          chatLocked={chatLocked}
          onToggleChatLock={handleToggleChatLock}
          participantCount={liveListeners}
          showQuickReplies={quickRepliesEnabled}
        />

        {/* Hızlı Duyuru Modalı */}
        {announceOpen && (
          <View style={styles.qrBackdrop}>
            <View style={styles.qrModal}>
              <Text style={styles.qrTitle}>Gruba Duyuru Gönder</Text>
              <View style={{ width: '100%', gap: 8 }}>
                {(activeQuickTemplates.length > 0
                  ? activeQuickTemplates
                  : [
                      '10 dakika mola veriyoruz.',
                      'Otobüste toplanıyoruz.',
                      'Müze girişi için biletleri hazırlayın.',
                      'Lütfen gruba yaklaşın.',
                    ]
                ).slice(0, 8).map((tpl) => (
                  <TouchableOpacity
                    key={tpl}
                    style={styles.tplChip}
                    onPress={() => handleSendAnnouncement(tpl)}
                  >
                    <Text style={styles.tplChipText}>{tpl}</Text>
                    <Ionicons name="send-outline" size={15} color={COLORS.primary} />
                  </TouchableOpacity>
                ))}
              </View>
              <View style={[styles.pillInputWrap, { width: '100%', marginTop: 4, marginBottom: 0 }]}>
                <TextInput
                  style={styles.pillInput}
                  placeholder="Özel duyuru yazın..."
                  placeholderTextColor={colors.textMuted}
                  value={announceText}
                  onChangeText={setAnnounceText}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 10, width: '100%', marginTop: 4 }}>
                <TouchableOpacity
                  style={[styles.lobbyFlatBtn, { flex: 1, height: 44 }]}
                  onPress={() => setAnnounceOpen(false)}
                >
                  <Text style={styles.lobbyFlatBtnText}>Kapat</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1, height: 44, marginBottom: 0 }]}
                  onPress={() => handleSendAnnouncement(announceText)}
                >
                  <Text style={styles.primaryBtnText}>Gönder</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {qrModalOpen && (
          <View style={styles.qrBackdrop}>
            <View style={styles.qrModal}>
              <Text style={styles.qrTitle}>Dinleyici Davet Et</Text>
              <Text style={styles.qrBigCode}>
                {step === 'broadcast_online' ? roomCode : (hotspotInfo?.ssid || 'Yerel Wi-Fi')}
              </Text>
              <OfflineQrCode
                value={step === 'broadcast_online' ? roomCode : `WIFI:T:WPA;S:${hotspotInfo?.ssid || 'Hotspot'};P:${hotspotInfo?.password || ''};;`}
                size={164}
              />
              {step === 'broadcast_offline' && hotspotInfo?.ssid ? (
                <View style={{ width: '100%', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, gap: 4, marginTop: 4 }}>
                  <Text style={{ fontSize: 12, color: colors.textMuted, textAlign: 'center' }}>
                    Ağ Adı: <Text style={{ fontWeight: '800', color: colors.text }} selectable>{hotspotInfo.ssid}</Text>
                  </Text>
                  {hotspotInfo.password ? (
                    <Text style={{ fontSize: 13, color: colors.textMuted, textAlign: 'center' }}>
                      Şifre: <Text style={{ fontWeight: '800', color: COLORS.primary }} selectable>{hotspotInfo.password}</Text>
                    </Text>
                  ) : null}
                  {hotspotInfo.ip ? (
                    <Text style={{ fontSize: 12, color: colors.textMuted, textAlign: 'center' }}>
                      Yerel IP: <Text style={{ fontWeight: '800', color: colors.text }} selectable>{hotspotInfo.ip}:{hotspotInfo.port || 3976}</Text>
                    </Text>
                  ) : null}
                </View>
              ) : null}
              {step === 'broadcast_online' && activeTour?.yedek_anahtar ? (
                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, marginTop: 4 }}
                  onPress={() => {
                    const yk = activeTour.yedek_anahtar;
                    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
                      navigator.clipboard.writeText(yk).catch(() => {});
                      showLeftToast(`Yedek Anahtar: ${yk} kopyalandı`, 'join');
                    } else {
                      Share.share({ message: `Yedek Anahtar: ${yk}` }).catch(() => {});
                    }
                  }}
                >
                  <Ionicons name="key-outline" size={16} color={COLORS.primary} />
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                    Yedek Anahtar: <Text style={{ color: COLORS.primary }}>{activeTour.yedek_anahtar}</Text>
                  </Text>
                  <Ionicons name="copy-outline" size={14} color={colors.textMuted} />
                </TouchableOpacity>
              ) : null}
              {isLive && isBleSupported() ? (
                <TouchableOpacity
                  style={{
                    width: '100%',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    backgroundColor: bleSharing ? '#EFF6FF' : '#F8FAFC',
                    borderWidth: 1,
                    borderColor: bleSharing ? '#93C5FD' : '#E2E8F0',
                    borderRadius: 12,
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    marginTop: 6,
                  }}
                  activeOpacity={0.82}
                  onPress={async () => {
                    try {
                      if (bleSharing) {
                        await stopBleRoomBroadcast();
                        setBleSharing(false);
                      } else {
                        await startBleRoomBroadcast({
                          mode: step === 'broadcast_online' ? 'online' : 'local',
                          code: roomCode,
                          ip: hotspotInfo?.ip || '192.168.43.1',
                          port: hotspotInfo?.port || 3976,
                        });
                        setBleSharing(true);
                      }
                    } catch (e) {
                      Alert.alert('Bluetooth Oda Yayını', e?.message || 'Bluetooth yayını başlatılamadı.');
                    }
                  }}
                >
                  <Ionicons name="bluetooth-outline" size={16} color={bleSharing ? '#1D4ED8' : '#141518'} />
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: bleSharing ? '#1D4ED8' : '#141518' }}>
                    {bleSharing ? 'Bluetooth Yayını Aktif · Durdur' : 'Bluetooth ile Yakındakilere Göster'}
                  </Text>
                </TouchableOpacity>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, width: '100%', marginTop: 6 }}>
                <TouchableOpacity
                  style={[styles.lobbyFlatBtn, { flex: 1, height: 46 }]}
                  onPress={() => setQrModalOpen(false)}
                >
                  <Text style={styles.lobbyFlatBtnText}>Kapat</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.lobbyFlatBtn, { flex: 1, height: 46 }]}
                  onPress={() => {
                    const codeVal = step === 'broadcast_online' ? roomCode : '192.168.43.1:3976';
                    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
                      navigator.clipboard.writeText(codeVal).catch(() => {});
                      showLeftToast(`${codeVal} kopyalandı`, 'join');
                    } else {
                      Share.share({ message: codeVal }).catch(() => {});
                    }
                  }}
                >
                  <Ionicons name="copy-outline" size={16} color={colors.text} />
                  <Text style={styles.lobbyFlatBtnText}>Kopyala</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1, height: 46, marginBottom: 0 }]}
                  onPress={() => Share.share({ message: `Düş Patikası Canlı Rehber Oda Kodu: ${roomCode}` }).catch(() => {})}
                >
                  <Text style={styles.primaryBtnText}>Paylaş</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* Yayını Bitir Onay Penceresi: Mola Ver vs Turu Tamamla */}
        {confirmEndOpen && (
          <View style={styles.qrBackdrop}>
            <View style={styles.qrModal}>
              <View style={styles.confirmIconWrap}>
                <Ionicons name="stop-circle-outline" size={28} color={COLORS.primary} />
              </View>
              <Text style={styles.qrTitle}>Yayını nasıl sonlandırmak istersiniz?</Text>
              <Text style={styles.confirmSub}>
                Mola verirseniz oda kodunuz açık kalır ve daha sonra tekrar yayın açabilirsiniz. Turu tamamlarsanız oda kalıcı olarak kapatılır.
              </Text>
              <View style={{ width: '100%', gap: 10, marginTop: 6 }}>
                <TouchableOpacity
                  style={{
                    width: '100%',
                    height: 48,
                    borderRadius: 14,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                  activeOpacity={0.85}
                  onPress={() => confirmAndEndBroadcast(false)}
                >
                  <Ionicons name="pause-circle-outline" size={18} color={colors.text} />
                  <Text style={styles.lobbyFlatBtnText}>Mola Ver / Yayını Duraklat</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryBtn, { width: '100%', height: 48, marginBottom: 0 }]}
                  onPress={() => confirmAndEndBroadcast(true)}
                >
                  <Ionicons name="checkmark-done-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Turu Tamamla (Odayı Kapat)</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{ paddingVertical: 8, alignItems: 'center' }}
                  onPress={() => setConfirmEndOpen(false)}
                >
                  <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.textMuted }}>Vazgeç</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* Yayın Sonu Özeti Penceresi */}
        {summaryData && (
          <View style={styles.qrBackdrop}>
            <View style={styles.qrModal}>
              <View style={[styles.confirmIconWrap, { backgroundColor: summaryData.completed ? '#E8F7EF' : '#FEF3C7' }]}>
                <Ionicons
                  name={summaryData.completed ? 'checkmark-circle' : 'pause-circle'}
                  size={28}
                  color={summaryData.completed ? '#15804E' : '#B45309'}
                />
              </View>
              <Text style={styles.qrTitle}>
                {summaryData.completed ? 'Tur Tamamlandı' : 'Yayına Mola Verildi'}
              </Text>
              <Text style={styles.confirmSub}>{summaryData.turAdi}</Text>

              <View style={styles.summaryGrid}>
                <View style={styles.summaryCell}>
                  <Text style={styles.summaryLabel}>Süre</Text>
                  <Text style={styles.summaryVal}>{summaryData.sure}</Text>
                </View>
                <View style={[styles.summaryCell, styles.summaryDivider]}>
                  <Text style={styles.summaryLabel}>Oda</Text>
                  <Text style={styles.summaryVal}>{summaryData.odaKodu}</Text>
                </View>
                <View style={[styles.summaryCell, styles.summaryDivider]}>
                  <Text style={styles.summaryLabel}>Dinleyici</Text>
                  <Text style={styles.summaryVal}>{summaryData.dinleyici}</Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10, width: '100%', marginTop: 6 }}>
                <TouchableOpacity
                  style={[styles.lobbyFlatBtn, { flex: 1, height: 46 }]}
                  onPress={() => {
                    setSummaryData(null);
                    onBack && onBack();
                  }}
                >
                  <Text style={styles.lobbyFlatBtnText}>Ana Sayfa</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1, height: 46, marginBottom: 0 }]}
                  onPress={() => {
                    setSummaryData(null);
                    onGoSessions && onGoSessions();
                  }}
                >
                  <Text style={styles.primaryBtnText}>Oturumlarım</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* Yayın İçi Mini Ayarlar Penceresi (⚙) */}
        {/* Rehber Ayarları & Araçlar Paneli (Düz ScrollView — Keşfet gibi akıcı) */}
        {settingsOpen && (
          <View style={styles.fullPanelOverlay}>
            <View style={styles.fullPanelHeader}>
              <TouchableOpacity style={styles.sheetIconBtn} onPress={() => setSettingsOpen(false)}>
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.sheetTitle, { flex: 1 }]}>Yayın Ayarları &amp; Araçlar</Text>
              <TouchableOpacity style={styles.sheetIconBtn} onPress={() => setSettingsOpen(false)}>
                <Ionicons name="close" size={18} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ flex: 1 }}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: 14, paddingBottom: 64 }}
            >
              <View style={styles.settingsCard}>
                <Text style={styles.settingsSection}>ODA KONTROLLERİ</Text>

                <View style={styles.settingsRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.settingsRowTitle}>Söz İstemeye İzin Ver</Text>
                    <Text style={styles.settingsRowSub}>Katılımcılar mikrofon söz hakkı isteyebilir</Text>
                  </View>
                  <FlatSwitch value={allowSpeakRequests} onValueChange={handleToggleSpeakPolicy} activeColor="#15804E" />
                </View>

                <View style={styles.settingsRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.settingsRowTitle}>Sohbet Kilidi</Text>
                    <Text style={styles.settingsRowSub}>Açıkken yalnızca rehber mesaj yazabilir</Text>
                  </View>
                  <FlatSwitch value={chatLocked} onValueChange={handleToggleChatLock} activeColor="#B45309" />
                </View>

                <View style={styles.settingsRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.settingsRowTitle}>Sohbet Hızlı Kısayolları</Text>
                    <Text style={styles.settingsRowSub}>Sohbette tek dokunuşlu hazır mesaj çubuğunu göster</Text>
                  </View>
                  <FlatSwitch
                    value={quickRepliesEnabled}
                    onValueChange={(val) => {
                      setQuickRepliesEnabled(val);
                      setStoredItem('dp_guide_quick_replies', val);
                    }}
                    activeColor="#15804E"
                  />
                </View>
              </View>

              <View style={styles.settingsCard}>
                <Text style={styles.settingsSection}>TOPLANMA GERİ SAYIMI (SERBEST ZAMAN)</Text>
                <TextInput
                  style={styles.settingsInput}
                  placeholder="Buluşma notu (ör: Otobüs önü / B Kapısı)"
                  placeholderTextColor={colors.textMuted}
                  value={timerLabel}
                  onChangeText={setTimerLabel}
                />
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {[15, 30, 45, 60].map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.timerPickBtn, timerMins === m && styles.timerPickBtnActive]}
                      onPress={() => {
                        setTimerMins(m);
                        handleStartMeetingTimer(m);
                      }}
                    >
                      <Text style={[styles.timerPickText, timerMins === m && { color: '#FFFFFF' }]}>{m} dk</Text>
                    </TouchableOpacity>
                  ))}
                  {meetingTimer && (
                    <TouchableOpacity
                      style={[styles.timerPickBtn, { backgroundColor: '#FEE2E2', borderColor: '#FECACA' }]}
                      onPress={handleClearMeetingTimer}
                    >
                      <Text style={[styles.timerPickText, { color: '#B91C1C' }]}>Sayacı Kapat</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <View style={styles.settingsCard}>
                <View style={styles.tplHeaderRow}>
                  <Text style={styles.settingsSection}>SABİT BİLGİ ŞERİDİ</Text>
                  {pinnedNotice ? (
                    <TouchableOpacity
                      onPress={() => {
                        setPinnedDraft('');
                        handleSavePinnedNotice('');
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.tplRestoreText}>Şeridi Kaldır</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <TextInput
                    style={[styles.settingsInput, styles.compactInput, { flex: 1 }]}
                    placeholder="Ör: Otobüs Plakası 34 DP 123 · Kapı B"
                    placeholderTextColor={colors.textMuted}
                    value={pinnedDraft}
                    onChangeText={setPinnedDraft}
                    maxLength={110}
                  />
                  <TouchableOpacity
                    style={[
                      styles.compactActionBtn,
                      !pinnedDraft.trim() && styles.compactActionBtnDisabled,
                    ]}
                    disabled={!pinnedDraft.trim()}
                    onPress={() => handleSavePinnedNotice(pinnedDraft)}
                  >
                    <Text
                      style={[
                        styles.compactActionBtnText,
                        !pinnedDraft.trim() && styles.compactActionBtnTextDisabled,
                      ]}
                    >
                      Sabitle
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.settingsCard}>
                <View style={styles.tplHeaderRow}>
                  <Text style={styles.settingsSection}>HIZLI MESAJ &amp; DUYURU ŞABLONLARI</Text>
                  {hasMissingDefaults && (
                    <TouchableOpacity onPress={handleRestoreDefaultTemplates} activeOpacity={0.7}>
                      <Text style={styles.tplRestoreText}>Varsayılanları Yükle</Text>
                    </TouchableOpacity>
                  )}
                </View>
                {!quickRepliesEnabled && (
                  <View style={styles.tplHintBox}>
                    <Ionicons name="information-circle-outline" size={14} color={colors.textMuted} />
                    <Text style={styles.tplHintText}>
                      Sohbet kısayolları kapalı. Açtığınızda seçili şablonlar görünür.
                    </Text>
                  </View>
                )}
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <TextInput
                    style={[styles.settingsInput, styles.compactInput, { flex: 1 }]}
                    placeholder="Ör: Kahvaltı 07:30'da başlıyor"
                    placeholderTextColor={colors.textMuted}
                    value={templateDraft}
                    onChangeText={setTemplateDraft}
                    maxLength={80}
                  />
                  <TouchableOpacity
                    style={[
                      styles.compactActionBtn,
                      !templateDraft.trim() && styles.compactActionBtnDisabled,
                    ]}
                    disabled={!templateDraft.trim()}
                    onPress={handleAddCustomTemplate}
                  >
                    <Text
                      style={[
                        styles.compactActionBtnText,
                        !templateDraft.trim() && styles.compactActionBtnTextDisabled,
                      ]}
                    >
                      Ekle
                    </Text>
                  </TouchableOpacity>
                </View>
                {quickTemplates.length > 0 ? (
                  <View style={styles.tplListWrap}>
                    {quickTemplates.map((tpl, idx) => (
                      <View
                        key={tpl.text}
                        style={[
                          styles.tplRow,
                          idx === quickTemplates.length - 1 && { borderBottomWidth: 0, paddingBottom: 2 },
                        ]}
                      >
                        <Text
                          style={[styles.tplRowText, !tpl.enabled && styles.tplRowTextDisabled]}
                          numberOfLines={2}
                        >
                          {tpl.text}
                        </Text>
                        <View style={styles.tplRowActions}>
                          <FlatSwitch
                            compact
                            value={tpl.enabled}
                            onValueChange={() => handleToggleQuickTemplate(tpl.text)}
                            activeColor="#15804E"
                          />
                          <TouchableOpacity
                            onPress={() => handleRemoveCustomTemplate(tpl.text)}
                            style={styles.tplDeleteBtn}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={{ fontSize: 12, color: colors.textMuted, lineHeight: 17 }}>
                    Aktif hızlı şablon bulunmuyor. Yukarıdan yeni ekleyebilir veya varsayılanları yükleyebilirsiniz.
                  </Text>
                )}
              </View>

              {!(activeTour?.instant_mode || Number(activeTour?.tur_id) === 0) && (
                <TouchableOpacity
                  style={styles.settingsCard}
                  activeOpacity={0.85}
                  onPress={() => {
                    setSettingsOpen(false);
                    setProgramOpen(true);
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Ionicons name="map-outline" size={22} color={COLORS.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.settingsRowTitle}>Tur Programı / Duraklar</Text>
                      <Text style={styles.settingsRowSub}>Atanan turun günlük gezi akışını görüntüle</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                  </View>
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>
        )}

        {/* Tur Programı Tam Ekran Paneli (Düz ScrollView) */}
        {programOpen && (
          <View style={styles.fullPanelOverlay}>
            <View style={styles.fullPanelHeader}>
              <TouchableOpacity style={styles.sheetIconBtn} onPress={() => setProgramOpen(false)}>
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.sheetTitle, { flex: 1 }]}>Tur Programı</Text>
              <TouchableOpacity style={styles.sheetIconBtn} onPress={() => setProgramOpen(false)}>
                <Ionicons name="close" size={18} color={colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView
              style={{ flex: 1 }}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 48, gap: 8 }}
            >
              <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text, marginBottom: 6 }}>
                {activeTour?.baslik || 'Tur Programı'}
              </Text>
              {(activeTour?.program || 'Bu tur için detaylı program metni bulunmuyor.')
                .split(/\n+/)
                .map((s) => s.trim())
                .filter(Boolean)
                .map((item, idx) => {
                  const isHeading = /^(TUR HAKKINDA|\d+\.\s*GÜN|[A-ZÇĞİÖŞÜ\s]{5,40})$/i.test(item) && item.length <= 60;
                  return (
                    <Text
                      key={`gp_${idx}`}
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

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <TouchableOpacity
        style={styles.backBtn}
        onPress={() => {
          if (step === 'register' || step === 'forgot' || step === 'forgot_sent') {
            setForgotStatus(null);
            setStep('online');
          } else if (step === 'broadcast_online' || step === 'broadcast_offline') {
            setStep('mode');
          } else if (step !== 'mode' && guideUser) {
            setStep('mode');
          } else if (onBack) {
            onBack();
          }
        }}
      >
        <Ionicons name="arrow-back" size={24} color={colors.text} />
      </TouchableOpacity>

      {step === 'mode' && (
        <View style={styles.wrap}>
          <Image source={{ uri: LOGO_URL }} style={{ width: 240, height: 68, resizeMode: 'contain', alignSelf: 'center', marginBottom: 16 }} />
          <Text style={styles.title}>Turu nasıl yürüteceksiniz?</Text>
          <Text style={styles.subtitle}>
            Rehber yayını için turu ve bağlantı yöntemini seçin.
          </Text>

          {assignedTours.length > 0 ? (
            <View style={{ marginBottom: 18 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textMuted, marginBottom: 8 }}>
                YAYIN YAPILACAK TUR
              </Text>
              <View style={{ gap: 8 }}>
                {assignedTours.map((t) => {
                  const isSel = activeTour?.atama_id ? activeTour.atama_id === t.atama_id : activeTour?.tur_id === t.tur_id;
                  return (
                    <TouchableOpacity
                      key={t.atama_id || t.tur_id}
                      activeOpacity={0.82}
                      onPress={() => {
                        setActiveTour(t);
                        setRoomCode(shortRoomCode(t.oda_kodu));
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingHorizontal: 14,
                        paddingVertical: 11,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: isSel ? COLORS.primary : '#E8ECF1',
                        backgroundColor: isSel ? '#FDF2F3' : '#FFFFFF',
                      }}
                    >
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text }} numberOfLines={1}>
                          {t.baslik}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: colors.textMuted, marginTop: 2 }}>
                          {t.tarih} · {t.grup_adi}
                        </Text>
                      </View>
                      <Ionicons
                        name={isSel ? 'checkmark-circle' : 'ellipse-outline'}
                        size={20}
                        color={isSel ? COLORS.primary : '#CBD5E1'}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : (
            <View
              style={{
                marginBottom: 18,
                backgroundColor: colors.surface,
                borderColor: '#E8ECF1',
                borderWidth: 1,
                borderRadius: 14,
                paddingHorizontal: 14,
                paddingVertical: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: '#E8ECF1',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="calendar-outline" size={18} color={colors.textMuted} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                  Aktif veya yaklaşan atanmış turunuz bulunmuyor.
                </Text>
              </View>
            </View>
          )}

          <TouchableOpacity
            style={[styles.primaryBtn, guideUser && (assignedTours.length === 0 || !activeTour) && { opacity: 0.45 }]}
            onPress={() => {
              if (guideUser && (assignedTours.length === 0 || !activeTour)) {
                Alert.alert('Aktif Tur Yok', 'Canlı yayın başlatabilmek için aktif veya yaklaşan bir tur atamanız bulunmalıdır.');
                return;
              }
              setStep(guideUser ? 'broadcast_online' : 'online');
            }}
            activeOpacity={0.85}
          >
            <View style={styles.btnInner}>
              <Ionicons name="cloud-outline" size={18} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Çevrimiçi Yayın →</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secondaryBtn, guideUser && (assignedTours.length === 0 || !activeTour) && { opacity: 0.45 }]}
            onPress={() => {
              if (guideUser && (assignedTours.length === 0 || !activeTour)) {
                Alert.alert('Aktif Tur Yok', 'Çevrimdışı yayın başlatabilmek için aktif veya yaklaşan bir tur atamanız bulunmalıdır.');
                return;
              }
              setStep(guideUser ? 'broadcast_offline' : 'offline');
            }}
            activeOpacity={0.85}
          >
            <View style={styles.btnInner}>
              <Ionicons name="wifi-outline" size={18} color={colors.text} />
              <Text style={styles.secondaryBtnText}>Çevrimdışı (Hotspot)</Text>
            </View>
          </TouchableOpacity>

          {guideUser ? (
            <TouchableOpacity
              style={[styles.secondaryBtn, { borderColor: COLORS.primary, backgroundColor: isDark ? 'rgba(225,29,72,0.14)' : '#FFF1F2', marginTop: 2 }]}
              onPress={() => setStep('instant_pick')}
              activeOpacity={0.85}
            >
              <View style={styles.btnInner}>
                <Ionicons name="flash-outline" size={18} color={COLORS.primary} />
                <Text style={[styles.secondaryBtnText, { color: COLORS.primary }]}>Tursuz Anlık Yayın →</Text>
              </View>
            </TouchableOpacity>
          ) : null}
        </View>
      )}

      {step === 'instant_pick' && (
        <View style={styles.wrap}>
          <Image source={{ uri: LOGO_URL }} style={{ width: 240, height: 68, resizeMode: 'contain', alignSelf: 'center', marginBottom: 16 }} />
          <Text style={styles.title}>Tursuz Anlık Yayın</Text>
          <Text style={styles.subtitle}>
            Planlı bir tur seçmeden grubunuzla hemen sesli yayın başlatmak için bağlantı yöntemini seçin.
          </Text>

          <TouchableOpacity
            style={styles.primaryBtn}
            activeOpacity={0.85}
            onPress={() => {
              setActiveTour({
                atama_id: 0,
                tur_id: 0,
                baslik: 'Tursuz Anlık Yayın',
                grup_adi: 'Anlık Grup',
                oda_kodu: '',
                yedek_anahtar: '',
                instant_mode: true,
              });
              setRoomCode('');
              setStep('broadcast_online');
            }}
          >
            <View style={styles.btnInner}>
              <Ionicons name="cloud-outline" size={18} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Çevrimiçi Yayın →</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryBtn}
            activeOpacity={0.85}
            onPress={() => {
              const code = String(Math.floor(1000 + Math.random() * 9000));
              setActiveTour({
                atama_id: 0,
                tur_id: 0,
                baslik: 'Tursuz Anlık Yayın',
                grup_adi: 'Anlık Grup',
                oda_kodu: `DP-${code}`,
                yedek_anahtar: '',
                instant_mode: true,
              });
              setRoomCode(code);
              setStep('broadcast_offline');
            }}
          >
            <View style={styles.btnInner}>
              <Ionicons name="wifi-outline" size={18} color={colors.text} />
              <Text style={styles.secondaryBtnText}>Çevrimdışı (Hotspot) →</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secondaryBtn, { backgroundColor: colors.card, borderWidth: 0, marginTop: 4 }]}
            activeOpacity={0.75}
            onPress={() => setStep('lobby')}
          >
            <Text style={[styles.secondaryBtnText, { color: colors.textMuted }]}>← Geri Dön</Text>
          </TouchableOpacity>
        </View>
      )}

      {(step === 'online' || step === 'offline') && (
        <View style={styles.wrap}>
          <Image source={{ uri: LOGO_URL }} style={{ width: 240, height: 68, resizeMode: 'contain', alignSelf: 'center', marginBottom: 20 }} />
          <Text style={styles.title}>
            {step === 'online' ? 'Rehber Girişi' : 'Çevrimdışı (Hotspot) Yayın'}
          </Text>
          <Text style={styles.subtitle}>
            {step === 'online'
              ? 'Rehber hesabınızla giriş yaparak turlarınızı ve canlı rehberlik işlemlerinizi yönetin.'
              : 'Telefonunuzun Wi-Fi hotspotunu açıp katılımcıların bağlanmasını sağlayın.'}
          </Text>

          <View style={[styles.pillInputWrap, SHADOWS.card]}>
            <Ionicons name="mail-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={styles.pillInput}
              placeholder="Rehber E-Posta"
              placeholderTextColor={colors.textMuted}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          <View style={styles.pillInputWrap}>
            <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={styles.pillInput}
              placeholder="Şifre"
              placeholderTextColor={colors.textMuted}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPass}
            />
            <TouchableOpacity onPress={() => setShowPass(!showPass)} style={{ padding: 4 }}>
              <Ionicons name={showPass ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.forgotWrap}
            onPress={() => {
              setAuthError('');
              setForgotStatus(null);
              setStep('forgot');
            }}
          >
            <Text style={styles.forgotText}>Şifremi Unuttum?</Text>
          </TouchableOpacity>

          {authError ? (
            <View style={{ backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 10, padding: 10, marginBottom: 12 }}>
              <Text style={{ color: '#DC2626', fontSize: 13, fontWeight: '600', textAlign: 'center' }}>{authError}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.pillBtn, authLoading && { opacity: 0.7 }]}
            onPress={handleGuideAuth}
            disabled={authLoading}
            activeOpacity={0.85}
          >
            <Text style={styles.pillBtnText}>
              {authLoading ? 'Giriş Yapılıyor...' : 'Giriş Yap ve Devam Et →'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.switchWrap} onPress={() => setStep('register')}>
            <Text style={styles.switchMuted}>
              Rehber hesabınız yok mu? <Text style={styles.switchLink}>Rehber Başvurusu Yap</Text>
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {step === 'forgot_sent' && (
        <View style={[styles.wrap, { alignItems: 'center', paddingVertical: 24, gap: 16 }]}>
          <Text style={styles.title}>E-Postanızı Kontrol Edin</Text>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', marginVertical: 6 }}>
            <Ionicons name="checkmark" size={38} color="#FFFFFF" />
          </View>
          <Text style={[styles.subtitle, { marginBottom: 4 }]}>
            Şifre sıfırlama bağlantısı e-posta adresinize gönderildi. Bağlantı 10 dakika geçerlidir.
          </Text>
          <TouchableOpacity
            style={[styles.pillBtn, { width: '100%', marginTop: 12 }]}
            onPress={() => setStep('online')}
            activeOpacity={0.85}
          >
            <Text style={styles.pillBtnText}>Rehber Girişine Dön</Text>
          </TouchableOpacity>
        </View>
      )}

      {step === 'forgot' && (
        <View style={styles.wrap}>
          <Image source={{ uri: LOGO_URL }} style={{ width: 240, height: 68, resizeMode: 'contain', alignSelf: 'center', marginBottom: 20 }} />
          <Text style={styles.title}>Şifremi Unuttum</Text>
          <Text style={styles.subtitle}>
            Kayıtlı rehber e-posta adresinizi girin, şifre sıfırlama bağlantısı gönderelim.
          </Text>

          <View style={styles.pillInputWrap}>
            <Ionicons name="mail-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={styles.pillInput}
              value={email}
              onChangeText={setEmail}
              placeholder="Kayıtlı Rehber E-Posta Adresiniz"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
            />
          </View>

          {forgotStatus && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: 10,
                padding: 12,
                marginBottom: 12,
                borderRadius: 12,
                backgroundColor:
                  forgotStatus.type === 'error'
                    ? '#FEF2F2'
                    : forgotStatus.type === 'success'
                    ? '#ECFDF5'
                    : '#F8FAFC',
                borderWidth: 1,
                borderColor:
                  forgotStatus.type === 'error'
                    ? '#FECACA'
                    : forgotStatus.type === 'success'
                    ? '#A7F3D0'
                    : '#E2E8F0',
              }}
            >
              <Ionicons
                name={
                  forgotStatus.type === 'error'
                    ? 'alert-circle'
                    : forgotStatus.type === 'success'
                    ? 'checkmark-circle'
                    : 'information-circle'
                }
                size={22}
                color={
                  forgotStatus.type === 'error'
                    ? '#DC2626'
                    : forgotStatus.type === 'success'
                    ? '#059669'
                    : COLORS.textMuted
                }
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontSize: 13.5,
                    fontWeight: '700',
                    color:
                      forgotStatus.type === 'error'
                        ? '#991B1B'
                        : forgotStatus.type === 'success'
                        ? '#065F46'
                        : COLORS.text,
                    marginBottom: 2,
                  }}
                >
                  {forgotStatus.type === 'error'
                    ? 'Hata'
                    : forgotStatus.type === 'success'
                    ? 'Sıfırlama Bağlantısı Gönderildi'
                    : 'İşlem Sürüyor'}
                </Text>
                <Text
                  style={{
                    fontSize: 12.5,
                    color:
                      forgotStatus.type === 'error'
                        ? '#B91C1C'
                        : forgotStatus.type === 'success'
                        ? '#047857'
                        : COLORS.textMuted,
                    lineHeight: 18,
                  }}
                >
                  {forgotStatus.text}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setForgotStatus(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons
                  name="close"
                  size={18}
                  color={
                    forgotStatus.type === 'error'
                      ? '#DC2626'
                      : forgotStatus.type === 'success'
                      ? '#059669'
                      : COLORS.textMuted
                  }
                />
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity
            style={[styles.pillBtn, forgotLoading && { opacity: 0.7 }]}
            onPress={handleGuideForgot}
            disabled={forgotLoading}
            activeOpacity={0.85}
          >
            {forgotLoading ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color="#FFFFFF" />
                <Text style={styles.pillBtnText}>Gönderiliyor...</Text>
              </View>
            ) : (
              <Text style={styles.pillBtnText}>Sıfırlama Bağlantısı Gönder</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.switchWrap} onPress={() => setStep('online')}>
            <Text style={styles.switchLink}>← Rehber Girişine Dön</Text>
          </TouchableOpacity>
        </View>
      )}

      {step === 'register' && (
        <View style={styles.wrap}>
          <Text style={styles.title}>Rehber Başvuru Formu</Text>
          <Text style={styles.subtitle}>
            Düş Patikası profesyonel rehber ekibine katılmak için bilgilerinizi doldurun.
          </Text>

          <View style={styles.pillInputWrap}>
            <Ionicons name="person-outline" size={18} color={colors.textMuted} />
            <TextInput style={styles.pillInput} placeholder="Ad Soyad *" placeholderTextColor={colors.textMuted} value={adSoyad} onChangeText={setAdSoyad} />
          </View>
          <View style={styles.pillInputWrap}>
            <Ionicons name="mail-outline" size={18} color={colors.textMuted} />
            <TextInput style={styles.pillInput} placeholder="E-Posta Adresi *" placeholderTextColor={colors.textMuted} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          </View>
          <View style={styles.pillInputWrap}>
            <Ionicons name="call-outline" size={18} color={colors.textMuted} />
            <TextInput style={styles.pillInput} placeholder="05XX XXX XX XX *" placeholderTextColor={colors.textMuted} value={telefon} onChangeText={formatPhone} keyboardType="phone-pad" maxLength={14} />
          </View>
          <View style={styles.pillInputWrap}>
            <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
            <TextInput style={styles.pillInput} placeholder="Şifre (En az 6 karakter) *" placeholderTextColor={colors.textMuted} value={password} onChangeText={setPassword} secureTextEntry={!showPass} />
            <TouchableOpacity onPress={() => setShowPass(!showPass)} style={{ padding: 4 }}>
              <Ionicons name={showPass ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
          <View style={styles.pillInputWrap}>
            <Ionicons name="location-outline" size={18} color={colors.textMuted} />
            <TextInput style={styles.pillInput} placeholder="Şehir" placeholderTextColor={colors.textMuted} value={sehir} onChangeText={setSehir} />
          </View>
          <View style={styles.pillInputWrap}>
            <Ionicons name="briefcase-outline" size={18} color={colors.textMuted} />
            <TextInput style={styles.pillInput} placeholder="Deneyim (Yıl)" placeholderTextColor={colors.textMuted} value={deneyim} onChangeText={setDeneyim} keyboardType="number-pad" />
          </View>
          <View style={styles.pillInputWrap}>
            <Ionicons name="language-outline" size={18} color={colors.textMuted} />
            <TextInput style={styles.pillInput} placeholder="Bildiğiniz Diller (Örn: Türkçe, İngilizce)" placeholderTextColor={colors.textMuted} value={diller} onChangeText={setDiller} />
          </View>
          <View style={styles.pillInputWrap}>
            <Ionicons name="compass-outline" size={18} color={colors.textMuted} />
            <TextInput style={styles.pillInput} placeholder="Uzmanlık Alanları / Bölgeler" placeholderTextColor={colors.textMuted} value={uzmanlik} onChangeText={setUzmanlik} />
          </View>

          <TouchableOpacity style={styles.gCheckRow} onPress={() => setGKullanimOnay(!gKullanimOnay)}>
            <Ionicons name={gKullanimOnay ? 'checkbox' : 'square-outline'} size={20} color={gKullanimOnay ? COLORS.primary : COLORS.textMuted} />
            <Text style={styles.gCheckText}>
              <Text style={styles.gCheckLink} onPress={() => { setGContractScrolled(false); setGContractModal('kullanim'); }}>Kullanım Koşulları</Text>'nı okudum, kabul ediyorum. *
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.gCheckRow} onPress={() => setGKvkkOnay(!gKvkkOnay)}>
            <Ionicons name={gKvkkOnay ? 'checkbox' : 'square-outline'} size={20} color={gKvkkOnay ? COLORS.primary : COLORS.textMuted} />
            <Text style={styles.gCheckText}>
              <Text style={styles.gCheckLink} onPress={() => { setGContractScrolled(false); setGContractModal('kvkk'); }}>KVKK Aydınlatma Metni</Text>'ni okudum, onaylıyorum. *
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.gCheckRow} onPress={() => setGTicariOnay(!gTicariOnay)}>
            <Ionicons name={gTicariOnay ? 'checkbox' : 'square-outline'} size={20} color={gTicariOnay ? COLORS.primary : COLORS.textMuted} />
            <Text style={styles.gCheckText}>
              {gContracts.sirket_unvani || 'Düş Patikası Turizm'} tarafından kampanya ve bilgilendirme amaçlı{' '}
              <Text style={styles.gCheckLink} onPress={() => { setGContractScrolled(false); setGContractModal('ticari'); }}>Ticari Elektronik İleti</Text>{' '}
              gönderilmesini onaylıyorum. *
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.pillBtn, submitting && { opacity: 0.6 }]}
            disabled={submitting}
            onPress={handleGuideRegister}
            activeOpacity={0.85}
          >
            <Text style={styles.pillBtnText}>{submitting ? 'Gönderiliyor...' : 'Başvuruyu Gönder →'}</Text>
          </TouchableOpacity>

          <Modal visible={!!gContractModal} transparent animationType="slide" onRequestClose={() => setGContractModal(null)}>
            <View style={styles.sheetBackdropModal}>
              <View style={styles.sheetCard}>
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetTitle}>
                    {gContractModal === 'kvkk'
                      ? 'KVKK Aydınlatma Metni'
                      : gContractModal === 'ticari'
                      ? 'Ticari Elektronik İleti Onayı'
                      : 'Kullanım Koşulları'}
                  </Text>
                  <TouchableOpacity style={styles.sheetIconBtn} onPress={() => setGContractModal(null)}>
                    <Ionicons name="close" size={18} color={colors.text} />
                  </TouchableOpacity>
                </View>
                <ScrollView
                  style={{ height: 300, marginBottom: 14 }}
                  scrollEventThrottle={16}
                  onContentSizeChange={(w, h) => {
                    if (h <= 300) setGContractScrolled(true);
                  }}
                  onScroll={(e) => {
                    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
                    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 60) {
                      setGContractScrolled(true);
                    }
                  }}
                >
                  <Text style={{ fontSize: 13.5, color: '#334155', lineHeight: 20 }}>
                    {gContractModal === 'kvkk'
                      ? (gContracts.kvkk || 'KVKK metni yükleniyor...')
                      : gContractModal === 'ticari'
                      ? (gContracts.ticari_ileti || `${gContracts.sirket_unvani || 'Düş Patikası Turizm'} tarafından tarafınıza bilgilendirme amaçlı ticari elektronik ileti gönderilmesine onay vermektesiniz.`)
                      : (gContracts.kullanim || 'Kullanım koşulları yükleniyor...')}
                  </Text>
                </ScrollView>
                <TouchableOpacity
                  style={[styles.pillBtn, !gContractScrolled && { opacity: 0.45 }]}
                  disabled={!gContractScrolled}
                  onPress={() => {
                    if (gContractModal === 'kvkk') setGKvkkOnay(true);
                    if (gContractModal === 'kullanim') setGKullanimOnay(true);
                    if (gContractModal === 'ticari') setGTicariOnay(true);
                    setGContractModal(null);
                  }}
                >
                  <Text style={styles.pillBtnText}>Okudum, Anlıyorum ve Kabul Ediyorum</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
        </View>
      )}

      {step === 'guest' && (
        <View style={styles.wrap}>
          <Text style={styles.title}>Odaya Katıl</Text>
          <Text style={styles.subtitle}>Rehberinizden aldığınız oda kodunu girin.</Text>

          <View style={[styles.pillInputWrap, SHADOWS.card]}>
            <Ionicons name="key-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={styles.pillInput}
              placeholder="Örn: DP-4829"
              placeholderTextColor={colors.textMuted}
              value={roomCode}
              onChangeText={setRoomCode}
              autoCapitalize="characters"
            />
          </View>

          <TouchableOpacity
            style={styles.pillBtn}
            onPress={() => onJoinRoom && onJoinRoom(roomCode)}
            activeOpacity={0.85}
          >
            <Text style={styles.pillBtnText}>Yayına Katıl →</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const createStyles = (colors, isDark) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.card },
  content: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 40, flexGrow: 1, justifyContent: 'center' },
  backBtn: { position: 'absolute', top: 20, left: 20, padding: 6, zIndex: 10 },
  wrap: { width: '100%', marginTop: 24 },
  title: { fontSize: 22, fontWeight: '700', color: colors.text, textAlign: 'center', marginBottom: 8 },
  subtitle: { fontSize: 13.5, color: colors.textMuted, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  btnInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    height: 52,
    borderRadius: 14,
    marginBottom: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '700' },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    height: 52,
    borderRadius: 14,
    marginBottom: 10,
  },
  secondaryBtnText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  pillInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
    marginBottom: 12,
  },
  pillInput: { flex: 1, height: 46, fontSize: 13.5, fontWeight: '600', color: colors.text, outlineStyle: 'none' },
  pillBtn: {
    backgroundColor: COLORS.primary,
    height: 50,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  pillBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  forgotWrap: { alignSelf: 'flex-end', marginBottom: 14, marginTop: -2 },
  forgotText: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  switchWrap: { marginTop: 18, alignItems: 'center' },
  switchMuted: { fontSize: 13, color: colors.textMuted },
  switchLink: { color: COLORS.primary, fontWeight: '700' },
  lobbyTopBar: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  lobbyHeaderBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  lobbyHeaderTitle: { fontSize: 16, fontWeight: '700', color: colors.text, letterSpacing: -0.2 },
  lobbyCodeChip: {
    backgroundColor: '#FDECEF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  lobbyCodeChipText: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  lobbyCardMuted: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  lobbyRowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lobbyStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECEFF3',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  lobbyStatusBadgeLive: { backgroundColor: '#E8F7EF' },
  lobbyDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#64748B' },
  lobbyDotLive: { backgroundColor: '#15804E' },
  lobbyStatusText: { fontSize: 11.5, fontWeight: '700', color: colors.textMuted },
  lobbyStatusTextLive: { color: '#15804E' },
  lobbyModeTag: { fontSize: 11.5, fontWeight: '600', color: colors.textMuted },
  lobbyTourTitle: { fontSize: 15.5, fontWeight: '800', color: colors.text, lineHeight: 21 },
  lobbyTourMeta: { fontSize: 12, color: colors.textMuted },
  lobbyCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    gap: 8,
  },
  waitingWaveStage: {
    width: 82,
    height: 82,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  waitingWaveRing: {
    position: 'absolute',
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    backgroundColor: 'rgba(148, 163, 184, 0.14)',
  },
  waitingIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waitingTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.2,
  },
  waitingCodeInline: {
    fontWeight: '800',
    color: colors.text,
  },
  codePillBox: {
    width: '100%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    marginVertical: 4,
    gap: 2,
  },
  lobbyEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: colors.textMuted },
  lobbyBigCode: { fontSize: 28, fontWeight: '800', letterSpacing: 4, color: COLORS.primary },
  lobbyHint: { fontSize: 12, color: colors.textMuted, textAlign: 'center', lineHeight: 17, marginBottom: 4 },
  lobbyActionPair: { flexDirection: 'row', gap: 10, width: '100%' },
  lobbyFlatBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  lobbyFlatBtnText: { fontSize: 13, fontWeight: '700', color: colors.text },
  lobbyMicCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 14,
  },
  lobbyMicCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lobbyMicCircleLive: { backgroundColor: COLORS.primary },
  lobbyMicCircleMuted: { backgroundColor: '#FEF3C7' },
  lobbyMicTitle: { fontSize: 14.5, fontWeight: '800', color: colors.text, marginBottom: 3 },
  lobbyMicSub: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  liveStudioCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  liveTimerLabel: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1, color: colors.textMuted, marginBottom: 4 },
  liveTimerBig: { fontSize: 36, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'], marginBottom: 14 },
  liveMicStage: {
    width: 132,
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  liveWaveRing: {
    position: 'absolute',
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: 'rgba(200, 30, 50, 0.12)',
  },
  liveMicOrb: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveMicOrbMuted: {
    backgroundColor: '#FEF3C7',
    borderWidth: 2,
    borderColor: '#FDE68A',
  },
  eqRow: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4.5,
    marginBottom: 12,
  },
  eqBar: {
    width: 3.5,
    borderRadius: 2,
  },
  liveMicStateText: { fontSize: 15.5, fontWeight: '800', color: colors.text, marginBottom: 3 },
  liveMicHint: { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  liveStatPill: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  qrBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  qrModal: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 22,
    width: '100%',
    alignItems: 'center',
    gap: 12,
  },
  qrTitle: { fontSize: 16, fontWeight: '800', color: colors.text, textAlign: 'center' },
  qrBigCode: { fontSize: 22, fontWeight: '800', color: COLORS.primary, letterSpacing: 2 },
  confirmIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FDECEF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmSub: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
  summaryGrid: {
    width: '100%',
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 12,
    marginVertical: 4,
  },
  summaryCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  summaryDivider: {
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
  },
  summaryLabel: { fontSize: 11, color: colors.textMuted },
  summaryVal: { fontSize: 13.5, fontWeight: '800', color: colors.text },
  liveTopControls: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  micModeSeg: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 11,
    padding: 3,
    gap: 2,
  },
  micModeBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  micModeBtnActive: {
    backgroundColor: colors.card,
  },
  micModeText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  micModeTextActive: { color: colors.text, fontWeight: '700' },
  liveMicOrbIdle: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
  },
  listenerSummaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  avatarStack: { flexDirection: 'row', alignItems: 'center' },
  stackCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stackInitial: { fontSize: 11, fontWeight: '800' },
  listenerSummaryTitle: { fontSize: 13.5, fontWeight: '800', color: colors.text },
  listenerSummarySub: { fontSize: 11.5, color: colors.textMuted },
  handBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  handBadgeText: { fontSize: 11, fontWeight: '700', color: '#B45309' },
  leftToastPill: {
    position: 'absolute',
    left: 18,
    bottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(20, 21, 24, 0.92)',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
    zIndex: 30,
  },
  leftToastDot: { width: 7, height: 7, borderRadius: 4 },
  leftToastText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  sheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
    zIndex: 40,
  },
  sheetCard: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  sheetIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: colors.textMuted,
    marginBottom: 8,
  },
  handRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 10,
  },
  handRowName: { fontSize: 13.5, fontWeight: '700', color: colors.text },
  handRowSub: { fontSize: 11.5, color: colors.textMuted },
  grantBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  grantBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  revokeBtn: {
    backgroundColor: '#141518',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  revokeBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  revokeAllBtn: {
    backgroundColor: '#FDECEF',
    borderWidth: 1,
    borderColor: '#FECDD3',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  revokeAllBtnText: { fontSize: 11, fontWeight: '700', color: COLORS.primary },
  avatarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingBottom: 12,
  },
  gridItem: {
    width: '31%',
    alignItems: 'center',
    gap: 5,
    marginBottom: 6,
  },
  gridCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  gridInitial: { fontSize: 16, fontWeight: '800' },
  sheetBackdropModal: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.36)',
    justifyContent: 'flex-end',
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
  listenerSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 38,
    marginBottom: 12,
  },
  listenerSearchInput: {
    flex: 1,
    fontSize: 13,
    color: colors.text,
  },
  gCheckRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  gCheckText: {
    flex: 1,
    fontSize: 12.5,
    color: colors.textMuted,
    lineHeight: 18,
  },
  gCheckLink: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  signalMiniBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridName: { fontSize: 11.5, fontWeight: '600', color: colors.text, textAlign: 'center' },
  listRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tplChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  tplChipText: { fontSize: 13, fontWeight: '600', color: colors.text, flex: 1, paddingRight: 8 },
  tplHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  tplRestoreText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  tplHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  tplHintText: {
    flex: 1,
    fontSize: 11.5,
    color: colors.textMuted,
    lineHeight: 16,
  },
  tplListWrap: {
    marginTop: 4,
  },
  tplRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 10,
  },
  tplRowText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.text,
    lineHeight: 18,
  },
  tplRowTextDisabled: {
    color: '#94A3B8',
    fontWeight: '500',
  },
  tplRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tplDeleteBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactInput: {
    height: 40,
    borderRadius: 10,
    fontSize: 13,
  },
  compactActionBtn: {
    height: 40,
    paddingHorizontal: 15,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactActionBtnDisabled: {
    backgroundColor: '#E2E8F0',
  },
  compactActionBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  compactActionBtnTextDisabled: {
    color: '#94A3B8',
  },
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
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  lostAlertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 14,
    padding: 12,
  },
  lostAlertTitle: { fontSize: 13.5, fontWeight: '800', color: '#991B1B' },
  lostAlertSub: { fontSize: 11.5, color: '#B91C1C' },
  lostAlertBtn: {
    backgroundColor: '#B91C1C',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  lostAlertBtnText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  activeMetaStrip: { gap: 8 },
  timerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  timerChipText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#92400E' },
  pinnedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  pinnedChipText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#1E40AF' },
  settingsCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  settingsSection: { fontSize: 11.5, fontWeight: '800', color: colors.textMuted, letterSpacing: 0.4 },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  settingsRowTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  settingsRowSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  togglePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  togglePillOn: { backgroundColor: '#15804E', borderColor: '#15804E' },
  togglePillWarn: { backgroundColor: '#B45309', borderColor: '#B45309' },
  togglePillText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  settingsInput: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 13.5,
    color: colors.text,
  },
  timerPickBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  timerPickBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  timerPickText: { fontSize: 13, fontWeight: '700', color: colors.text },
});
