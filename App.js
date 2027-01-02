import React, { useState, useEffect } from 'react';
import { SafeAreaView, StatusBar, View, TouchableOpacity, Text, TextInput, StyleSheet, Alert, Platform, AppState, NativeModules, BackHandler } from 'react-native';

if (Platform.OS === 'web') {
  Text.defaultProps = Text.defaultProps || {};
  Text.defaultProps.style = { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" };
  TextInput.defaultProps = TextInput.defaultProps || {};
  TextInput.defaultProps.style = { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" };
}
import { Ionicons } from '@expo/vector-icons';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { COLORS, ThemeProvider, useTheme } from './src/theme';
import { api } from './src/api';
import { getStoredItem, setStoredItem, removeStoredItems } from './src/storage';
import { registerForPushNotificationsAsync, subscribeNotificationResponses } from './src/pushNotifications';
import { flushPendingRatings } from './src/utils/pendingRatings';
import WelcomeScreen from './src/screens/WelcomeScreen';
import HomeScreen from './src/screens/HomeScreen';
import ToursScreen from './src/screens/ToursScreen';
import TourDetailScreen from './src/screens/TourDetailScreen';
import ReservationScreen from './src/screens/ReservationScreen';
import GuideAudioScreen from './src/screens/GuideAudioScreen';
import GuideHomeScreen from './src/screens/GuideHomeScreen';
import GuideToursScreen from './src/screens/GuideToursScreen';
import GuideSessionsScreen from './src/screens/GuideSessionsScreen';
import GuideParticipantsScreen from './src/screens/GuideParticipantsScreen';
import GuestLiveScreen from './src/screens/GuestLiveScreen';
import AccountScreen from './src/screens/AccountScreen';

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

function AppContent() {
  const { isDark, colors } = useTheme();
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap';
      document.head.appendChild(link);
      const style = document.createElement('style');
      style.innerHTML = "body, input, textarea, button, .css-text-146c3p1:not([style*='ionicons']) { font-family: 'Plus Jakarta Sans', system-ui, sans-serif !important; }";
      document.head.appendChild(style);
      document.body.style.fontFamily = "'Plus Jakarta Sans', system-ui, sans-serif";
    }
  }, []);

  const [authReady, setAuthReady] = useState(Platform.OS === 'web');
  const [showWelcome, setShowWelcome] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return !window.localStorage.getItem('dp_mobile_user');
      }
    } catch {}
    return true;
  });
  const [selectedCat, setSelectedCat] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTrigger, setFilterTrigger] = useState(0);
  const [activeTourId, setActiveTourId] = useState(null);
  const [bookingTour, setBookingTour] = useState(null);
  const [broadcastTour, setBroadcastTour] = useState(null);
  const [resumeSession, setResumeSession] = useState(null);
  const [guideLiveActive, setGuideLiveActive] = useState(false);
  const [guestLiveActive, setGuestLiveActive] = useState(false);
  const [pendingLiveMethod, setPendingLiveMethod] = useState(null);
  const [pendingRoomCode, setPendingRoomCode] = useState('');
  const [user, setUserState] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('dp_mobile_user');
        return saved ? JSON.parse(saved) : null;
      }
    } catch {}
    return null;
  });
  const [tab, setTab] = useState(() => (user?.isGuide ? 'guide_home' : 'home'));

  useEffect(() => {
    flushPendingRatings(api.rateGuide, user?.token || '');
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        flushPendingRatings(api.rateGuide, user?.token || '');
      }
    });
    return () => sub?.remove?.();
  }, [user?.token]);

  useEffect(() => {
    if (Platform.OS !== 'web') {
      getStoredItem('dp_mobile_user')
        .then((saved) => {
          if (saved) {
            setUserState(saved);
            setShowWelcome(false);
            if (saved.isGuide) {
              setTab('guide_home');
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          setAuthReady(true);
        });
    }
  }, []);

  useEffect(() => {
    return subscribeNotificationResponses((data) => {
      const t = String(data?.type || '');
      if (t === 'live_started' && data?.room_code) {
        setPendingLiveMethod('code');
        setPendingRoomCode(String(data.room_code));
        setTab('live');
      } else if (t === 'tour_assigned') {
        setTab('guide_tours');
      } else if (t === 'reservation_status') {
        setTab('account');
      } else if (t === 'campaign') {
        if (Number(data?.campaign_id) > 0) {
          api.trackPushClick(Number(data.campaign_id)).catch(() => {});
        }
        setShowWelcome(false);
        const act = String(data?.action || 'home');
        if (act === 'tour' && Number(data?.tur_id) > 0) {
          setActiveTourId(Number(data.tur_id));
        } else if (act === 'tours') {
          setTab('tours');
        } else if (act === 'live') {
          setTab('live');
        } else {
          setTab('home');
        }
      }
    });
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' && user?.token) {
      registerForPushNotificationsAsync(user.token);
      if (user?.isGuide) {
        (async () => {
          try {
            let devId = await getStoredItem('dp_device_id');
            if (!devId) {
              devId = 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
              await setStoredItem('dp_device_id', devId);
            }
            const devName =
              Device.modelName ||
              Device.deviceName ||
              (Platform.OS === 'ios' ? 'iPhone' : 'Android Telefon');
            await api.registerGuideDevice(user.token, {
              device_id: devId,
              device_name: devName,
              platform: Platform.OS,
            });
          } catch {}
        })();
      }
    }
  }, [user?.token, user?.isGuide]);

  useEffect(() => {
    const verCmp = (a, b) => {
      const pa = String(a || '0').split('.').map((n) => parseInt(n, 10) || 0);
      const pb = String(b || '0').split('.').map((n) => parseInt(n, 10) || 0);
      for (let i = 0; i < 3; i++) {
        if ((pa[i] || 0) < (pb[i] || 0)) return -1;
        if ((pa[i] || 0) > (pb[i] || 0)) return 1;
      }
      return 0;
    };
    const curVer = Constants?.expoConfig?.version || Constants?.manifest?.version || '1.0.0';
    api.appVersion().then((res) => {
      if (!res?.ok) return;
      const latest = res.latest_version || res.min_version || '1.0.0';
      if (verCmp(curVer, latest) < 0) {
        Alert.alert('Güncelleme Mevcut', res.message || `Yeni sürüm (v${latest}) yayınlandı.`);
      }
    }).catch(() => {});
  }, []);

  const setUser = (u) => {
    setUserState(u);
    if (!u) {
      removeStoredItems([
        'dp_mobile_user',
        'dp_guide_user',
        'dp_guest_room',
        'dp_last_guest_room',
        'dp_guide_dashboard',
        'dp_guide_tours',
      ]);
    } else {
      setStoredItem('dp_mobile_user', u);
    }
  };

  const handleSelectCategory = (cat) => {
    setSelectedCat(cat);
    setSearchQuery('');
    setFilterTrigger(0);
    setActiveTourId(null);
    setBookingTour(null);
    setTab('tours');
  };

  const handleSearch = (q) => {
    setSelectedCat(null);
    setSearchQuery(q);
    setFilterTrigger(0);
    setActiveTourId(null);
    setBookingTour(null);
    setTab('tours');
  };

  const handleSelectTour = (tour) => {
    setActiveTourId(tour.id);
    setBookingTour(null);
  };

  useEffect(() => {
    if (!authReady || Platform.OS !== 'android') return;
    const id = requestAnimationFrame(() => {
      try { NativeModules?.LocalAudioHost?.setSystemBarsMode?.(isDark); } catch {}
    });
    return () => cancelAnimationFrame(id);
  }, [authReady, isDark]);

  useEffect(() => {
    if (Platform.OS !== 'android' || !authReady || showWelcome) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (bookingTour) {
        setBookingTour(null);
        return true;
      }
      if (activeTourId) {
        setActiveTourId(null);
        return true;
      }
      const homeTab = user?.isGuide ? 'guide_home' : 'home';
      if (tab !== homeTab) {
        setTab(homeTab);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [authReady, showWelcome, bookingTour, activeTourId, tab, user?.isGuide]);

  if (!authReady) {
    return null;
  }

  if (showWelcome) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.card} translucent={false} />
        <WelcomeScreen
          onExplore={() => { setShowWelcome(false); setTab(user?.isGuide ? 'guide_home' : 'home'); }}
          onJoinLive={() => { setShowWelcome(false); setTab('live'); }}
          onGuideLogin={() => { setShowWelcome(false); setTab(user?.isGuide ? 'guide_home' : 'guide'); }}
          onAuth={() => { setShowWelcome(false); setTab('account'); }}
          onSocialSuccess={(u, token) => {
            const guideFlag = Boolean(u?.is_guide);
            setUser({ ...u, token: token || u?.token || '', isGuide: guideFlag });
            setShowWelcome(false);
            setTab(guideFlag ? 'guide_home' : 'home');
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.card }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.card} translucent={false} />

      <View style={styles.body}>
        {tab === 'guide_home' && (
          <GuideHomeScreen
            user={user}
            onOpenTourDetail={handleSelectTour}
            onStartBroadcast={(tour) => {
              if (guideLiveActive) {
                setTab('guide');
                return;
              }
              setResumeSession(null);
              setBroadcastTour(tour);
              setTab('guide');
            }}
            onResumeBroadcast={(session) => {
              if (guideLiveActive) {
                setTab('guide');
                return;
              }
              setBroadcastTour(null);
              setResumeSession(session);
              setTab('guide');
            }}
            onOpenLiveGuide={() => {
              if (guideLiveActive) {
                setTab('guide');
                return;
              }
              setResumeSession(null);
              setBroadcastTour(null);
              setTab('guide');
            }}
            onOpenTours={() => setTab('guide_tours')}
            onOpenParticipants={() => setTab('guide_participants')}
            onOpenSessions={() => setTab('guide_sessions')}
            onOpenProfile={() => setTab('account')}
          />
        )}
        {tab === 'guide_tours' && (
          <GuideToursScreen
            user={user}
            onBack={() => setTab('guide_home')}
            onOpenTourDetail={handleSelectTour}
            onStartBroadcast={(tour) => {
              setResumeSession(null);
              setBroadcastTour(tour);
              setTab('guide');
            }}
          />
        )}
        {tab === 'guide_sessions' && (
          <GuideSessionsScreen
            user={user}
            onBack={() => setTab('guide_home')}
            onStartBroadcast={() => {
              setResumeSession(null);
              setBroadcastTour(null);
              setTab('guide');
            }}
            onResumeSession={(s) => {
              setBroadcastTour(null);
              setResumeSession({
                id: s.id,
                atama_id: s.atama_id,
                oda_kodu: s.oda_kodu,
                baslik: s.tur_adi,
                grup_adi: s.grup_adi,
                elapsed_sec: s.elapsed_sec || 0,
              });
              setTab('guide');
            }}
          />
        )}
        {tab === 'guide_participants' && (
          <GuideParticipantsScreen
            user={user}
            onBack={() => setTab('guide_home')}
          />
        )}
        {tab === 'home' && (
          <HomeScreen
            onSelectCategory={handleSelectCategory}
            onSelectTour={handleSelectTour}
            onSearch={handleSearch}
            onOpenFilter={(q) => {
              setSelectedCat(null);
              setSearchQuery(q || '');
              setActiveTourId(null);
              setBookingTour(null);
              setFilterTrigger((n) => n + 1);
              setTab('tours');
            }}
          />
        )}
        {tab === 'tours' && (
          <ToursScreen
            initialCategory={selectedCat}
            initialQuery={searchQuery}
            filterTrigger={filterTrigger}
            onFilterHandled={() => setFilterTrigger(0)}
            onSelectTour={handleSelectTour}
            onBack={() => setTab(user?.isGuide ? 'guide_home' : 'home')}
          />
        )}
        {(tab === 'live' || guestLiveActive) && (
          <View style={{ flex: 1, display: tab === 'live' ? 'flex' : 'none' }}>
            <GuestLiveScreen
              user={user}
              initialMethod={pendingLiveMethod}
              initialRoomCode={pendingRoomCode}
              onLiveStateChange={setGuestLiveActive}
              onOpenVouchers={() => setTab('account')}
              onRequireAuth={(m) => {
                setPendingLiveMethod(m);
                Alert.alert('Oturum Gerekli', 'Canlı yayına katılmak için lütfen üye girişi yapınız.');
                setTab('account');
              }}
              onBack={() => {
                setPendingLiveMethod(null);
                setPendingRoomCode('');
                setTab('home');
              }}
            />
          </View>
        )}
        {(tab === 'guide' || guideLiveActive) && (
          <View style={{ flex: 1, display: tab === 'guide' ? 'flex' : 'none' }}>
            <GuideAudioScreen
              user={user}
              selectedTour={broadcastTour}
              resumeSession={resumeSession}
              initialStep={user?.isGuide ? 'mode' : 'online'}
              onLiveStateChange={setGuideLiveActive}
              onGuideLogin={(email) => Alert.alert('Rehber Girişi', `Giriş: ${email}`)}
              onAuthSuccess={(u) => {
                setUser({ ...u, isGuide: true });
                setTab('guide_home');
              }}
              onGoSessions={() => {
                setResumeSession(null);
                setTab('guide_sessions');
              }}
              onBack={() => {
                if (!guideLiveActive) setResumeSession(null);
                setTab(user?.isGuide ? 'guide_home' : 'home');
              }}
            />
          </View>
        )}
        {tab === 'account' && (
          <AccountScreen
            user={user}
            onAuthSuccess={(u, token) => {
              const guideFlag = Boolean(u?.is_guide);
              setUser({ ...u, token: token || u?.token || '', isGuide: guideFlag });
              if (guideFlag) {
                setPendingLiveMethod(null);
                setTab('guide_home');
              } else if (pendingLiveMethod) {
                setPendingLiveMethod(null);
                setTab('live');
              }
            }}
            onLogout={() => {
              if (user?.token) {
                api.logout(user.token).catch(() => {});
              }
              setUser(null);
              setPendingLiveMethod(null);
              setBroadcastTour(null);
              setResumeSession(null);
              setShowWelcome(true);
              setTab('home');
            }}
            onBack={() => setTab(user?.isGuide ? 'guide_home' : 'home')}
            onGoSessions={() => setTab('guide_sessions')}
            onUserUpdate={(updated) => setUser({ ...user, ...updated })}
            onOpenTourDetail={handleSelectTour}
            onGuideLogin={() => setTab(user?.isGuide ? 'guide_home' : 'guide')}
          />
        )}
      </View>

      <View style={[styles.tabBar, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
        {(user?.isGuide
          ? [
              { key: 'guide_home', label: 'Ana Sayfa', icon: 'home-outline', iconActive: 'home' },
              { key: 'guide_tours', label: 'Turlarım', icon: 'compass-outline', iconActive: 'compass' },
              { key: 'guide', label: 'Canlı Rehber', icon: 'mic-outline', iconActive: 'mic' },
              { key: 'account', label: 'Profilim', icon: 'person-outline', iconActive: 'person' },
            ]
          : [
              { key: 'home', label: 'Keşfet', icon: 'compass-outline', iconActive: 'compass' },
              { key: 'tours', label: 'Turlar', icon: 'map-outline', iconActive: 'map' },
              { key: 'live', label: 'Rehberim', icon: 'mic-outline', iconActive: 'mic' },
              { key: 'account', label: 'Hesabım', icon: 'person-outline', iconActive: 'person' },
            ]
        ).map((item) => {
          const active = tab === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              style={styles.tabItem}
              onPress={() => {
                if (item.key !== 'account') {
                  setPendingLiveMethod(null);
                }
                if (item.key === 'tours') {
                  setSelectedCat(null);
                  setSearchQuery('');
                  setFilterTrigger(0);
                }
                setTab(item.key);
              }}
            >
              <Ionicons
                name={active ? item.iconActive : item.icon}
                size={21}
                color={active ? colors.primary : colors.textMuted}
              />
              <Text style={[styles.tabLabel, { color: colors.textMuted }, active && { color: colors.primary, fontWeight: '800' }]}>
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {activeTourId && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 40, backgroundColor: colors.bg }]}>
          <TourDetailScreen
            tourId={activeTourId}
            user={user}
            onRequireAuth={() => {
              setActiveTourId(null);
              setTab('account');
            }}
            onBack={() => setActiveTourId(null)}
            onBook={(tour) => setBookingTour(tour)}
          />
        </View>
      )}

      {bookingTour && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 50, backgroundColor: colors.bg }]}>
          <ReservationScreen
            tour={bookingTour}
            user={user}
            onBack={() => setBookingTour(null)}
            onComplete={(res, targetTab) => {
              setBookingTour(null);
              setActiveTourId(null);
              setTab(targetTab === 'account' ? 'account' : 'home');
            }}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.card },
  body: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 7,
    paddingBottom: 9,
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { fontSize: 11, fontWeight: '600', color: COLORS.textMuted, marginTop: 2 },
  tabLabelActive: { color: COLORS.primary, fontWeight: '800' },
  tabDot: {
    width: 18,
    height: 3,
    borderRadius: 2,
    backgroundColor: COLORS.primary,
    marginTop: 4,
  },
});
