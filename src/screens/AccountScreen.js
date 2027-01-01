import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Image,
  Alert,
  ActivityIndicator,
  Modal,
  Share,
  Linking,
  Platform,
  PermissionsAndroid,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { COLORS, SHADOWS, TYPOGRAPHY as FONTS, useTheme } from '../theme';
import { api, BASE_URL, LOGO_URL, DEFAULT_TOUR_IMAGE } from '../api';
import { getStoredItem, setStoredItem } from '../storage';
import { ensureHotspotPermissions } from '../offlineAudio';
import { isPushPermissionGranted } from '../pushNotifications';
import { useSocialAuth } from '../socialAuth';
import VoucherModal from '../components/VoucherModal';
import SupportInfoModal from '../components/SupportInfoModal';
import OfflineQrCode from '../components/OfflineQrCode';
import FlatSwitch from '../components/FlatSwitch';

export default function AccountScreen({ user, onAuthSuccess, onUserUpdate, onLogout, onBack, onGuideLogin, onGoSessions, onOpenTourDetail }) {
  const { isDark, colors, setDarkMode } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'sms' | 'forgot' | 'query'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showPass2, setShowPass2] = useState(false);
  const [ad, setAd] = useState('');
  const [soyad, setSoyad] = useState('');
  const [telefon, setTelefon] = useState('');
  const [kampanyaOnay, setKampanyaOnay] = useState(false);
  const [kullanimOnay, setKullanimOnay] = useState(false);
  const [kvkkOnay, setKvkkOnay] = useState(false);
  const [ticariOnay, setTicariOnay] = useState(false);
  const [contractModal, setContractModal] = useState(null); // 'kullanim' | 'kvkk' | 'ticari' | null
  const [contracts, setContracts] = useState({ kullanim: '', kvkk: '', ticari_ileti: '', sirket_unvani: 'Düş Patikası Turizm' });
  const [supportModal, setSupportModal] = useState({ open: false, mode: 'support' });
  const [reqModal, setReqModal] = useState({ open: false, rez: null, tip: 'degisiklik', mesaj: '', sending: false });
  const [contractScrolled, setContractScrolled] = useState(false);
  const [guideDash, setGuideDash] = useState(null);
  const [guideMicMode, setGuideMicMode] = useState('continuous');
  const [guideNoiseFilter, setGuideNoiseFilter] = useState(true);
  const [guidePerms, setGuidePerms] = useState({ mic: true, loc: true });
  const [myDeviceId, setMyDeviceId] = useState('');
  const [guidePersonalOpen, setGuidePersonalOpen] = useState(false);
  const [guideSubPage, setGuideSubPage] = useState(null); // null | 'personal' | 'password'
  const [gAdSoyad, setGAdSoyad] = useState('');
  const [gEmail, setGEmail] = useState('');
  const [gTelefon, setGTelefon] = useState('');
  const [gSehir, setGSehir] = useState('');
  const [gDeneyim, setGDeneyim] = useState('');
  const [gDiller, setGDiller] = useState('');
  const [gUzmanlik, setGUzmanlik] = useState('');
  const [gCurPass, setGCurPass] = useState('');
  const [gNewPass, setGNewPass] = useState('');
  const [gNewPass2, setGNewPass2] = useState('');
  const [gSaving, setGSaving] = useState(false);
  const [gMsg, setGMsg] = useState('');
  const [gErr, setGErr] = useState('');
  const [showCurPass, setShowCurPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [socialCfg, setSocialCfg] = useState({ facebook: { enabled: false }, google: { enabled: false } });
  const { socialLoading, startGoogle, startFacebook } = useSocialAuth(socialCfg, onAuthSuccess);
  const [pushOsGranted, setPushOsGranted] = useState(true);
  const [pushPrefs, setPushPrefs] = useState({
    push_enabled: true,
    pref_live: true,
    pref_reservation: true,
    pref_guide_assign: true,
    pref_announcement: true,
  });

  useEffect(() => {
    api.socialConfig().then((res) => {
      if (res?.ok) setSocialCfg(res);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user?.token) return;
    isPushPermissionGranted().then(setPushOsGranted).catch(() => {});
    getStoredItem('dp_push_prefs').then((cached) => {
      if (cached && typeof cached === 'object') {
        setPushPrefs((p) => ({ ...p, ...cached }));
      }
    }).catch(() => {});
    getStoredItem('dp_expo_push_token').then((tk) => {
      api.pushPreferences(user.token, tk || '').then((res) => {
        if (res?.ok && res?.preferences) {
          setPushPrefs((p) => ({ ...p, ...res.preferences }));
          setStoredItem('dp_push_prefs', res.preferences).catch(() => {});
        }
      }).catch(() => {});
    }).catch(() => {});
  }, [user?.token]);

  useEffect(() => {
    if (!user?.isGuide) return;
    getStoredItem('dp_mic_mode').then((m) => {
      if (m === 'ptt' || m === 'continuous') setGuideMicMode(m);
    });
    getStoredItem('dp_guide_noise_filter').then((v) => {
      if (v === 'off' || v === false || v === 'false') setGuideNoiseFilter(false);
    }).catch(() => {});
    getStoredItem('dp_device_id').then((id) => {
      if (id) setMyDeviceId(id);
    });
    api.guideDashboard(user?.token || '', user?.email || '').then((res) => {
      if (res?.ok && res?.guide) setGuideDash(res.guide);
    }).catch(() => {});
    if (Platform.OS === 'android') {
      Promise.all([
        PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO),
        PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION),
      ]).then(([mic, loc]) => setGuidePerms({ mic: Boolean(mic), loc: Boolean(loc) })).catch(() => {});
    }
  }, [user?.isGuide, user?.token, user?.email]);

  useEffect(() => {
    api.contracts().then((res) => {
      if (res?.ok) {
        setContracts({
          kullanim: res.kullanim || '',
          kvkk: res.kvkk || '',
          ticari_ileti: res.ticari_ileti || '',
          sirket_unvani: res.sirket_unvani || 'Düş Patikası Turizm',
        });
      }
    }).catch(() => {});
  }, []);
  const [smsCode, setSmsCode] = useState('');
  const [memberTab, setMemberTab] = useState('dashboard');
  const [memberData, setMemberData] = useState({ reservations: [], points: [], balance: user?.puan || 0, tlValue: '0,00', pointsSummary: { bekleyen: 0, kazanilan: 0, kullanilan: 0 }, favorites: [], payments: [] });
  const [pointsFilter, setPointsFilter] = useState('all'); // 'all' | 'kazanilan' | 'kullanilan' | 'bekleyen'
  const [memberLoading, setMemberLoading] = useState(false);
  const [mAd, setMAd] = useState(user?.ad || '');
  const [mSoyad, setMSoyad] = useState(user?.soyad || '');
  const [mEmail, setMEmail] = useState(user?.email || '');
  const [mTelefon, setMTelefon] = useState(user?.telefon || '');
  const [mTcno, setMTcno] = useState(user?.tcno || '');
  const [mUlke, setMUlke] = useState(user?.ulke || 'Türkiye');
  const [mSehir, setMSehir] = useState(user?.sehir || '');
  const [mAdres, setMAdres] = useState(user?.adres || '');
  const [mKampanya, setMKampanya] = useState(Boolean(user?.kampanya_onayi));
  const [rezFilter, setRezFilter] = useState('all'); // 'all' | 'onayli' | 'beklemede' | 'iptal'
  const [rezSearch, setRezSearch] = useState('');
  const [selectedRez, setSelectedRez] = useState(null);
  const [voucherOpen, setVoucherOpen] = useState(false);
  const [payFilter, setPayFilter] = useState('all'); // 'all' | 'onayli' | 'beklemede' | 'iptal'
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [mCurPass, setMCurPass] = useState('');
  const [mNewPass, setMNewPass] = useState('');
  const [mNewPass2, setMNewPass2] = useState('');
  const [mSaving, setMSaving] = useState(false);
  const [mMsg, setMMsg] = useState('');
  const [mErr, setMErr] = useState('');
  const [memberOffline, setMemberOffline] = useState(false);

  const loadMemberOverview = React.useCallback(async () => {
    if (!user?.token || user?.isGuide) return;
    const [r1, r2, r3] = await Promise.all([
      api.memberReservations(user.token).catch(() => null),
      api.memberFavorites(user.token).catch(() => null),
      api.memberPoints(user.token).catch(() => null),
    ]);
    if (r1 === null && r2 === null && r3 === null) {
      setMemberOffline(true);
      return;
    }
    setMemberOffline(false);
    setMemberData((prev) => ({
      ...prev,
      reservations: r1?.ok ? r1.reservations || [] : prev.reservations,
      favorites: r2?.ok ? r2.favorites || [] : prev.favorites,
      points: r3?.ok ? r3.history || [] : prev.points,
      balance: r3?.ok ? (r3.balance ?? prev.balance) : prev.balance,
      tlValue: r3?.ok ? (r3.tl_value ?? prev.tlValue) : prev.tlValue,
      pointsSummary: r3?.ok && r3.summary ? r3.summary : prev.pointsSummary,
    }));
  }, [user?.token, user?.isGuide]);

  useEffect(() => {
    if (!user?.token || user?.isGuide) return;
    setMAd(user.ad || '');
    setMSoyad(user.soyad || '');
    setMEmail(user.email || '');
    setMTelefon(user.telefon || '');
    setMTcno(user.tcno || '');
    setMUlke(user.ulke || 'Türkiye');
    setMSehir(user.sehir || '');
    setMAdres(user.adres || '');
    setMKampanya(Boolean(user.kampanya_onayi));
    loadMemberOverview();
  }, [user?.token, user?.isGuide, loadMemberOverview]);

  const loadMemberTab = async (tabKey) => {
    setMemberTab(tabKey);
    setMMsg('');
    setMErr('');
    if (tabKey === 'profile' || tabKey === 'password') {
      setMAd(user?.ad || '');
      setMSoyad(user?.soyad || '');
      setMEmail(user?.email || '');
      setMTelefon(user?.telefon || '');
      setMTcno(user?.tcno || '');
      setMUlke(user?.ulke || 'Türkiye');
      setMSehir(user?.sehir || '');
      setMAdres(user?.adres || '');
      setMKampanya(Boolean(user?.kampanya_onayi));
      setMCurPass('');
      setMNewPass('');
      setMNewPass2('');
      if (tabKey === 'profile' && user?.token) {
        api.memberProfile(user.token).then((res) => {
          if (res?.ok && res.user) {
            setMAd(res.user.ad || '');
            setMSoyad(res.user.soyad || '');
            setMEmail(res.user.email || '');
            setMTelefon(res.user.telefon || '');
            setMTcno(res.user.tcno || '');
            setMUlke(res.user.ulke || 'Türkiye');
            setMSehir(res.user.sehir || '');
            setMAdres(res.user.adres || '');
            setMKampanya(Boolean(res.user.kampanya_onayi));
          }
        }).catch(() => {});
      }
      return;
    }
    if (!user?.token || tabKey === 'dashboard') return;
    setMemberLoading(true);
    try {
      const res =
        tabKey === 'reservations'
          ? await api.memberReservations(user.token)
          : tabKey === 'points'
          ? await api.memberPoints(user.token)
          : tabKey === 'favorites'
          ? await api.memberFavorites(user.token)
          : await api.memberPayments(user.token);
      if (res?.ok) {
        setMemberData((prev) => ({
          ...prev,
          reservations: res.reservations ?? prev.reservations,
          points: res.history ?? prev.points,
          balance: res.balance ?? prev.balance,
          tlValue: res.tl_value ?? prev.tlValue,
          pointsSummary: res.summary ?? prev.pointsSummary,
          favorites: res.favorites ?? prev.favorites,
          payments: res.payments ?? prev.payments,
        }));
      }
    } catch {
      Alert.alert('İnternet Bağlantısı Gerekli', 'Bu bilgileri yüklemek için internet bağlantısı gereklidir.');
    }
    setMemberLoading(false);
  };
  const [rezCode, setRezCode] = useState('');
  const [rezResult, setRezResult] = useState(null);

  const formatPhone = (val) => {
    const d = val.replace(/\D/g, '').slice(0, 11);
    const parts = [];
    if (d.length > 0) parts.push(d.slice(0, 4));
    if (d.length > 4) parts.push(d.slice(4, 7));
    if (d.length > 7) parts.push(d.slice(7, 9));
    if (d.length > 9) parts.push(d.slice(9, 11));
    setTelefon(parts.join(' '));
  };

  const handleLogin = async () => {
    try {
      const res = await api.login(email, password);
      if (res?.ok) {
        onAuthSuccess && onAuthSuccess(res.user, res.token);
      } else {
        Alert.alert('Hata', res?.error || 'Giriş yapılamadı.');
      }
    } catch {
      Alert.alert('Hata', 'Sunucuya bağlanılamadı.');
    }
  };

  const handleRegister = async () => {
    if (password.length < 6) {
      Alert.alert('Uyarı', 'Şifreniz en az 6 karakter olmalıdır.');
      return;
    }
    if (password !== password2) {
      Alert.alert('Uyarı', 'Şifreler birbiriyle eşleşmiyor.');
      return;
    }
    if (!kullanimOnay || !kvkkOnay || !ticariOnay) {
      Alert.alert('Uyarı', 'Lütfen Kullanım Koşulları, KVKK Aydınlatma Metni ve Ticari Elektronik İleti onaylarını işaretleyiniz.');
      return;
    }
    try {
      const res = await api.register({
        ad,
        soyad,
        email,
        telefon,
        password,
        kampanya_onayi: kampanyaOnay ? 1 : 0,
        });
      if (res?.ok && res?.sms_required) {
        setMode('sms');
      } else if (res?.ok) {
        onAuthSuccess && onAuthSuccess(res.user, res.token);
      } else {
        Alert.alert('Hata', res?.error || 'Kayıt oluşturulamadı.');
      }
    } catch {
      Alert.alert('Hata', 'Sunucuya bağlanılamadı.');
    }
  };

  const handleVerifySms = async () => {
    try {
      const res = await api.verifySms(email, smsCode);
      if (res?.ok) {
        onAuthSuccess && onAuthSuccess(res.user, res.token);
      } else {
        Alert.alert('Hata', res?.error || 'Doğrulama kodu hatalı.');
      }
    } catch {
      Alert.alert('Hata', 'Doğrulama yapılamadı.');
    }
  };

  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotStatus, setForgotStatus] = useState(null);

  const handleForgot = async () => {
    if (!email.trim()) {
      setForgotStatus({ type: 'error', text: 'Lütfen kayıtlı e-posta adresinizi giriniz.' });
      Alert.alert('Uyarı', 'Lütfen kayıtlı e-posta adresinizi giriniz.');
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
        setMode('forgot_sent');
      }
    } catch {
      const errMsg = 'Sunucuya bağlanılamadı. Lütfen internet bağlantınızı kontrol edip tekrar deneyiniz.';
      setForgotStatus({ type: 'error', text: errMsg });
      Alert.alert('Bağlantı Hatası', errMsg);
    } finally {
      setForgotLoading(false);
    }
  };

  const handleQuery = async () => {
    try {
      const res = await api.queryReservation(rezCode);
      if (res?.ok) {
        setRezResult(res.reservation);
      } else {
        setRezResult(null);
        Alert.alert('Bilgi', res?.error || 'Rezervasyon bulunamadı.');
      }
    } catch {
      Alert.alert('Hata', 'Sorgulama başarısız.');
    }
  };

  const togglePushPref = async (key, val) => {
    const next = { ...pushPrefs, [key]: val };
    setPushPrefs(next);
    setStoredItem('dp_push_prefs', next).catch(() => {});
    try {
      const tk = await getStoredItem('dp_expo_push_token');
      await api.updatePushPreferences(user?.token || '', {
        expo_token: tk || '',
        [key]: val ? 1 : 0,
      });
    } catch {}
  };

  const renderPushPrefsCard = (isGuide) => {
    const items = isGuide
      ? [
          {
            key: 'pref_guide_assign',
            icon: 'briefcase-outline',
            title: 'Tur Atamaları',
            sub: pushPrefs.pref_guide_assign
              ? 'Açık · Yeni tur ve değişiklikler'
              : 'Kapalı · Atama bildirimleri kapalı',
          },
          {
            key: 'pref_announcement',
            icon: 'megaphone-outline',
            title: 'Yönetici Duyuruları',
            sub: pushPrefs.pref_announcement
              ? 'Açık · Operasyon ve ekip duyuruları'
              : 'Kapalı · Duyuru bildirimleri kapalı',
          },
        ]
      : [
          {
            key: 'pref_live',
            icon: 'radio-outline',
            title: 'Canlı Yayın Bildirimi',
            sub: pushPrefs.pref_live
              ? 'Açık · Rehber yayını başlayınca'
              : 'Kapalı · Yayın bildirimleri kapalı',
          },
          {
            key: 'pref_reservation',
            icon: 'calendar-outline',
            title: 'Rezervasyon Bildirimi',
            sub: pushPrefs.pref_reservation
              ? 'Açık · Onay ve tur güncellemeleri'
              : 'Kapalı · Rezervasyon bildirimi kapalı',
          },
        ];

    return (
      <>
        <Text style={styles.gpSectionLabel}>GÖRÜNÜM &amp; TEMA</Text>
        <View style={[styles.gpGroupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.gpRow}>
            <View style={[styles.gpIconBox, { backgroundColor: colors.surface }]}>
              <Ionicons name={isDark ? 'moon' : 'sunny-outline'} size={18} color={isDark ? '#FBBF24' : colors.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.gpRowTitle, { color: colors.text }]}>Gece Modu (Karanlık Tema)</Text>
              <Text style={[styles.gpRowSub, { color: colors.textMuted }]}>
                {isDark ? 'Koyu görünüm aktif' : 'Gündüz (açık) görünüm aktif'}
              </Text>
            </View>
            <FlatSwitch
              value={isDark}
              onValueChange={setDarkMode}
              activeColor="#15804E"
            />
          </View>
        </View>

        <Text style={styles.gpSectionLabel}>BİLDİRİM TERCİHLERİ</Text>
        <View style={[styles.gpGroupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {items.map((item, idx) => (
            <React.Fragment key={item.key}>
              {idx > 0 && <View style={[styles.gpDivider, { backgroundColor: colors.border }]} />}
              <View style={styles.gpRow}>
                <View style={[styles.gpIconBox, { backgroundColor: colors.surface }]}>
                  <Ionicons name={item.icon} size={18} color={colors.text} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.gpRowTitle, { color: colors.text }]}>{item.title}</Text>
                  <Text style={[styles.gpRowSub, { color: colors.textMuted }]}>{item.sub}</Text>
                </View>
                <FlatSwitch
                  value={Boolean(pushPrefs[item.key])}
                  onValueChange={(v) => togglePushPref(item.key, v)}
                  activeColor="#15804E"
                />
              </View>
            </React.Fragment>
          ))}
          {!pushOsGranted && Platform.OS !== 'web' && (
            <>
              <View style={styles.gpDivider} />
              <TouchableOpacity
                style={styles.gpRow}
                activeOpacity={0.7}
                onPress={() => Linking.openSettings().catch(() => {})}
              >
                <View style={[styles.gpIconBox, { backgroundColor: '#FEF2F2' }]}>
                  <Ionicons name="notifications-off-outline" size={18} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.gpRowTitle, { color: COLORS.primary }]}>Telefon Bildirim İzni Kapalı</Text>
                  <Text style={styles.gpRowSub}>Bildirim almak için cihaz ayarlarından izin verin</Text>
                </View>
                <Ionicons name="open-outline" size={16} color={COLORS.primary} />
              </TouchableOpacity>
            </>
          )}
        </View>
      </>
    );
  };

  if (user?.isGuide) {
    const fullName = guideDash?.ad_soyad || `${user.ad || ''} ${user.soyad || ''}`.trim() || 'Rehber';
    const parts = fullName.split(/\s+/).filter(Boolean);
    const guideInitials = parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : fullName.slice(0, 2).toUpperCase();
    const sessionCount = guideDash?.session_count ?? 0;
    const deviceStatus = guideDash?.device_status || 'Onaylı';
    const isGuideActive = guideDash ? Number(guideDash.durum) === 1 : true;

    const toggleDefaultMicMode = () => {
      const next = guideMicMode === 'continuous' ? 'ptt' : 'continuous';
      setGuideMicMode(next);
      setStoredItem('dp_mic_mode', next);
    };

    const toggleNoiseFilter = () => {
      try {
        const next = !guideNoiseFilter;
        setGuideNoiseFilter(next);
        setStoredItem('dp_guide_noise_filter', next ? 'on' : 'off');
      } catch {}
    };

    const openPersonalEdit = () => {
      setGAdSoyad(fullName);
      setGEmail(guideDash?.email || user.email || '');
      setGTelefon(guideDash?.telefon || user.telefon || '');
      setGSehir(guideDash?.sehir || user.sehir || '');
      setGDeneyim(guideDash?.deneyim_yili ? String(guideDash.deneyim_yili) : '');
      setGDiller(guideDash?.diller || '');
      setGUzmanlik(guideDash?.uzmanlik_alanlari || '');
      setGMsg('');
      setGErr('');
      setGuideSubPage('personal');
    };

    const openPasswordEdit = () => {
      setGCurPass('');
      setGNewPass('');
      setGNewPass2('');
      setGMsg('');
      setGErr('');
      setGuideSubPage('password');
    };

    const handleSavePersonal = async () => {
      setGMsg('');
      setGErr('');
      if (!gAdSoyad.trim() || !gEmail.trim()) {
        setGErr('Ad Soyad ve E-Posta alanları zorunludur.');
        return;
      }
      setGSaving(true);
      try {
        const res = await api.updateGuideProfile(user?.token || '', {
          ad_soyad: gAdSoyad.trim(),
          email: gEmail.trim(),
          telefon: gTelefon.trim(),
          sehir: gSehir.trim(),
          deneyim_yili: gDeneyim.trim(),
          diller: gDiller.trim(),
          uzmanlik_alanlari: gUzmanlik.trim(),
        });
        if (res?.ok) {
          setGuideDash((prev) => ({ ...(prev || {}), ...res.guide }));
          onUserUpdate && onUserUpdate(res.user);
          setGMsg(res.message || 'Bilgileriniz güncellendi.');
        } else {
          setGErr(res?.error || 'Bilgiler güncellenemedi.');
        }
      } catch {
        setGErr('Sunucuya bağlanılamadı.');
      }
      setGSaving(false);
    };

    const handleSavePassword = async () => {
      setGMsg('');
      setGErr('');
      if (!gCurPass || !gNewPass || !gNewPass2) {
        setGErr('Tüm şifre alanlarını doldurun.');
        return;
      }
      if (gNewPass.length < 6) {
        setGErr('Yeni şifre en az 6 karakter olmalıdır.');
        return;
      }
      if (gNewPass !== gNewPass2) {
        setGErr('Yeni şifreler birbiriyle eşleşmiyor.');
        return;
      }
      setGSaving(true);
      try {
        const res = await api.updateGuideProfile(user?.token || '', {
          current_password: gCurPass,
          new_password: gNewPass,
        });
        if (res?.ok) {
          setGCurPass('');
          setGNewPass('');
          setGNewPass2('');
          setGMsg(res.message || 'Şifreniz güncellendi.');
        } else {
          setGErr(res?.error || 'Şifre güncellenemedi.');
        }
      } catch {
        setGErr('Sunucuya bağlanılamadı.');
      }
      setGSaving(false);
    };

    if (guideSubPage === 'devices') {
      const devList = Array.isArray(guideDash?.devices) ? guideDash.devices : [];
      return (
        <View style={styles.gpRoot}>
          <View style={styles.gpTopBar}>
            <TouchableOpacity style={styles.gpBackBtn} activeOpacity={0.7} onPress={() => setGuideSubPage(null)}>
              <Ionicons name="chevron-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.gpHeaderTitle}>Cihazlarım</Text>
            <View style={styles.gpBackBtn} />
          </View>

          <ScrollView contentContainerStyle={styles.gpScroll} showsVerticalScrollIndicator={false}>
            {devList.length === 0 ? (
              <View style={styles.gpEmptyDevices}>
                <Ionicons name="phone-portrait-outline" size={28} color="#94A3B8" />
                <Text style={styles.gpRowTitle}>Kayıtlı cihaz bulunamadı</Text>
                <Text style={[styles.gpRowSub, { textAlign: 'center' }]}>
                  Mobil uygulamadan giriş yaptığınızda cihazınız otomatik olarak buraya eklenir.
                </Text>
              </View>
            ) : (
              <View style={styles.gpGroupCard}>
                {devList.map((dev, idx) => {
                  const isThisDevice = myDeviceId && dev.device_public_hex === myDeviceId;
                  const isApproved = dev.durum === 'onayli';
                  const isCancelled = dev.durum === 'iptal';
                  return (
                    <View key={dev.id || idx}>
                      {idx > 0 && <View style={styles.gpDivider} />}
                      <View style={styles.gpDeviceRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.gpRowTitle} numberOfLines={1}>
                            {dev.cihaz_adi}{isThisDevice ? ' (Bu Cihaz)' : ''}
                          </Text>
                          <Text style={styles.gpRowSub}>
                            {dev.platform === 'ios' ? 'iOS' : 'Android'} · Son görülme: {dev.son_gorulme}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.gpDevBadge,
                            isApproved
                              ? styles.gpDevBadgeOk
                              : isCancelled
                              ? styles.gpDevBadgeErr
                              : styles.gpDevBadgeWait,
                          ]}
                        >
                          <Text
                            style={[
                              styles.gpDevBadgeText,
                              {
                                color: isApproved
                                  ? '#15804E'
                                  : isCancelled
                                  ? COLORS.primary
                                  : '#B45309',
                              },
                            ]}
                          >
                            {isApproved ? 'Onaylı' : isCancelled ? 'İptal' : 'Bekliyor'}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </ScrollView>
        </View>
      );
    }

    if (guideSubPage === 'personal' || guideSubPage === 'password') {
      const isPassPage = guideSubPage === 'password';
      return (
        <View style={styles.gpRoot}>
          <View style={styles.gpTopBar}>
            <TouchableOpacity style={styles.gpBackBtn} activeOpacity={0.7} onPress={() => setGuideSubPage(null)}>
              <Ionicons name="chevron-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.gpHeaderTitle}>{isPassPage ? 'Şifre Değiştir' : 'Kişisel Bilgilerim'}</Text>
            <View style={styles.gpBackBtn} />
          </View>

          <ScrollView contentContainerStyle={styles.gpFormScroll} showsVerticalScrollIndicator={false}>
            {gErr ? (
              <View style={styles.gpAlertErr}>
                <Ionicons name="alert-circle-outline" size={17} color={COLORS.primary} />
                <Text style={styles.gpAlertErrText}>{gErr}</Text>
              </View>
            ) : null}
            {gMsg ? (
              <View style={styles.gpAlertOk}>
                <Ionicons name="checkmark-circle-outline" size={17} color="#15804E" />
                <Text style={styles.gpAlertOkText}>{gMsg}</Text>
              </View>
            ) : null}

            {isPassPage ? (
              <View style={{ gap: 11 }}>
                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.gpPillInput}
                    value={gCurPass}
                    onChangeText={setGCurPass}
                    placeholder="Mevcut Şifre *"
                    placeholderTextcolor={colors.textMuted}
                    secureTextEntry={!showCurPass}
                  />
                  <TouchableOpacity onPress={() => setShowCurPass((v) => !v)}>
                    <Ionicons name={showCurPass ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>

                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="key-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.gpPillInput}
                    value={gNewPass}
                    onChangeText={setGNewPass}
                    placeholder="Yeni Şifre (En az 6 karakter) *"
                    placeholderTextcolor={colors.textMuted}
                    secureTextEntry={!showNewPass}
                  />
                  <TouchableOpacity onPress={() => setShowNewPass((v) => !v)}>
                    <Ionicons name={showNewPass ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>

                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="key-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.gpPillInput}
                    value={gNewPass2}
                    onChangeText={setGNewPass2}
                    placeholder="Yeni Şifre (Tekrar) *"
                    placeholderTextcolor={colors.textMuted}
                    secureTextEntry={!showNewPass}
                  />
                </View>

                <TouchableOpacity
                  style={[styles.gpPillSaveBtn, gSaving && { opacity: 0.65 }]}
                  activeOpacity={0.85}
                  disabled={gSaving}
                  onPress={handleSavePassword}
                >
                  {gSaving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.gpSaveBtnText}>Şifreyi Güncelle →</Text>
                  )}
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ gap: 11 }}>
                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="person-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.gpPillInput}
                    value={gAdSoyad}
                    onChangeText={setGAdSoyad}
                    placeholder="Ad Soyad *"
                    placeholderTextcolor={colors.textMuted}
                  />
                </View>

                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="mail-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.gpPillInput}
                    value={gEmail}
                    onChangeText={setGEmail}
                    placeholder="E-Posta Adresi *"
                    placeholderTextcolor={colors.textMuted}
                    autoCapitalize="none"
                    keyboardType="email-address"
                  />
                </View>

                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="call-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.gpPillInput}
                    value={gTelefon}
                    onChangeText={setGTelefon}
                    placeholder="05XX XXX XX XX *"
                    placeholderTextcolor={colors.textMuted}
                    keyboardType="phone-pad"
                  />
                </View>

                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="location-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.gpPillInput}
                    value={gSehir}
                    onChangeText={setGSehir}
                    placeholder="Şehir"
                    placeholderTextcolor={colors.textMuted}
                  />
                </View>

                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="briefcase-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.gpPillInput}
                    value={gDeneyim}
                    onChangeText={setGDeneyim}
                    placeholder="Deneyim (Yıl)"
                    placeholderTextcolor={colors.textMuted}
                    keyboardType="numeric"
                  />
                </View>

                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="language-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.gpPillInput}
                    value={gDiller}
                    onChangeText={setGDiller}
                    placeholder="Bildiğiniz Diller (Örn: Türkçe, İngilizce)"
                    placeholderTextcolor={colors.textMuted}
                  />
                </View>

                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="compass-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.gpPillInput}
                    value={gUzmanlik}
                    onChangeText={setGUzmanlik}
                    placeholder="Uzmanlık Alanları / Bölgeler"
                    placeholderTextcolor={colors.textMuted}
                  />
                </View>

                <TouchableOpacity
                  style={[styles.gpPillSaveBtn, gSaving && { opacity: 0.65 }]}
                  activeOpacity={0.85}
                  disabled={gSaving}
                  onPress={handleSavePersonal}
                >
                  {gSaving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.gpSaveBtnText}>Bilgileri Kaydet →</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      );
    }

    if (memberOffline) {
      return (
        <View style={styles.gpRoot}>
          <View style={styles.gpTopBar}>
            <TouchableOpacity style={styles.gpBackBtn} activeOpacity={0.7} onPress={onBack}>
              <Ionicons name="chevron-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.gpHeaderTitle}>Profilim</Text>
            <View style={styles.gpBackBtn} />
          </View>
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28, gap: 12 }}>
            <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="cloud-offline-outline" size={32} color={colors.textMuted} />
            </View>
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
              İnternet Bağlantınız Yok
            </Text>
            <Text style={{ fontSize: 13.5, color: colors.textMuted, textAlign: 'center', lineHeight: 20 }}>
              Hesap bilgilerinizi ve rezervasyonlarınızı görmek için internete bağlanın. Turdaysanız alt menüden Rehberim sekmesine geçip Wi-Fi ile dinleyebilirsiniz.
            </Text>
            <TouchableOpacity
              style={{ marginTop: 4, backgroundColor: COLORS.primary, borderRadius: 12, paddingHorizontal: 22, paddingVertical: 12 }}
              activeOpacity={0.85}
              onPress={loadMemberOverview}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14 }}>Tekrar Dene</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    return (
      <View style={[styles.gpRoot, { backgroundColor: colors.bg }]}>
        <View style={[styles.gpTopBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <TouchableOpacity style={[styles.gpBackBtn, { backgroundColor: colors.surface }]} activeOpacity={0.7} onPress={onBack}>
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.gpHeaderTitle, { color: colors.text }]}>Profilim</Text>
          <View style={[styles.gpBackBtn, { backgroundColor: 'transparent' }]} />
        </View>

        <ScrollView contentContainerStyle={styles.gpScroll} showsVerticalScrollIndicator={false}>
          {/* Rehber Özet Kartı (Flat) */}
          <View style={[styles.gpHeroCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.gpAvatar}>
              <Text style={styles.gpAvatarText}>{guideInitials}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.gpName, { color: colors.text }]} numberOfLines={1}>{fullName}</Text>
              <Text style={[styles.gpEmail, { color: colors.textMuted }]} numberOfLines={1}>{guideDash?.email || user.email}</Text>
            </View>
            <View style={[styles.gpStatusPill, !isGuideActive && { backgroundColor: '#FDECEF', borderColor: '#FECDD3' }]}>
              <View style={[styles.gpStatusDot, !isGuideActive && { backgroundColor: COLORS.primary }]} />
              <Text style={[styles.gpStatusText, !isGuideActive && { color: COLORS.primary }]}>
                {isGuideActive ? 'Çevrimiçi' : 'Pasif'}
              </Text>
            </View>
          </View>

          {/* HESAP VE OTURUMLAR */}
          <Text style={styles.gpSectionLabel}>HESAP VE OTURUMLAR</Text>
          <View style={styles.gpGroupCard}>
            <TouchableOpacity
              style={styles.gpRow}
              activeOpacity={0.7}
              onPress={openPersonalEdit}
            >
              <View style={styles.gpIconBox}>
                <Ionicons name="person-outline" size={18} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpRowTitle}>Kişisel Bilgilerim</Text>
                <Text style={styles.gpRowSub}>{fullName} · Bilgileri düzenle</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
            </TouchableOpacity>

            <View style={styles.gpDivider} />

            <TouchableOpacity
              style={styles.gpRow}
              activeOpacity={0.7}
              onPress={openPasswordEdit}
            >
              <View style={styles.gpIconBox}>
                <Ionicons name="lock-closed-outline" size={18} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpRowTitle}>Şifre Değiştir</Text>
                <Text style={styles.gpRowSub}>Giriş şifrenizi güncelleyin</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
            </TouchableOpacity>

            <View style={styles.gpDivider} />

            <TouchableOpacity
              style={styles.gpRow}
              activeOpacity={0.7}
              onPress={() => onGoSessions && onGoSessions()}
            >
              <View style={styles.gpIconBox}>
                <Ionicons name="time-outline" size={18} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpRowTitle}>Oturum Geçmişim</Text>
                <Text style={styles.gpRowSub}>Tamamlanan sesli rehberlik kayıtları</Text>
              </View>
              <Text style={styles.gpRightCount}>{sessionCount}</Text>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          {/* YAYIN VE CİHAZ AYARLARI */}
          <Text style={styles.gpSectionLabel}>YAYIN VE CİHAZ AYARLARI</Text>
          <View style={styles.gpGroupCard}>
            <View style={styles.gpRow}>
              <View style={styles.gpIconBox}>
                <Ionicons name="mic-outline" size={18} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpRowTitle}>Sürekli Mikrofon (Varsayılan)</Text>
                <Text style={styles.gpRowSub}>
                  {guideMicMode === 'continuous'
                    ? 'Açık · Yayın boyunca mikrofon açık kalır'
                    : 'Kapalı · Bas-Konuş modunda başlar'}
                </Text>
              </View>
              <FlatSwitch
                value={guideMicMode === 'continuous'}
                onValueChange={(v) => {
                  const next = v ? 'continuous' : 'ptt';
                  setGuideMicMode(next);
                  setStoredItem('dp_mic_mode', next);
                }}
                activeColor="#15804E"
              />
            </View>

            <View style={styles.gpDivider} />

            <View style={styles.gpRow}>
              <View style={styles.gpIconBox}>
                <Ionicons name="ear-outline" size={18} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpRowTitle}>Dış Gürültü Engelleme (Online)</Text>
                <Text style={styles.gpRowSub}>
                  {guideNoiseFilter
                    ? 'Açık · Rüzgar ve kalabalık sesini keser'
                    : 'Kapalı · Ses daha yüksek ve doğal gider'}
                </Text>
              </View>
              <FlatSwitch
                value={guideNoiseFilter}
                onValueChange={(v) => {
                  setGuideNoiseFilter(v);
                  setStoredItem('dp_guide_noise_filter', v ? 'on' : 'off');
                }}
                activeColor="#15804E"
              />
            </View>

            <View style={styles.gpDivider} />

            <TouchableOpacity
              style={styles.gpRow}
              activeOpacity={0.7}
              onPress={async () => {
                if (Platform.OS === 'android') {
                  const ok = await ensureHotspotPermissions();
                  setGuidePerms((p) => ({ ...p, loc: ok }));
                  Alert.alert(
                    'Çevrimdışı Yayın (Hotspot)',
                    ok
                      ? 'Cihazınız internetsiz yerel Wi-Fi yayını açmaya hazır.'
                      : 'Hotspot açabilmek için Konum izni gereklidir.'
                  );
                } else {
                  Alert.alert(
                    'Çevrimdışı Yayın (Hotspot)',
                    Platform.OS === 'ios'
                      ? 'iPhone cihazlar ortak yerel Wi-Fi ağı üzerinden çevrimdışı dinleme/yayın ile uyumludur.'
                      : 'Hotspot yayını yalnızca gerçek Android cihazda test edilebilir.'
                  );
                }
              }}
            >
              <View style={styles.gpIconBox}>
                <Ionicons name="wifi-outline" size={18} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpRowTitle}>Çevrimdışı Yayın (Hotspot)</Text>
                <Text style={styles.gpRowSub}>
                  {Platform.OS === 'ios' ? 'Ortak yerel Wi-Fi ile uyumlu' : 'Yerel ağ yayın yapılandırması'}
                </Text>
              </View>
              <Text style={[styles.gpRightBadge, { color: Platform.OS === 'android' && !guidePerms.loc ? '#B45309' : '#15804E' }]}>
                {Platform.OS === 'android' && !guidePerms.loc ? 'Konum İzni' : 'Hazır'}
              </Text>
            </TouchableOpacity>

            <View style={styles.gpDivider} />

            <TouchableOpacity
              style={styles.gpRow}
              activeOpacity={0.7}
              onPress={() => setGuideSubPage('devices')}
            >
              <View style={styles.gpIconBox}>
                <Ionicons name="phone-portrait-outline" size={18} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpRowTitle}>Cihazlarım</Text>
                <Text style={styles.gpRowSub}>Kayıtlı ve onaylı yayın cihazları</Text>
              </View>
              <Text style={[styles.gpRightBadge, { color: Array.isArray(guideDash?.devices) && guideDash.devices.length > 0 ? (deviceStatus === 'Onaylı' ? '#15804E' : deviceStatus === 'İptal' ? COLORS.primary : '#B45309') : '#64748B', marginRight: 4 }]}>
                {Array.isArray(guideDash?.devices) && guideDash.devices.length > 0
                  ? `${guideDash.devices.length} Cihaz`
                  : '0 Cihaz'}
              </Text>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          <Text style={styles.gpSectionLabel}>DESTEK VE KURUMSAL</Text>
          <View style={styles.gpGroupCard}>
            <TouchableOpacity
              style={styles.gpRow}
              activeOpacity={0.7}
              onPress={() => setSupportModal({ open: true, mode: 'support' })}
            >
              <View style={styles.gpIconBox}>
                <Ionicons name="headset-outline" size={18} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpRowTitle}>Destek & İletişim</Text>
                <Text style={styles.gpRowSub}>Bize ulaşın, WhatsApp veya talep formu</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
            </TouchableOpacity>
            <View style={styles.gpDivider} />
            <TouchableOpacity
              style={styles.gpRow}
              activeOpacity={0.7}
              onPress={() => setSupportModal({ open: true, mode: 'about' })}
            >
              <View style={styles.gpIconBox}>
                <Ionicons name="document-text-outline" size={18} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpRowTitle}>Hakkımızda & Sözleşmeler</Text>
                <Text style={styles.gpRowSub}>Kurumsal bilgiler ve yasal metinler</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          {renderPushPrefsCard(true)}

          {/* UYGULAMA VE OTURUM */}
          <Text style={styles.gpSectionLabel}>UYGULAMA VE OTURUM</Text>
          <View style={styles.gpGroupCard}>
            <View style={styles.gpRow}>
              <View style={styles.gpIconBox}>
                <Ionicons name="information-circle-outline" size={18} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpRowTitle}>Uygulama Sürümü</Text>
                <Text style={styles.gpRowSub}>Düş Patikası Rehber</Text>
              </View>
              <Text style={styles.gpRightCount}>
                v{Constants?.expoConfig?.version || Constants?.manifest?.version || '1.0.0'}
              </Text>
            </View>
          </View>

          <TouchableOpacity style={styles.gpLogoutBtn} activeOpacity={0.85} onPress={onLogout}>
            <Ionicons name="log-out-outline" size={18} color={COLORS.primary} />
            <Text style={styles.gpLogoutText}>Çıkış Yap</Text>
          </TouchableOpacity>
        </ScrollView>
        <SupportInfoModal
          visible={supportModal.open}
          initialMode={supportModal.mode}
          user={user}
          onClose={() => setSupportModal({ open: false, mode: 'support' })}
        />
      </View>
    );
  }

  if (user) {
    const initials = `${(user.ad || 'D')[0] || ''}${(user.soyad || 'P')[0] || ''}`.toUpperCase();
    const menuItems = [
      { key: 'reservations', label: 'Rezervasyonlarım', sub: 'Yaklaşan ve geçmiş turlarınız', icon: 'calendar-outline' },
      { key: 'favorites', label: 'Favori Turlarım', sub: 'Beğendiğiniz turlar', icon: 'heart-outline' },
      { key: 'points', label: 'Düş Puanlarım', sub: 'Puan bakiyeniz ve hareketler', icon: 'gift-outline' },
      { key: 'profile', label: 'Profil Bilgilerim', sub: 'Kişisel bilgiler, T.C. ve adres', icon: 'person-outline' },
      { key: 'password', label: 'Şifre Değiştir', sub: 'Hesap şifrenizi güncelleyin', icon: 'lock-closed-outline' },
      { key: 'payments', label: 'Ödemeler', sub: 'Ödeme geçmişiniz', icon: 'receipt-outline' },
    ];

    const handleMemberSaveProfile = async () => {
      setMMsg('');
      setMErr('');
      if (!mAd.trim() || !mEmail.trim()) {
        setMErr('Ad ve E-Posta alanları zorunludur.');
        return;
      }
      const cleanTc = mTcno.replace(/\D/g, '');
      if (cleanTc !== '' && cleanTc.length !== 11) {
        setMErr('T.C. Kimlik Numarası 11 haneli olmalıdır.');
        return;
      }
      setMSaving(true);
      try {
        const res = await api.updateMemberProfile(user.token, {
          ad: mAd.trim(),
          soyad: mSoyad.trim(),
          email: mEmail.trim(),
          telefon: mTelefon.trim(),
          tcno: cleanTc,
          ulke: mUlke.trim() || 'Türkiye',
          sehir: mSehir.trim(),
          adres: mAdres.trim(),
        });
        if (res?.ok) {
          onUserUpdate && onUserUpdate(res.user);
          setMMsg(res.message || 'Profil bilgileriniz güncellendi.');
        } else {
          setMErr(res?.error || 'Bilgiler güncellenemedi.');
        }
      } catch {
        setMErr('Sunucuya bağlanılamadı.');
      }
      setMSaving(false);
    };

    const handleMemberSavePassword = async () => {
      setMMsg('');
      setMErr('');
      if (!mCurPass || !mNewPass || !mNewPass2) {
        setMErr('Tüm şifre alanlarını doldurun.');
        return;
      }
      if (mNewPass.length < 6) {
        setMErr('Yeni şifre en az 6 karakter olmalıdır.');
        return;
      }
      if (mNewPass !== mNewPass2) {
        setMErr('Yeni şifreler birbiriyle eşleşmiyor.');
        return;
      }
      setMSaving(true);
      try {
        const res = await api.updateMemberProfile(user.token, {
          current_password: mCurPass,
          new_password: mNewPass,
        });
        if (res?.ok) {
          setMCurPass('');
          setMNewPass('');
          setMNewPass2('');
          setMMsg(res.message || 'Şifreniz güncellendi.');
        } else {
          setMErr(res?.error || 'Şifre güncellenemedi.');
        }
      } catch {
        setMErr('Sunucuya bağlanılamadı.');
      }
      setMSaving(false);
    };

    if (memberTab !== 'dashboard') {
      if (voucherOpen && selectedRez) {
        return (
          <VoucherModal
            voucher={selectedRez}
            onClose={() => {
              setVoucherOpen(false);
              if (memberTab !== 'reservations') setSelectedRez(null);
            }}
          />
        );
      }

      if (memberTab === 'reservations' && selectedRez) {
        const normDurum = (d) => {
          const s = String(d || '').toLowerCase();
          if (s === 'onayli' || s === 'onaylandi' || s === '1' || s === 'tamamlandi') return 'onayli';
          if (s === 'iptal' || s === '2') return 'iptal';
          return 'beklemede';
        };
        const dKey = normDurum(selectedRez.durum);
        const bs =
          dKey === 'onayli'
            ? { bg: '#ECFDF5', fg: '#15804E', label: 'Onaylandı' }
            : dKey === 'iptal'
            ? { bg: '#FEF2F2', fg: '#DC2626', label: 'İptal Edildi' }
            : { bg: '#FFFBEB', fg: '#B45309', label: 'Beklemede' };

        return (
          <View style={styles.gpRoot}>
            <View style={styles.gpTopBar}>
              <TouchableOpacity style={styles.gpBackBtn} activeOpacity={0.7} onPress={() => setSelectedRez(null)}>
                <Ionicons name="chevron-back" size={22} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.gpHeaderTitle, FONTS.bold]}>Rezervasyon Detayı</Text>
              <View style={styles.gpBackBtn} />
            </View>

            <ScrollView contentContainerStyle={styles.gpScroll} showsVerticalScrollIndicator={false}>
              {/* Tur Özeti Kartı */}
              <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: '#E8ECF1', borderRadius: 14, padding: 14, marginBottom: 14, gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text style={[{ fontSize: 12, color: colors.text }, FONTS.bold]}>
                      #{selectedRez.reservation_code}
                    </Text>
                  </View>
                  <View style={{ backgroundColor: bs.bg, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text style={[{ fontSize: 11.5, color: bs.fg }, FONTS.bold]}>{bs.label}</Text>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <Image
                    source={{ uri: selectedRez.tur_resim || DEFAULT_TOUR_IMAGE }}
                    style={{ width: 68, height: 68, borderRadius: 12, backgroundColor: colors.surface }}
                    resizeMode="cover"
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[{ fontSize: 15, color: colors.text, lineHeight: 20 }, FONTS.bold]} numberOfLines={2}>
                      {selectedRez.tur_adi || `Tur #${selectedRez.tur_id}`}
                    </Text>
                    <Text style={[{ fontSize: 15, color: COLORS.primary }, FONTS.bold]}>
                      {selectedRez.toplamtutar} {selectedRez.para_amblem || 'TRY'}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Seyahat & İletişim Bilgileri */}
              <Text style={[styles.gpSectionLabel, FONTS.bold]}>SEYAHAT & İLETİŞİM BİLGİLERİ</Text>
              <View style={[styles.gpGroupCard, { paddingHorizontal: 14, paddingVertical: 4, marginBottom: 14 }]}>
                {[
                  ['Tur Tarihi', selectedRez.tur_tarihi || '-'],
                  ['Katılımcı Sayısı', `${selectedRez.kisi_sayisi || 1} Kişi`],
                  ['Ödeme Yöntemi', selectedRez.payment_gateway || 'Online'],
                  ['İletişim Ad Soyad', selectedRez.adsoyad || '-'],
                  ['Telefon', selectedRez.telefon || '-'],
                  ['E-Posta', selectedRez.email || '-'],
                  ['Kayıt Tarihi', selectedRez.rezervasyon_tarihi || '-'],
                  ...(selectedRez.notlar ? [['Rezervasyon Notu', selectedRez.notlar]] : []),
                ].map(([k, v], i) => (
                  <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: colors.border, gap: 12 }}>
                    <Text style={[{ fontSize: 13, color: colors.textMuted }, FONTS.medium]}>{k}</Text>
                    <Text style={[{ fontSize: 13, color: colors.text, flex: 1, textAlign: 'right' }, FONTS.bold]}>{v}</Text>
                  </View>
                ))}
              </View>

              {(selectedRez.fatura_farkli || selectedRez.fatura_unvan || selectedRez.fatura_vergi_no) ? (
                <>
                  <Text style={[styles.gpSectionLabel, FONTS.bold]}>FATURA BİLGİLERİ</Text>
                  <View style={[styles.gpGroupCard, { paddingHorizontal: 14, paddingVertical: 4, marginBottom: 14 }]}>
                    {[
                      ['Ünvan', selectedRez.fatura_unvan || '-'],
                      ['Vergi Dairesi', selectedRez.fatura_vergi_dairesi || '-'],
                      ['Vergi / TC No', selectedRez.fatura_vergi_no || '-'],
                      ['Fatura Adresi', selectedRez.fatura_adres || '-'],
                    ].map(([k, v], i) => (
                      <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: colors.border, gap: 12 }}>
                        <Text style={[{ fontSize: 13, color: colors.textMuted }, FONTS.medium]}>{k}</Text>
                        <Text style={[{ fontSize: 13, color: colors.text, flex: 1, textAlign: 'right' }, FONTS.bold]}>{v}</Text>
                      </View>
                    ))}
                  </View>
                </>
              ) : null}

              {/* Katılımcı Bilgileri (Odada Kalanlar) */}
              {Array.isArray(selectedRez.misafirler) && selectedRez.misafirler.length > 0 ? (
                <View style={{ marginTop: 4, marginBottom: 16 }}>
                  <Text style={[styles.gpSectionLabel, { marginBottom: 12 }, FONTS.bold]}>KATILIMCI BİLGİLERİ (ODADA KALANLAR)</Text>
                  <View style={{ gap: 10 }}>
                    {selectedRez.misafirler.map((m, mi) => (
                      <View key={mi} style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: '#E8ECF1', borderRadius: 14, padding: 14, gap: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <Text style={[{ fontSize: 14, color: colors.text }, FONTS.bold]}>
                            {mi + 1}. {m.adsoyad || 'Katılımcı'}
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 6 }}>
                            <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
                              <Text style={[{ fontSize: 11, color: colors.textMuted }, FONTS.bold]}>{m.oda ? `${m.oda}. Oda` : '1. Oda'}</Text>
                            </View>
                            <View style={{ backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
                              <Text style={[{ fontSize: 11, color: COLORS.primary }, FONTS.bold]}>{m.tip || 'Yetişkin'}</Text>
                            </View>
                          </View>
                        </View>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                          {m.telefon ? <Text style={[{ fontSize: 12.5, color: colors.textMuted }, FONTS.regular]}>Tel: {m.telefon}</Text> : null}
                          {m.tc ? <Text style={[{ fontSize: 12.5, color: colors.textMuted }, FONTS.regular]}>TC: {m.tc}</Text> : null}
                          {m.dogumtarihi ? <Text style={[{ fontSize: 12.5, color: colors.textMuted }, FONTS.regular]}>Doğum: {m.dogumtarihi}</Text> : null}
                          {m.binisyeri ? <Text style={[{ fontSize: 12.5, color: colors.textMuted }, FONTS.regular]}>Biniş: {m.binisyeri}</Text> : null}
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              {selectedRez.notlar ? (
                <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, marginBottom: 14 }}>
                  <Text style={[{ fontSize: 12, color: colors.textMuted, marginBottom: 4 }, FONTS.semibold]}>Notlar</Text>
                  <Text style={[{ fontSize: 13, color: '#334155', lineHeight: 19 }, FONTS.regular]}>{selectedRez.notlar}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  height: 48,
                  borderRadius: 14,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                  marginTop: 4,
                }}
                activeOpacity={0.85}
                onPress={() => setVoucherOpen(true)}
              >
                <Ionicons name="document-text-outline" size={18} color={colors.text} />
                <Text style={[{ fontSize: 14, color: colors.text }, FONTS.bold]}>Voucher Görüntüle</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        );
      }

      if (memberTab === 'payments' && selectedPayment) {
        const dStr = String(selectedPayment.durum || '').toLowerCase();
        const isPaid = dStr === 'onayli' || dStr === 'onaylandi' || dStr === '1' || dStr === 'tamamlandi';
        const isCancelled = dStr === 'iptal' || dStr === '2';
        const bs = isPaid
          ? { bg: '#ECFDF5', fg: '#15804E', label: 'Onaylandı' }
          : isCancelled
          ? { bg: '#FEF2F2', fg: '#DC2626', label: 'İade / İptal' }
          : { bg: '#FFFBEB', fg: '#B45309', label: 'Ödeme Bekliyor' };

        return (
          <View style={styles.gpRoot}>
            <View style={styles.gpTopBar}>
              <TouchableOpacity style={styles.gpBackBtn} activeOpacity={0.7} onPress={() => setSelectedPayment(null)}>
                <Ionicons name="chevron-back" size={22} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.gpHeaderTitle, FONTS.bold]}>Ödeme Makbuzu</Text>
              <TouchableOpacity
                style={styles.gpBackBtn}
                activeOpacity={0.7}
                onPress={() => {
                  const text = `Düş Patikası Turizm - Ödeme Makbuzu\nRezervasyon No: #${selectedPayment.reservation_code}\nTur: ${selectedPayment.tur_adi}\nTutar: ${selectedPayment.toplamtutar} ${selectedPayment.para_amblem || 'TRY'}\nYöntem: ${selectedPayment.payment_gateway}\nDurum: ${bs.label}\nTarih: ${selectedPayment.rezervasyon_tarihi}`;
                  Share.share({ message: text }).catch(() => {});
                }}
              >
                <Ionicons name="share-outline" size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.gpScroll} showsVerticalScrollIndicator={false}>
              <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 18, overflow: 'hidden' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                  <Image source={{ uri: LOGO_URL }} style={{ width: 120, height: 32, resizeMode: 'contain' }} />
                  <View style={{ backgroundColor: bs.bg, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text style={[{ fontSize: 11.5, color: bs.fg }, FONTS.bold]}>{bs.label}</Text>
                  </View>
                </View>

                <View style={{ padding: 16, alignItems: 'center', borderBottomWidth: 1, borderStyle: 'dashed', borderBottomColor: colors.border, gap: 4 }}>
                  <Text style={[{ fontSize: 11, color: colors.textMuted, letterSpacing: 0.6 }, FONTS.bold]}>TOPLAM ÖDEME TUTARI</Text>
                  <Text style={[{ fontSize: 24, color: COLORS.primary }, FONTS.bold]}>
                    {selectedPayment.toplamtutar} {selectedPayment.para_amblem || 'TRY'}
                  </Text>
                  <Text style={[{ fontSize: 12.5, color: colors.textMuted }, FONTS.semibold]}>
                    #{selectedPayment.reservation_code}
                  </Text>
                </View>

                <View style={{ padding: 16, gap: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                  <Text style={[{ fontSize: 11.5, color: colors.textMuted, letterSpacing: 0.4 }, FONTS.bold]}>İŞLEM DETAYLARI</Text>
                  {[
                    ['Tur Adı', selectedPayment.tur_adi || '-'],
                    ['Tur Tarihi', selectedPayment.tur_tarihi || '-'],
                    ['Katılımcı', `${selectedPayment.kisi_sayisi || 1} Kişi`],
                    ['Ödeme Yöntemi', selectedPayment.payment_gateway || 'Online'],
                    ['İşlem Tarihi', selectedPayment.rezervasyon_tarihi || '-'],
                    ...(selectedPayment.kupon_kodu ? [['Kupon İndirimi', `${selectedPayment.kupon_kodu} (-${selectedPayment.kupon_indirim})`]] : []),
                    ...(selectedPayment.kullanilan_puan > 0 ? [['Kullanılan Puan', `${selectedPayment.kullanilan_puan} Puan (-${selectedPayment.puan_indirim})`]] : []),
                  ].map(([k, v]) => (
                    <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                      <Text style={[{ fontSize: 13, color: colors.textMuted }, FONTS.medium]}>{k}</Text>
                      <Text style={[{ fontSize: 13, color: colors.text, textAlign: 'right', flex: 1 }, FONTS.bold]}>{v}</Text>
                    </View>
                  ))}
                </View>

                <View style={{ padding: 16, backgroundColor: colors.surface, gap: 6 }}>
                  <Text style={[{ fontSize: 11.5, color: colors.textMuted, letterSpacing: 0.4 }, FONTS.bold]}>FATURA & MÜŞTERİ BİLGİLERİ</Text>
                  {selectedPayment.fatura_farkli && selectedPayment.fatura_unvan ? (
                    <>
                      <Text style={[{ fontSize: 13, color: colors.text }, FONTS.bold]}>{selectedPayment.fatura_unvan}</Text>
                      <Text style={[{ fontSize: 12.5, color: colors.textMuted }, FONTS.regular]}>
                        Vergi Dairesi: {selectedPayment.fatura_vergi_dairesi || '-'} · VKN: {selectedPayment.fatura_vergi_no || '-'}
                      </Text>
                      {selectedPayment.fatura_adres ? (
                        <Text style={[{ fontSize: 12, color: colors.textMuted }, FONTS.regular]}>{selectedPayment.fatura_adres}</Text>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <Text style={[{ fontSize: 13, color: colors.text }, FONTS.bold]}>{selectedPayment.adsoyad || '-'}</Text>
                      <Text style={[{ fontSize: 12.5, color: colors.textMuted }, FONTS.regular]}>
                        {selectedPayment.telefon || '-'} · {selectedPayment.email || '-'}
                      </Text>
                    </>
                  )}
                </View>
              </View>
            </ScrollView>
          </View>
        );
      }

      const activeTitle = menuItems.find((m) => m.key === memberTab)?.label || 'Hesabım';
      return (
        <View style={styles.gpRoot}>
          <View style={styles.gpTopBar}>
            <TouchableOpacity style={styles.gpBackBtn} activeOpacity={0.7} onPress={() => { setSelectedRez(null); setVoucherOpen(false); setSelectedPayment(null); setMemberTab('dashboard'); }}>
              <Ionicons name="chevron-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.gpHeaderTitle, FONTS.bold]}>{activeTitle}</Text>
            {['reservations', 'favorites', 'points', 'payments'].includes(memberTab) ? (
              <TouchableOpacity style={styles.gpBackBtn} activeOpacity={0.7} onPress={() => loadMemberTab(memberTab)}>
                <Ionicons name="refresh-outline" size={20} color={colors.text} />
              </TouchableOpacity>
            ) : (
              <View style={styles.gpBackBtn} />
            )}
          </View>

          {memberLoading ? (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
              <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
          ) : (
          <ScrollView
            contentContainerStyle={styles.gpScroll}
            showsVerticalScrollIndicator={false}
            refreshControl={
              ['reservations', 'favorites', 'points', 'payments'].includes(memberTab) ? (
                <RefreshControl refreshing={false} onRefresh={() => loadMemberTab(memberTab)} colors={[COLORS.primary]} tintColor={COLORS.primary} />
              ) : undefined
            }
          >
            {memberTab === 'reservations' ? (() => {
              const allRez = memberData.reservations || [];
              const normDurum = (d) => {
                const s = String(d || '').toLowerCase();
                if (s === 'onayli' || s === 'onaylandi' || s === '1' || s === 'tamamlandi') return 'onayli';
                if (s === 'iptal' || s === '2') return 'iptal';
                return 'beklemede';
              };
              const cntOnay = allRez.filter((x) => normDurum(x.durum) === 'onayli').length;
              const cntBek = allRez.filter((x) => normDurum(x.durum) === 'beklemede').length;
              const cntIpt = allRez.filter((x) => normDurum(x.durum) === 'iptal').length;
              const q = rezSearch.trim().toLowerCase();
              const filteredRez = allRez.filter((x) => {
                const d = normDurum(x.durum);
                if (rezFilter !== 'all' && d !== rezFilter) return false;
                if (q) {
                  const hay = `${x.reservation_code || ''} ${x.tur_adi || ''}`.toLowerCase();
                  if (!hay.includes(q)) return false;
                }
                return true;
              });

              const badgeStyle = (d) => {
                if (d === 'onayli') return { bg: '#ECFDF5', fg: '#15804E', label: 'Onaylandı' };
                if (d === 'iptal') return { bg: '#FEF2F2', fg: '#DC2626', label: 'İptal Edildi' };
                return { bg: '#FFFBEB', fg: '#B45309', label: 'Beklemede' };
              };

              return (
                <View style={{ gap: 12 }}>
                  {/* 3'lü Özet Kart */}
                  <View style={styles.gpGroupCard}>
                    <View style={styles.memberStatsRow}>
                      <View style={styles.tbStatItem}>
                        <Text style={styles.memberStatVal}>{allRez.length}</Text>
                        <Text style={styles.tbStatLbl}>Toplam</Text>
                      </View>
                      <View style={styles.tbStatDivider} />
                      <View style={styles.tbStatItem}>
                        <Text style={[styles.memberStatVal, { color: '#15804E' }]}>{cntOnay}</Text>
                        <Text style={styles.tbStatLbl}>Onaylanan</Text>
                      </View>
                      <View style={styles.tbStatDivider} />
                      <View style={styles.tbStatItem}>
                        <Text style={[styles.memberStatVal, { color: '#B45309' }]}>{cntBek + cntIpt}</Text>
                        <Text style={styles.tbStatLbl}>Bekleyen / İptal</Text>
                      </View>
                    </View>
                  </View>

                  {/* Filtre Pill'leri */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {[
                      { key: 'all', label: `Tümü (${allRez.length})` },
                      { key: 'onayli', label: `Onaylandı (${cntOnay})` },
                      { key: 'beklemede', label: `Beklemede (${cntBek})` },
                      { key: 'iptal', label: `İptal (${cntIpt})` },
                    ].map((f) => {
                      const active = rezFilter === f.key;
                      return (
                        <TouchableOpacity
                          key={f.key}
                          onPress={() => setRezFilter(f.key)}
                          style={{
                            paddingHorizontal: 13,
                            paddingVertical: 8,
                            borderRadius: 20,
                            backgroundColor: active ? COLORS.primary : colors.surface,
                          }}
                        >
                          <Text style={{ fontSize: 12.5, fontWeight: '700', color: active ? '#FFFFFF' : colors.textMuted }}>
                            {f.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {/* Arama Kutusu */}
                  <View style={styles.gpPillInputWrap}>
                    <Ionicons name="search-outline" size={18} color={colors.textMuted} />
                    <TextInput
                      style={styles.gpPillInput}
                      value={rezSearch}
                      onChangeText={setRezSearch}
                      placeholder="Tur adı veya rezervasyon kodu ara..."
                      placeholderTextColor={colors.textMuted}
                    />
                    {rezSearch ? (
                      <TouchableOpacity onPress={() => setRezSearch('')}>
                        <Ionicons name="close-circle" size={18} color="#94A3B8" />
                      </TouchableOpacity>
                    ) : null}
                  </View>

                  {filteredRez.length === 0 ? (
                    <View style={styles.gpEmptyDevices}>
                      <Ionicons name="calendar-outline" size={28} color="#94A3B8" />
                      <Text style={styles.gpRowTitle}>Rezervasyon bulunamadı</Text>
                      <Text style={[styles.gpRowSub, { textAlign: 'center' }]}>
                        {allRez.length === 0 ? 'Satın aldığınız turlar burada listelenir.' : 'Arama/filtre kriterine uygun kayıt yok.'}
                      </Text>
                    </View>
                  ) : (
                    filteredRez.map((r, idx) => {
                      const dKey = normDurum(r.durum);
                      const bs = badgeStyle(dKey);
                      return (
                        <TouchableOpacity
                          key={r.id || idx}
                          activeOpacity={0.85}
                          onPress={() => setSelectedRez(r)}
                          style={{
                            backgroundColor: colors.card,
                            borderWidth: 1,
                            borderColor: '#E8ECF1',
                            borderRadius: 14,
                            padding: 14,
                            gap: 12,
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                            <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 }}>
                              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>
                                #{r.reservation_code}
                              </Text>
                            </View>
                            <View style={{ backgroundColor: bs.bg, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 }}>
                              <Text style={{ fontSize: 11.5, fontWeight: '700', color: bs.fg }}>{bs.label}</Text>
                            </View>
                          </View>

                          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                            <Image
                              source={{ uri: r.tur_resim || DEFAULT_TOUR_IMAGE }}
                              style={{ width: 68, height: 68, borderRadius: 12, backgroundColor: colors.surface }}
                              resizeMode="cover"
                            />
                            <View style={{ flex: 1, gap: 4 }}>
                              <Text style={{ fontSize: 14.5, fontWeight: '700', color: colors.text }} numberOfLines={2}>
                                {r.tur_adi || `Tur #${r.tur_id}`}
                              </Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Ionicons name="calendar-outline" size={13} color={colors.textMuted} />
                                <Text style={{ fontSize: 12.5, color: colors.textMuted }}>
                                  {r.tur_tarihi || r.rezervasyon_tarihi || '-'}
                                </Text>
                              </View>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Ionicons name="people-outline" size={13} color={colors.textMuted} />
                                <Text style={{ fontSize: 12.5, color: colors.textMuted }}>
                                  {r.kisi_sayisi || 1} Kişi · {r.payment_gateway || 'Online'}
                                </Text>
                              </View>
                            </View>
                          </View>

                          <View style={{ height: 1, backgroundColor: colors.surface }} />

                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <View>
                              <Text style={{ fontSize: 11, color: colors.textMuted }}>Toplam Tutar</Text>
                              <Text style={{ fontSize: 15.5, fontWeight: '800', color: COLORS.primary }}>
                                {r.toplamtutar} {r.para_amblem || 'TRY'}
                              </Text>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              {Number(r.durum) !== 2 && (
                                <TouchableOpacity
                                  activeOpacity={0.8}
                                  onPress={() => setReqModal({ open: true, rez: r, tip: 'degisiklik', mesaj: '', sending: false })}
                                  style={{ backgroundColor: isDark ? 'rgba(225,29,72,0.14)' : '#FFF1F2', borderWidth: 1, borderColor: isDark ? 'rgba(225,29,72,0.35)' : '#FECDD3', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 }}
                                >
                                  <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.primary }}>İptal / Değişiklik</Text>
                                </TouchableOpacity>
                              )}
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 }}>
                                <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.text }}>Detaylar</Text>
                                <Ionicons name="chevron-forward" size={14} color={colors.text} />
                              </View>
                            </View>
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </View>
              );
            })() : memberTab === 'points' ? (() => {
              const balance = memberData.balance ?? user.puan ?? 0;
              const sum = memberData.pointsSummary || { bekleyen: 0, kazanilan: 0, kullanilan: 0 };
              const allPts = memberData.points || [];
              const filteredPts = allPts.filter((p) => pointsFilter === 'all' || p.tip === pointsFilter);

              return (
                <View style={{ gap: 14 }}>
                  {/* Mevcut Bakiye Hero Kartı */}
                  <View style={[styles.memberPointsBanner, { padding: 16 }]}>
                    <View style={{ gap: 3 }}>
                      <Text style={[styles.memberPointsLabel, FONTS.bold]}>MEVCUT BAKİYE</Text>
                      <Text style={[styles.memberPointsVal, FONTS.bold]}>{balance} Puan</Text>
                      <Text style={[{ fontSize: 12.5, color: colors.textMuted }, FONTS.medium]}>
                        TL Karşılığı: {memberData.tlValue || '0,00'} ₺
                      </Text>
                    </View>
                    <View style={[styles.gpIconBox, { width: 44, height: 44, borderRadius: 12 }]}>
                      <Ionicons name="gift-outline" size={22} color={COLORS.primary} />
                    </View>
                  </View>

                  {/* 3'lü Puan Özet Satırı */}
                  <View style={styles.gpGroupCard}>
                    <View style={styles.memberStatsRow}>
                      <View style={styles.tbStatItem}>
                        <Text style={[{ fontSize: 16, color: '#B45309' }, FONTS.bold]}>{sum.bekleyen || 0}</Text>
                        <Text style={[styles.tbStatLbl, FONTS.medium]}>Onay Bekleyen</Text>
                      </View>
                      <View style={styles.tbStatDivider} />
                      <View style={styles.tbStatItem}>
                        <Text style={[{ fontSize: 16, color: '#15804E' }, FONTS.bold]}>{sum.kazanilan || 0}</Text>
                        <Text style={[styles.tbStatLbl, FONTS.medium]}>Kazanılan</Text>
                      </View>
                      <View style={styles.tbStatDivider} />
                      <View style={styles.tbStatItem}>
                        <Text style={[{ fontSize: 16, color: colors.text }, FONTS.bold]}>{sum.kullanilan || 0}</Text>
                        <Text style={[styles.tbStatLbl, FONTS.medium]}>Kullanılan</Text>
                      </View>
                    </View>
                  </View>

                  {/* Nasıl Kazanılır Rehberi */}
                  <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: '#E8ECF1', borderRadius: 14, padding: 14, gap: 10 }}>
                    <Text style={[{ fontSize: 13.5, color: colors.text }, FONTS.bold]}>Düş Puan Nasıl Kazanılır?</Text>
                    {[
                      ['map-outline', '#1D4ED8', '1. Rezervasyon Yapın', 'Her tur rezervasyonunuzda seyahat bedelinden Düş Puan kazanın.'],
                      ['sparkles-outline', '#D97706', '2. Seyahate Katılın', 'Tur tamamlandığında puanlarınız hesabınıza anında yüklensin.'],
                      ['airplane-outline', COLORS.primary, '3. İndirimli Gezin', 'Biriken puanlarınızı sonraki tur ödemesinde indirim olarak kullanın.'],
                    ].map(([ic, col, ttl, desc]) => (
                      <View key={ttl} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                        <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
                          <Ionicons name={ic} size={16} color={col} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[{ fontSize: 13, color: colors.text }, FONTS.bold]}>{ttl}</Text>
                          <Text style={[{ fontSize: 12, color: colors.textMuted, lineHeight: 17 }, FONTS.regular]}>{desc}</Text>
                        </View>
                      </View>
                    ))}
                  </View>

                  {/* Puan Hareketleri Başlık & Filtreler */}
                  <View style={{ gap: 8 }}>
                    <Text style={[styles.gpSectionLabel, { marginBottom: 0 }, FONTS.bold]}>PUAN HAREKETLERİ</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {[
                        { key: 'all', label: 'Tümü' },
                        { key: 'kazanilan', label: 'Kazanılan' },
                        { key: 'kullanilan', label: 'Kullanılan' },
                        { key: 'bekleyen', label: 'Bekleyen' },
                      ].map((f) => {
                        const active = pointsFilter === f.key;
                        return (
                          <TouchableOpacity
                            key={f.key}
                            onPress={() => setPointsFilter(f.key)}
                            style={{
                              paddingHorizontal: 13,
                              paddingVertical: 7,
                              borderRadius: 20,
                              backgroundColor: active ? COLORS.primary : colors.surface,
                            }}
                          >
                            <Text style={[{ fontSize: 12, color: active ? '#FFFFFF' : colors.textMuted }, FONTS.bold]}>
                              {f.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  {filteredPts.length === 0 ? (
                    <View style={styles.gpEmptyDevices}>
                      <Ionicons name="gift-outline" size={26} color="#94A3B8" />
                      <Text style={[styles.gpRowTitle, FONTS.bold]}>Puan hareketi bulunmuyor</Text>
                    </View>
                  ) : (
                    <View style={{ gap: 10 }}>
                      {filteredPts.map((p, idx) => {
                        const isNeg = p.tip === 'kullanilan' || Number(p.puan) < 0;
                        const isPending = p.tip === 'bekleyen';
                        const badgeBg = isPending ? '#FFFBEB' : isNeg ? '#FEF2F2' : '#ECFDF5';
                        const badgeFg = isPending ? '#B45309' : isNeg ? '#DC2626' : '#15804E';
                        const badgeLbl = isPending ? 'Bekliyor' : isNeg ? 'Kullanıldı' : 'Kazanıldı';
                        const valText = `${isNeg ? '-' : '+'}${Math.abs(Number(p.puan || 0))} Puan`;
                        return (
                          <View key={p.id || idx} style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: '#E8ECF1', borderRadius: 14, padding: 14, gap: 8 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                              <Text style={[{ fontSize: 12, color: colors.textMuted }, FONTS.medium]}>{p.tarih || '-'}</Text>
                              <View style={{ backgroundColor: badgeBg, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 3 }}>
                                <Text style={[{ fontSize: 11, color: badgeFg }, FONTS.bold]}>{badgeLbl}</Text>
                              </View>
                            </View>
                            <Text style={[{ fontSize: 13.5, color: colors.text }, FONTS.bold]}>
                              {p.aciklama || 'Puan Hareketi'}
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                              {p.rezervasyon_kodu ? (
                                <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
                                  <Text style={[{ fontSize: 11.5, color: colors.textMuted }, FONTS.bold]}>#{p.rezervasyon_kodu}</Text>
                                </View>
                              ) : <View />}
                              <Text style={[{ fontSize: 14, color: badgeFg }, FONTS.bold]}>{valText}</Text>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              );
            })() : memberTab === 'favorites' ? (
              memberData.favorites.length === 0 ? (
                <View style={styles.gpEmptyDevices}>
                  <Ionicons name="heart-outline" size={28} color="#94A3B8" />
                  <Text style={[styles.gpRowTitle, FONTS.bold]}>Favori turunuz bulunmuyor</Text>
                  <Text style={[styles.gpRowSub, { textAlign: 'center' }, FONTS.regular]}>
                    Beğendiğiniz turların sağ üstündeki kalp ikonuna dokunarak buraya ekleyebilirsiniz.
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 12 }}>
                  {memberData.favorites.map((f, idx) => (
                    <View
                      key={f.id || idx}
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: '#E8ECF1',
                        borderRadius: 14,
                        padding: 14,
                        gap: 12,
                      }}
                    >
                      <TouchableOpacity
                        style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}
                        activeOpacity={0.82}
                        onPress={() => onOpenTourDetail && onOpenTourDetail({ id: f.id, title: f.baslik })}
                      >
                        <Image
                          source={{ uri: f.resim || DEFAULT_TOUR_IMAGE }}
                          style={{ width: 70, height: 70, borderRadius: 12, backgroundColor: colors.surface }}
                          resizeMode="cover"
                        />
                        <View style={{ flex: 1, gap: 4 }}>
                          <Text style={[{ fontSize: 14.5, color: colors.text, lineHeight: 20 }, FONTS.bold]} numberOfLines={2}>
                            {f.baslik}
                          </Text>
                          <Text style={[{ fontSize: 12.5, color: colors.textMuted }, FONTS.medium]}>
                            {[f.gunkonaklama || 'Kültür Turu', f.ulasim].filter(Boolean).join(' · ')}
                          </Text>
                          <Text style={[{ fontSize: 14.5, color: COLORS.primary }, FONTS.bold]}>
                            {Number(f.grup_talebi) === 1
                              ? 'Özel Grup Talebi'
                              : Number(f.fiyat) > 0
                              ? `${Number(f.fiyat).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${f.parabirim || 'TRY'}`
                              : 'Fiyat Alınız'}
                          </Text>
                        </View>
                      </TouchableOpacity>

                      <View style={{ height: 1, backgroundColor: colors.surface }} />

                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TouchableOpacity
                          style={{
                            flex: 1,
                            height: 40,
                            borderRadius: 10,
                            backgroundColor: colors.surface,
                            borderWidth: 1,
                            borderColor: colors.border,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                          }}
                          activeOpacity={0.8}
                          onPress={() => {
                            if (!user?.token) return;
                            api.toggleFavorite(user.token, f.id).then((res) => {
                              if (res?.ok && !res.favorited) {
                                setMemberData((prev) => ({
                                  ...prev,
                                  favorites: (prev.favorites || []).filter((item) => item.id !== f.id),
                                }));
                              }
                            }).catch(() => {});
                          }}
                        >
                          <Ionicons name="heart-dislike-outline" size={16} color="#DC2626" />
                          <Text style={[{ fontSize: 12.5, color: '#DC2626' }, FONTS.bold]}>Kaldır</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={{
                            flex: 1.4,
                            height: 40,
                            borderRadius: 10,
                            backgroundColor: COLORS.primary,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                          }}
                          activeOpacity={0.85}
                          onPress={() => onOpenTourDetail && onOpenTourDetail({ id: f.id, title: f.baslik })}
                        >
                          <Text style={[{ fontSize: 12.5, color: '#FFFFFF' }, FONTS.bold]}>Turu İncele →</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              )
            ) : memberTab === 'payments' ? (() => {
              const allPay = memberData.payments || [];
              const normP = (d) => {
                const s = String(d || '').toLowerCase();
                if (s === 'onayli' || s === 'onaylandi' || s === '1' || s === 'tamamlandi') return 'onayli';
                if (s === 'iptal' || s === '2') return 'iptal';
                return 'beklemede';
              };
              const cPaid = allPay.filter((x) => normP(x.durum) === 'onayli').length;
              const cWait = allPay.filter((x) => normP(x.durum) === 'beklemede').length;
              const cCanc = allPay.filter((x) => normP(x.durum) === 'iptal').length;
              const filteredPay = allPay.filter((x) => payFilter === 'all' || normP(x.durum) === payFilter);
              const payBadge = (d) => {
                if (d === 'onayli') return { bg: '#ECFDF5', fg: '#15804E', label: 'Onaylandı' };
                if (d === 'iptal') return { bg: '#FEF2F2', fg: '#DC2626', label: 'İade / İptal' };
                return { bg: '#FFFBEB', fg: '#B45309', label: 'Ödeme Bekliyor' };
              };

              return (
                <View style={{ gap: 14 }}>
                  <View style={styles.gpGroupCard}>
                    <View style={styles.memberStatsRow}>
                      <View style={styles.tbStatItem}>
                        <Text style={[{ fontSize: 16, color: '#15804E' }, FONTS.bold]}>{cPaid}</Text>
                        <Text style={[styles.tbStatLbl, FONTS.medium]}>Onaylı Ödeme</Text>
                      </View>
                      <View style={styles.tbStatDivider} />
                      <View style={styles.tbStatItem}>
                        <Text style={[{ fontSize: 16, color: '#B45309' }, FONTS.bold]}>{cWait}</Text>
                        <Text style={[styles.tbStatLbl, FONTS.medium]}>Bekleyen</Text>
                      </View>
                      <View style={styles.tbStatDivider} />
                      <View style={styles.tbStatItem}>
                        <Text style={[{ fontSize: 16, color: '#DC2626' }, FONTS.bold]}>{cCanc}</Text>
                        <Text style={[styles.tbStatLbl, FONTS.medium]}>İade / İptal</Text>
                      </View>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {[
                      { key: 'all', label: `Tümü (${allPay.length})` },
                      { key: 'onayli', label: `Onaylı (${cPaid})` },
                      { key: 'beklemede', label: `Bekleyen (${cWait})` },
                      { key: 'iptal', label: `İptal (${cCanc})` },
                    ].map((f) => {
                      const active = payFilter === f.key;
                      return (
                        <TouchableOpacity
                          key={f.key}
                          onPress={() => setPayFilter(f.key)}
                          style={{
                            paddingHorizontal: 13,
                            paddingVertical: 7,
                            borderRadius: 20,
                            backgroundColor: active ? COLORS.primary : colors.surface,
                          }}
                        >
                          <Text style={[{ fontSize: 12, color: active ? '#FFFFFF' : colors.textMuted }, FONTS.bold]}>
                            {f.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {filteredPay.length === 0 ? (
                    <View style={styles.gpEmptyDevices}>
                      <Ionicons name="receipt-outline" size={28} color="#94A3B8" />
                      <Text style={[styles.gpRowTitle, FONTS.bold]}>Ödeme kaydı bulunmuyor</Text>
                    </View>
                  ) : (
                    filteredPay.map((p, idx) => {
                      const bs = payBadge(normP(p.durum));
                      return (
                        <TouchableOpacity
                          key={p.id || idx}
                          activeOpacity={0.85}
                          onPress={() => {
                            const match = (memberData.reservations || []).find((r) => r.id === p.id || r.reservation_code === p.reservation_code) || p;
                            setSelectedRez(match);
                            setVoucherOpen(true);
                          }}
                          style={{
                            backgroundColor: colors.card,
                            borderWidth: 1,
                            borderColor: '#E8ECF1',
                            borderRadius: 14,
                            padding: 14,
                            gap: 10,
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                            <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 }}>
                              <Text style={[{ fontSize: 12, color: colors.text }, FONTS.bold]}>#{p.reservation_code}</Text>
                            </View>
                            <View style={{ backgroundColor: bs.bg, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 }}>
                              <Text style={[{ fontSize: 11.5, color: bs.fg }, FONTS.bold]}>{bs.label}</Text>
                            </View>
                          </View>

                          <Text style={[{ fontSize: 14.5, color: colors.text }, FONTS.bold]} numberOfLines={2}>
                            {p.tur_adi || `Rezervasyon #${p.reservation_code}`}
                          </Text>

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <Text style={[{ fontSize: 12.5, color: colors.textMuted }, FONTS.medium]}>
                              {p.tur_tarihi || '-'} · {p.payment_gateway || 'Online'}
                            </Text>
                          </View>

                          <View style={{ height: 1, backgroundColor: colors.surface }} />

                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                            <Text style={[{ fontSize: 15.5, color: COLORS.primary }, FONTS.bold]}>
                              {p.toplamtutar} {p.para_amblem || 'TRY'}
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 }}>
                              <Ionicons name="document-text-outline" size={14} color={colors.text} />
                              <Text style={[{ fontSize: 12.5, color: colors.text }, FONTS.bold]}>Voucher</Text>
                            </View>
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </View>
              );
            })() : memberTab === 'profile' ? (
              <View style={{ gap: 11 }}>
                {mErr ? (
                  <View style={styles.gpAlertErr}>
                    <Ionicons name="alert-circle-outline" size={17} color={COLORS.primary} />
                    <Text style={styles.gpAlertErrText}>{mErr}</Text>
                  </View>
                ) : null}
                {mMsg ? (
                  <View style={styles.gpAlertOk}>
                    <Ionicons name="checkmark-circle-outline" size={17} color="#15804E" />
                    <Text style={styles.gpAlertOkText}>{mMsg}</Text>
                  </View>
                ) : null}

                <Text style={styles.gpSectionLabel}>KİŞİSEL BİLGİLER</Text>
                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="person-outline" size={18} color={colors.textMuted} />
                  <TextInput style={styles.gpPillInput} value={mAd} onChangeText={setMAd} placeholder="Adınız *" placeholderTextcolor={colors.textMuted} />
                </View>
                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="person-outline" size={18} color={colors.textMuted} />
                  <TextInput style={styles.gpPillInput} value={mSoyad} onChangeText={setMSoyad} placeholder="Soyadınız" placeholderTextcolor={colors.textMuted} />
                </View>
                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="mail-outline" size={18} color={colors.textMuted} />
                  <TextInput style={styles.gpPillInput} value={mEmail} onChangeText={setMEmail} placeholder="E-Posta Adresi *" placeholderTextcolor={colors.textMuted} autoCapitalize="none" keyboardType="email-address" />
                </View>
                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="call-outline" size={18} color={colors.textMuted} />
                  <TextInput style={styles.gpPillInput} value={mTelefon} onChangeText={setMTelefon} placeholder="Telefon Numarası" placeholderTextcolor={colors.textMuted} keyboardType="phone-pad" />
                </View>
                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="card-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.gpPillInput}
                    value={mTcno}
                    onChangeText={(t) => setMTcno(t.replace(/\D/g, '').slice(0, 11))}
                    placeholder="T.C. Kimlik Numarası (11 hane)"
                    placeholderTextcolor={colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={11}
                  />
                </View>

                <Text style={[styles.gpSectionLabel, { marginTop: 6 }]}>ADRES VE İLETİŞİM</Text>
                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="globe-outline" size={18} color={colors.textMuted} />
                  <TextInput style={styles.gpPillInput} value={mUlke} onChangeText={setMUlke} placeholder="Ülke" placeholderTextcolor={colors.textMuted} />
                </View>
                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="location-outline" size={18} color={colors.textMuted} />
                  <TextInput style={styles.gpPillInput} value={mSehir} onChangeText={setMSehir} placeholder="Şehir" placeholderTextcolor={colors.textMuted} />
                </View>
                <View style={[styles.gpPillInputWrap, { height: 86, alignItems: 'flex-start', paddingTop: 12 }]}>
                  <Ionicons name="home-outline" size={18} color={colors.textMuted} style={{ marginTop: 2 }} />
                  <TextInput
                    style={[styles.gpPillInput, { height: 68, textAlignVertical: 'top' }]}
                    value={mAdres}
                    onChangeText={setMAdres}
                    placeholder="Açık Adres"
                    placeholderTextcolor={colors.textMuted}
                    multiline
                  />
                </View>

                <TouchableOpacity
                  style={[styles.gpPillSaveBtn, mSaving && { opacity: 0.65 }]}
                  activeOpacity={0.85}
                  disabled={mSaving}
                  onPress={handleMemberSaveProfile}
                >
                  {mSaving ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.gpSaveBtnText}>Bilgileri Kaydet →</Text>}
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ gap: 11 }}>
                {mErr ? (
                  <View style={styles.gpAlertErr}>
                    <Ionicons name="alert-circle-outline" size={17} color={COLORS.primary} />
                    <Text style={styles.gpAlertErrText}>{mErr}</Text>
                  </View>
                ) : null}
                {mMsg ? (
                  <View style={styles.gpAlertOk}>
                    <Ionicons name="checkmark-circle-outline" size={17} color="#15804E" />
                    <Text style={styles.gpAlertOkText}>{mMsg}</Text>
                  </View>
                ) : null}

                <Text style={styles.gpSectionLabel}>ŞİFRE DEĞİŞTİR</Text>
                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
                  <TextInput style={styles.gpPillInput} value={mCurPass} onChangeText={setMCurPass} placeholder="Mevcut Şifre *" placeholderTextcolor={colors.textMuted} secureTextEntry />
                </View>
                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="key-outline" size={18} color={colors.textMuted} />
                  <TextInput style={styles.gpPillInput} value={mNewPass} onChangeText={setMNewPass} placeholder="Yeni Şifre (En az 6 karakter) *" placeholderTextcolor={colors.textMuted} secureTextEntry />
                </View>
                <View style={styles.gpPillInputWrap}>
                  <Ionicons name="key-outline" size={18} color={colors.textMuted} />
                  <TextInput style={styles.gpPillInput} value={mNewPass2} onChangeText={setMNewPass2} placeholder="Yeni Şifre (Tekrar) *" placeholderTextcolor={colors.textMuted} secureTextEntry />
                </View>

                <TouchableOpacity
                  style={[styles.gpPillSaveBtn, mSaving && { opacity: 0.65 }]}
                  activeOpacity={0.85}
                  disabled={mSaving}
                  onPress={handleMemberSavePassword}
                >
                  {mSaving ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.gpSaveBtnText}>Şifreyi Güncelle →</Text>}
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
          )}
          <Modal visible={reqModal.open} transparent animationType="fade" onRequestClose={() => setReqModal((p) => ({ ...p, open: false }))}>
            <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 20 }}>
              <View style={{ backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 18, gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>İptal / Değişiklik Talebi</Text>
                  <TouchableOpacity onPress={() => setReqModal((p) => ({ ...p, open: false }))}>
                    <Ionicons name="close" size={22} color={colors.text} />
                  </TouchableOpacity>
                </View>
                <Text style={{ fontSize: 12.5, color: colors.textMuted }}>
                  #{reqModal.rez?.reservation_code} · {reqModal.rez?.tur_adi || 'Tur'}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[
                    { k: 'degisiklik', l: 'Değişiklik Talebi' },
                    { k: 'iptal', l: 'İptal Talebi' },
                  ].map((opt) => {
                    const act = reqModal.tip === opt.k;
                    return (
                      <TouchableOpacity
                        key={opt.k}
                        onPress={() => setReqModal((p) => ({ ...p, tip: opt.k }))}
                        style={{
                          flex: 1,
                          paddingVertical: 9,
                          borderRadius: 10,
                          alignItems: 'center',
                          backgroundColor: act ? COLORS.primary : colors.surface,
                          borderWidth: 1,
                          borderColor: act ? COLORS.primary : colors.border,
                        }}
                      >
                        <Text style={{ fontSize: 12.5, fontWeight: '700', color: act ? '#FFFFFF' : colors.text }}>{opt.l}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TextInput
                  style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, minHeight: 84, fontSize: 13.5, color: colors.text, textAlignVertical: 'top' }}
                  placeholder="Talep detayınızı yazabilirsiniz (opsiyonel)..."
                  placeholderTextColor={colors.textMuted}
                  multiline
                  value={reqModal.mesaj}
                  onChangeText={(t) => setReqModal((p) => ({ ...p, mesaj: t }))}
                />
                <TouchableOpacity
                  disabled={reqModal.sending}
                  style={{ backgroundColor: COLORS.primary, borderRadius: 10, height: 44, alignItems: 'center', justifyContent: 'center', opacity: reqModal.sending ? 0.65 : 1 }}
                  onPress={async () => {
                    if (!reqModal.rez || reqModal.sending) return;
                    setReqModal((p) => ({ ...p, sending: true }));
                    try {
                      const res = await api.reservationRequest(user?.token || user?.hash || '', {
                        reservation_code: reqModal.rez.reservation_code,
                        tur_adi: reqModal.rez.tur_adi || '',
                        tur_tarihi: reqModal.rez.tur_tarihi || '',
                        talep_tipi: reqModal.tip,
                        mesaj: reqModal.mesaj,
                      });
                      if (res?.ok) {
                        setReqModal({ open: false, rez: null, tip: 'degisiklik', mesaj: '', sending: false });
                        Alert.alert('Talep Alındı', res.message || 'Talebiniz ekibimize iletildi.');
                      } else {
                        Alert.alert('Hata', res?.error || 'Talep gönderilemedi.');
                        setReqModal((p) => ({ ...p, sending: false }));
                      }
                    } catch {
                      Alert.alert('Hata', 'Sunucuya bağlanılamadı.');
                      setReqModal((p) => ({ ...p, sending: false }));
                    }
                  }}
                >
                  {reqModal.sending ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>Talebi Gönder →</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
        </View>
      );
    }

    if (memberOffline) {
      return (
        <View style={styles.gpRoot}>
          <View style={styles.gpTopBar}>
            <TouchableOpacity style={styles.gpBackBtn} activeOpacity={0.7} onPress={onBack}>
              <Ionicons name="chevron-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.gpHeaderTitle}>Profilim</Text>
            <View style={styles.gpBackBtn} />
          </View>
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28, gap: 12 }}>
            <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="cloud-offline-outline" size={32} color={colors.textMuted} />
            </View>
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
              İnternet Bağlantınız Yok
            </Text>
            <Text style={{ fontSize: 13.5, color: colors.textMuted, textAlign: 'center', lineHeight: 20 }}>
              Hesap bilgilerinizi ve rezervasyonlarınızı görmek için internete bağlanın. Turdaysanız alt menüden Rehberim sekmesine geçip Wi-Fi ile dinleyebilirsiniz.
            </Text>
            <TouchableOpacity
              style={{ marginTop: 4, backgroundColor: COLORS.primary, borderRadius: 12, paddingHorizontal: 22, paddingVertical: 12 }}
              activeOpacity={0.85}
              onPress={loadMemberOverview}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14 }}>Tekrar Dene</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    return (
      <View style={[styles.gpRoot, { backgroundColor: colors.bg }]}>
        <View style={[styles.gpTopBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <TouchableOpacity style={[styles.gpBackBtn, { backgroundColor: colors.surface }]} activeOpacity={0.7} onPress={onBack}>
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.gpHeaderTitle, { color: colors.text }]}>Profilim</Text>
          <View style={[styles.gpBackBtn, { backgroundColor: 'transparent' }]} />
        </View>

        <ScrollView contentContainerStyle={styles.gpScroll} showsVerticalScrollIndicator={false}>
          {/* Kullanıcı Özet Kartı (Flat) */}
          <View style={[styles.gpHeroCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.gpAvatar}>
              <Text style={styles.gpAvatarText}>{initials}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.gpName, { color: colors.text }]} numberOfLines={1}>
                Hoş geldin, {[user.ad, user.soyad].filter(Boolean).join(' ') || user.ad}
              </Text>
              <Text style={[styles.gpEmail, { color: colors.textMuted }]} numberOfLines={1}>{user.email}</Text>
            </View>
            <TouchableOpacity style={[styles.gpIconBox, { backgroundColor: colors.surface }]} onPress={() => loadMemberTab('profile')}>
              <Ionicons name="create-outline" size={18} color={colors.primary} />
            </TouchableOpacity>
          </View>

          {/* Özet Sayaçlar + Düş Puan */}
          <View style={[styles.gpGroupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.memberStatsRow}>
              <TouchableOpacity style={styles.tbStatItem} onPress={() => loadMemberTab('reservations')}>
                <Text style={[styles.memberStatVal, { color: colors.text }]}>{memberData.reservations.length || 0}</Text>
                <Text style={[styles.tbStatLbl, { color: colors.textMuted }]}>Seyahat</Text>
              </TouchableOpacity>
              <View style={[styles.tbStatDivider, { backgroundColor: colors.border }]} />
              <TouchableOpacity style={styles.tbStatItem} onPress={() => loadMemberTab('favorites')}>
                <Text style={[styles.memberStatVal, { color: colors.text }]}>{memberData.favorites.length || 0}</Text>
                <Text style={[styles.tbStatLbl, { color: colors.textMuted }]}>Favori</Text>
              </TouchableOpacity>
              <View style={[styles.tbStatDivider, { backgroundColor: colors.border }]} />
              <TouchableOpacity style={styles.tbStatItem} onPress={() => loadMemberTab('points')}>
                <Text style={[styles.memberStatVal, { color: colors.primary }]}>{memberData.balance || user.puan || 0}</Text>
                <Text style={[styles.tbStatLbl, { color: colors.primary, fontWeight: '700' }]}>Düş Puan</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* HESABIM */}
          <Text style={styles.gpSectionLabel}>HESABIM</Text>
          <View style={[styles.gpGroupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {menuItems.map((item, idx) => (
              <View key={item.key}>
                {idx > 0 && <View style={[styles.gpDivider, { backgroundColor: colors.border }]} />}
                <TouchableOpacity
                  style={styles.gpRow}
                  activeOpacity={0.7}
                  onPress={() => loadMemberTab(item.key)}
                >
                  <View style={[styles.gpIconBox, { backgroundColor: colors.surface }]}>
                    <Ionicons name={item.icon} size={18} color={colors.text} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.gpRowTitle, { color: colors.text }]}>{item.label}</Text>
                    <Text style={[styles.gpRowSub, { color: colors.textMuted }]}>{item.sub}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                </TouchableOpacity>
              </View>
            ))}
          </View>

          <Text style={styles.gpSectionLabel}>DESTEK VE KURUMSAL</Text>
          <View style={styles.gpGroupCard}>
            <TouchableOpacity
              style={styles.gpRow}
              activeOpacity={0.7}
              onPress={() => setSupportModal({ open: true, mode: 'support' })}
            >
              <View style={styles.gpIconBox}>
                <Ionicons name="headset-outline" size={18} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpRowTitle}>Destek & İletişim</Text>
                <Text style={styles.gpRowSub}>Bize ulaşın, WhatsApp veya talep formu</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
            </TouchableOpacity>
            <View style={styles.gpDivider} />
            <TouchableOpacity
              style={styles.gpRow}
              activeOpacity={0.7}
              onPress={() => setSupportModal({ open: true, mode: 'about' })}
            >
              <View style={styles.gpIconBox}>
                <Ionicons name="document-text-outline" size={18} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpRowTitle}>Hakkımızda & Sözleşmeler</Text>
                <Text style={styles.gpRowSub}>Kurumsal bilgiler ve yasal metinler</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          {renderPushPrefsCard(false)}

          <Text style={styles.gpSectionLabel}>UYGULAMA VE OTURUM</Text>
          <View style={styles.gpGroupCard}>
            <View style={styles.gpRow}>
              <View style={styles.gpIconBox}>
                <Ionicons name="information-circle-outline" size={18} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpRowTitle}>Uygulama Sürümü</Text>
                <Text style={styles.gpRowSub}>Düş Patikası</Text>
              </View>
              <Text style={styles.gpRightCount}>
                v{Constants?.expoConfig?.version || Constants?.manifest?.version || '1.0.0'}
              </Text>
            </View>
          </View>

          <TouchableOpacity style={styles.gpLogoutBtn} activeOpacity={0.85} onPress={onLogout}>
            <Ionicons name="log-out-outline" size={18} color={COLORS.primary} />
            <Text style={styles.gpLogoutText}>Oturumu Kapat</Text>
          </TouchableOpacity>
        </ScrollView>
        <SupportInfoModal
          visible={supportModal.open}
          initialMode={supportModal.mode}
          user={user}
          onClose={() => setSupportModal({ open: false, mode: 'support' })}
        />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <TouchableOpacity
        style={styles.backBtn}
        onPress={() => {
          if (mode !== 'login') {
            setMode('login');
          } else if (onBack) {
            onBack();
          }
        }}
      >
        <Ionicons name="arrow-back" size={24} color={colors.text} />
      </TouchableOpacity>
      <Image source={{ uri: LOGO_URL }} style={styles.logo} />

      <Text style={styles.title}>
        {mode === 'login'
          ? 'Tekrar Hoş Geldiniz'
          : mode === 'register'
          ? 'Hesap Oluştur'
          : mode === 'sms'
          ? 'SMS Doğrulama'
          : mode === 'forgot'
          ? 'Şifremi Unuttum'
          : mode === 'forgot_sent'
          ? ''
          : 'Rezervasyon Sorgula'}
      </Text>

      {mode === 'login' && (
        <View style={styles.formWrap}>
          <View style={styles.pillInputWrap}>
            <Ionicons name="mail-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={styles.pillInput}
              value={email}
              onChangeText={setEmail}
              placeholder="E-Posta Adresi"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
            />
          </View>

          <View style={styles.pillInputWrap}>
            <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={styles.pillInput}
              value={password}
              onChangeText={setPassword}
              placeholder="Şifre"
              placeholderTextColor={colors.textMuted}
              secureTextEntry={!showPass}
            />
            <TouchableOpacity onPress={() => setShowPass(!showPass)} style={{ padding: 4 }}>
              <Ionicons name={showPass ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.forgotWrap} onPress={() => setMode('forgot')}>
            <Text style={styles.forgotText}>Şifremi Unuttum?</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.pillBtn} onPress={handleLogin} activeOpacity={0.85}>
            <Text style={styles.pillBtnText}>Giriş Yap</Text>
          </TouchableOpacity>

          {(socialCfg?.google?.enabled || socialCfg?.facebook?.enabled) && (
            <View style={styles.socialLoginWrap}>
              <View style={styles.socialOrRow}>
                <View style={styles.socialOrLine} />
                <Text style={styles.socialOrText}>veya</Text>
                <View style={styles.socialOrLine} />
              </View>
              <View style={styles.socialBtnRow}>
                {socialCfg?.google?.enabled && (
                  <TouchableOpacity
                    style={[styles.socialFlatBtn, socialLoading === 'google' && { opacity: 0.7 }]}
                    activeOpacity={0.82}
                    disabled={!!socialLoading}
                    onPress={startGoogle}
                  >
                    {socialLoading === 'google' ? (
                      <ActivityIndicator size="small" color="#DB4437" />
                    ) : (
                      <Ionicons name="logo-google" size={17} color="#DB4437" />
                    )}
                    <Text style={styles.socialFlatBtnText}>Google</Text>
                  </TouchableOpacity>
                )}
                {socialCfg?.facebook?.enabled && (
                  <TouchableOpacity
                    style={[styles.socialFlatBtn, socialLoading === 'facebook' && { opacity: 0.7 }]}
                    activeOpacity={0.82}
                    disabled={!!socialLoading}
                    onPress={startFacebook}
                  >
                    {socialLoading === 'facebook' ? (
                      <ActivityIndicator size="small" color="#1877F2" />
                    ) : (
                      <Ionicons name="logo-facebook" size={17} color="#1877F2" />
                    )}
                    <Text style={styles.socialFlatBtnText}>Facebook</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}

          <TouchableOpacity style={styles.switchWrap} onPress={() => setMode('register')}>
            <Text style={styles.switchMuted}>
              Yeni üye misiniz? <Text style={styles.switchLink}>Hemen kayıt olun</Text>
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.guideLink} onPress={onGuideLogin}>
            <Ionicons name="mic-outline" size={15} color={colors.textMuted} />
            <Text style={styles.switchMuted}>
              Tur rehberi misiniz? <Text style={{ color: colors.text, fontWeight: '700' }}>Giriş yapın</Text>
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {mode === 'register' && (
        <View style={styles.formWrap}>
          <View style={styles.pillInputWrap}>
            <Ionicons name="person-outline" size={18} color={colors.textMuted} />
            <TextInput style={styles.pillInput} value={ad} onChangeText={setAd} placeholder="Adınız *" placeholderTextColor={colors.textMuted} />
          </View>
          <View style={styles.pillInputWrap}>
            <Ionicons name="person-outline" size={18} color={colors.textMuted} />
            <TextInput style={styles.pillInput} value={soyad} onChangeText={setSoyad} placeholder="Soyadınız *" placeholderTextColor={colors.textMuted} />
          </View>
          <View style={styles.pillInputWrap}>
            <Ionicons name="mail-outline" size={18} color={colors.textMuted} />
            <TextInput style={styles.pillInput} value={email} onChangeText={setEmail} placeholder="E-Posta Adresi *" placeholderTextColor={colors.textMuted} autoCapitalize="none" keyboardType="email-address" />
          </View>
          <View style={styles.pillInputWrap}>
            <Ionicons name="call-outline" size={18} color={colors.textMuted} />
            <TextInput style={styles.pillInput} value={telefon} onChangeText={formatPhone} placeholder="05XX XXX XX XX *" placeholderTextColor={colors.textMuted} keyboardType="phone-pad" maxLength={14} />
          </View>
          <View style={styles.pillInputWrap}>
            <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
            <TextInput style={styles.pillInput} value={password} onChangeText={setPassword} placeholder="Şifre (En az 6 karakter) *" placeholderTextColor={colors.textMuted} secureTextEntry={!showPass} />
            <TouchableOpacity onPress={() => setShowPass(!showPass)} style={{ padding: 4 }}>
              <Ionicons name={showPass ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
          <View style={styles.pillInputWrap}>
            <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
            <TextInput style={styles.pillInput} value={password2} onChangeText={setPassword2} placeholder="Şifre Tekrar *" placeholderTextColor={colors.textMuted} secureTextEntry={!showPass2} />
            <TouchableOpacity onPress={() => setShowPass2(!showPass2)} style={{ padding: 4 }}>
              <Ionicons name={showPass2 ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Checkboxes */}
          <TouchableOpacity style={styles.checkRow} onPress={() => setKampanyaOnay(!kampanyaOnay)}>
            <Ionicons name={kampanyaOnay ? 'checkbox' : 'square-outline'} size={20} color={kampanyaOnay ? COLORS.primary : COLORS.textMuted} />
            <Text style={styles.checkText}>Kampanya ve fırsatlardan haberdar olmak istiyorum.</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.checkRow} onPress={() => setKullanimOnay(!kullanimOnay)}>
            <Ionicons name={kullanimOnay ? 'checkbox' : 'square-outline'} size={20} color={kullanimOnay ? COLORS.primary : COLORS.textMuted} />
            <Text style={styles.checkText}>
              <Text style={styles.checkLink} onPress={() => { setContractScrolled(false); setContractModal('kullanim'); }}>Kullanım Koşulları</Text>'nı okudum, kabul ediyorum. *
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.checkRow} onPress={() => setKvkkOnay(!kvkkOnay)}>
            <Ionicons name={kvkkOnay ? 'checkbox' : 'square-outline'} size={20} color={kvkkOnay ? COLORS.primary : COLORS.textMuted} />
            <Text style={styles.checkText}>
              <Text style={styles.checkLink} onPress={() => { setContractScrolled(false); setContractModal('kvkk'); }}>KVKK Aydınlatma Metni</Text>'ni okudum, onaylıyorum. *
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.checkRow} onPress={() => setTicariOnay(!ticariOnay)}>
            <Ionicons name={ticariOnay ? 'checkbox' : 'square-outline'} size={20} color={ticariOnay ? COLORS.primary : COLORS.textMuted} />
            <Text style={styles.checkText}>
              {contracts.sirket_unvani || 'Düş Patikası Turizm'} tarafından kampanya ve bilgilendirme amaçlı{' '}
              <Text style={styles.checkLink} onPress={() => { setContractScrolled(false); setContractModal('ticari'); }}>Ticari Elektronik İleti</Text>{' '}
              gönderilmesini onaylıyorum. *
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.pillBtn, { marginTop: 10 }]} onPress={handleRegister} activeOpacity={0.85}>
            <Text style={styles.pillBtnText}>Üyeliği Tamamla</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.switchWrap} onPress={() => setMode('login')}>
            <Text style={styles.switchMuted}>
              Zaten üye misiniz? <Text style={styles.switchLink}>Giriş Yapın</Text>
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {mode === 'sms' && (
        <View style={styles.formWrap}>
          <Text style={styles.infoText}>
            {telefon || email} adresine gönderilen 5 haneli doğrulama kodunu giriniz.
          </Text>
          <View style={styles.pillInputWrap}>
            <Ionicons name="shield-checkmark-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={[styles.pillInput, { textAlign: 'center', letterSpacing: 6, fontWeight: '700', fontSize: 17 }]}
              value={smsCode}
              onChangeText={setSmsCode}
              placeholder="12345"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              maxLength={5}
            />
          </View>
          <TouchableOpacity style={styles.pillBtn} onPress={handleVerifySms} activeOpacity={0.85}>
            <Text style={styles.pillBtnText}>Doğrula ve Tamamla</Text>
          </TouchableOpacity>
        </View>
      )}

      {mode === 'forgot_sent' && (
        <View style={{ alignItems: 'center', paddingVertical: 32, paddingHorizontal: 12, gap: 16 }}>
          <Text style={{ fontFamily: 'PlusJakartaSans_700Bold', fontSize: 22, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
            E-Postanızı Kontrol Edin
          </Text>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', marginVertical: 6 }}>
            <Ionicons name="checkmark" size={38} color="#FFFFFF" />
          </View>
          <Text style={{ fontFamily: 'PlusJakartaSans_400Regular', fontSize: 14, color: colors.textMuted, textAlign: 'center', lineHeight: 21 }}>
            Şifre sıfırlama bağlantısı e-posta adresinize gönderildi. Bağlantı 10 dakika geçerlidir.
          </Text>
          <TouchableOpacity
            style={[styles.pillBtn, { width: '100%', marginTop: 18 }]}
            onPress={() => setMode('login')}
            activeOpacity={0.85}
          >
            <Text style={styles.pillBtnText}>Giriş Ekranına Dön</Text>
          </TouchableOpacity>
        </View>
      )}

      {mode === 'forgot' && (
        <View style={styles.formWrap}>
          <View style={styles.pillInputWrap}>
            <Ionicons name="mail-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={styles.pillInput}
              value={email}
              onChangeText={setEmail}
              placeholder="Kayıtlı E-Posta Adresiniz"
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
            onPress={handleForgot}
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
          <TouchableOpacity style={styles.switchWrap} onPress={() => setMode('login')}>
            <Text style={styles.switchLink}>← Giriş Ekranına Dön</Text>
          </TouchableOpacity>
        </View>
      )}

      {mode === 'query' && (
        <View style={styles.formWrap}>
          <View style={styles.pillInputWrap}>
            <Ionicons name="ticket-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={styles.pillInput}
              value={rezCode}
              onChangeText={setRezCode}
              placeholder="Rezervasyon Kodu (Örn: DP-...)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
            />
          </View>
          <TouchableOpacity style={styles.pillBtn} onPress={handleQuery} activeOpacity={0.85}>
            <Text style={styles.pillBtnText}>Sorgula</Text>
          </TouchableOpacity>
          {rezResult && (
            <View style={[styles.rezBox, SHADOWS.card]}>
              <Text style={styles.rezCode}>{rezResult.reservation_code}</Text>
              <Text style={styles.rezMeta}>Ad Soyad: {rezResult.adsoyad}</Text>
              <Text style={styles.rezMeta}>Tur Tarihi: {rezResult.tur_tarihi || '-'}</Text>
              <Text style={styles.rezMeta}>Tutar: {rezResult.toplamtutar} {rezResult.para_amblem}</Text>
            </View>
          )}
          <TouchableOpacity style={styles.switchWrap} onPress={() => setMode('login')}>
            <Text style={styles.switchLink}>← Giriş Ekranına Dön</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Sözleşme Modal */}
      <Modal visible={!!contractModal} transparent animationType="slide" onRequestClose={() => setContractModal(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {contractModal === 'kvkk'
                ? 'KVKK Aydınlatma Metni'
                : contractModal === 'ticari'
                ? 'Ticari Elektronik İleti Onayı'
                : 'Kullanım Koşulları'}
            </Text>
            <ScrollView
              style={{ height: 300, marginVertical: 12 }}
              scrollEventThrottle={16}
              onContentSizeChange={(w, h) => {
                if (h <= 300) setContractScrolled(true);
              }}
              onScroll={(e) => {
                const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
                if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 60) {
                  setContractScrolled(true);
                }
              }}
            >
              <Text style={styles.modalBody}>
                {contractModal === 'kvkk'
                  ? (contracts.kvkk || 'KVKK metni yükleniyor...')
                  : contractModal === 'ticari'
                  ? (contracts.ticari_ileti || `${contracts.sirket_unvani || 'Düş Patikası Turizm'} tarafından tarafınıza bilgilendirme amaçlı ticari elektronik ileti gönderilmesine onay vermektesiniz.`)
                  : (contracts.kullanim || 'Kullanım koşulları yükleniyor...')}
              </Text>
            </ScrollView>
            <TouchableOpacity
              style={[styles.pillBtn, !contractScrolled && { opacity: 0.45 }]}
              disabled={!contractScrolled}
              onPress={() => {
                if (contractModal === 'kvkk') setKvkkOnay(true);
                if (contractModal === 'kullanim') setKullanimOnay(true);
                if (contractModal === 'ticari') setTicariOnay(true);
                setContractModal(null);
              }}
            >
              <Text style={styles.pillBtnText}>Okudum, Anlıyorum ve Kabul Ediyorum</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const createStyles = (colors, isDark) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.card },
  content: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 40, flexGrow: 1, justifyContent: 'center' },
  backBtn: {
    position: 'absolute',
    top: 20,
    left: 20,
    padding: 6,
    zIndex: 10,
  },
  logo: { width: 220, height: 60, resizeMode: 'contain', alignSelf: 'center', marginBottom: 20 },
  title: { fontSize: 22, fontWeight: '700', color: colors.text, textAlign: 'center', marginBottom: 20 },
  formWrap: { width: '100%' },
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
  pillInput: { flex: 1, height: 46, fontSize: 13.5, fontWeight: '600', color: colors.text, outlineStyle: 'none', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" },
  forgotWrap: { alignSelf: 'flex-end', marginBottom: 18, marginTop: -2 },
  forgotText: { fontSize: 12.5, fontWeight: '600', color: colors.textMuted },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10, paddingHorizontal: 4 },
  checkText: { flex: 1, fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  checkLink: { color: COLORS.primary, fontWeight: '700' },
  infoText: { fontSize: 13, color: colors.textMuted, textAlign: 'center', marginBottom: 16, lineHeight: 19 },
  pillBtn: {
    backgroundColor: COLORS.primary,
    height: 50,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
  pillBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  switchWrap: { marginTop: 20, alignItems: 'center' },
  guideLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 14 },
  switchMuted: { fontSize: 13, color: colors.textMuted },
  switchLink: { color: COLORS.primary, fontWeight: '700' },
  profileCard: { backgroundColor: colors.card, borderRadius: 18, padding: 22, borderWidth: 1, borderColor: colors.border },
  welcome: { fontSize: 13, color: colors.textMuted },
  name: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: 2 },
  email: { fontSize: 13.5, color: colors.textMuted, marginBottom: 16 },
  pointsBox: { backgroundColor: colors.primarySoft, padding: 14, borderRadius: 12, marginBottom: 16 },
  pointsLabel: { fontSize: 12, color: COLORS.primary, fontWeight: '600' },
  pointsVal: { fontSize: 22, fontWeight: '800', color: COLORS.primary, marginTop: 2 },
  logoutBtn: { borderWidth: 1, borderColor: colors.border, height: 46, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  logoutText: { color: colors.text, fontWeight: '700' },
  rezBox: { marginTop: 18, padding: 16, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  rezCode: { fontSize: 15, fontWeight: '800', color: COLORS.primary, marginBottom: 6 },
  rezMeta: { fontSize: 13, color: colors.text, marginBottom: 3 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: colors.card, borderRadius: 20, padding: 20 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  modalBody: { fontSize: 13, color: colors.textMuted, lineHeight: 20 },
  menuList: { width: '100%', marginTop: 14, gap: 6 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 10, borderRadius: 10 },
  menuRowActive: { backgroundColor: '#FFF1F2' },
  menuRowText: { flex: 1, fontSize: 13.5, fontWeight: '600', color: colors.text },
  subHeading: { fontSize: 15, fontWeight: '800', color: colors.text, marginBottom: 4 },
  emptyTxt: { fontSize: 13, color: colors.textMuted },
  listCard: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, backgroundColor: colors.surface, gap: 4 },
  listTitle: { fontSize: 13.5, fontWeight: '700', color: colors.text },
  listSub: { fontSize: 12.5, color: colors.textMuted },
  listPrice: { fontSize: 13.5, fontWeight: '800', color: COLORS.primary },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  subHeaderTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 16, fontWeight: '700', color: colors.text },
  profileHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFF1F2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { fontSize: 17, fontWeight: '800', color: COLORS.primary },
  pointsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF1F2',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  pointsBadgeText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  menuRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  menuIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FFF1F2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pageTitle: { fontSize: 24, fontWeight: '800', color: colors.text, marginBottom: 14 },
  profileRowTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  pointsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 14,
    padding: 14,
    marginBottom: 18,
  },
  pointsBannerSub: { fontSize: 11.5, fontWeight: '600', color: COLORS.primary },
  pointsBannerVal: { fontSize: 18, fontWeight: '800', color: COLORS.primary },
  pointsBannerLink: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  groupLabel: { fontSize: 11.5, fontWeight: '700', color: colors.textMuted, letterSpacing: 0.6, marginBottom: 8, marginTop: 4 },
  groupCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  heroDark: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 38,
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 18 },
  heroAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#1E293B',
    borderWidth: 1.5,
    borderColor: '#334155',
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroAvatarText: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  heroName: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  heroEmail: { fontSize: 12.5, color: '#94A3B8', marginTop: 2 },
  heroWallet: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  heroWalletIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroWalletLabel: { fontSize: 11.5, color: '#94A3B8' },
  heroWalletVal: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  heroSheet: {
    backgroundColor: colors.card,
    marginTop: -18,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    paddingTop: 22,
  },
  quickGrid: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  quickCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    gap: 8,
  },
  quickIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFF1F2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickLabel: { fontSize: 11.5, fontWeight: '700', color: colors.text, textAlign: 'center' },
  tbCard: { backgroundColor: colors.card, borderRadius: 16, padding: 16, marginBottom: 14 },
  tbAvatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#FFF1F2', justifyContent: 'center', alignItems: 'center' },
  tbAvatarText: { fontSize: 18, fontWeight: '800', color: COLORS.primary },
  tbWelcome: { fontSize: 17, fontWeight: '800', color: colors.text },
  tbStatsRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  tbStatItem: { flex: 1, alignItems: 'center' },
  tbStatVal: { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  tbStatLbl: { fontSize: 11.5, color: colors.textMuted, marginTop: 2 },
  tbStatDivider: { width: 1, height: 26, backgroundColor: '#E2E8F0' },
  tbClubTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  tbHistoryLink: { fontSize: 13, fontWeight: '700', color: '#1E3A8A', textDecorationLine: 'underline' },
  tbBlueCard: { backgroundColor: '#0F295C', borderRadius: 14, padding: 16 },
  tbBlueSub: { fontSize: 12, color: '#CBD5E1', marginBottom: 4 },
  tbBlueVal: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', marginBottom: 6 },
  tbBlueFoot: { fontSize: 11.5, color: '#94A3B8' },
  tbLogoutCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 },
  gpRoot: { flex: 1, backgroundColor: colors.card },
  gpTopBar: {
    height: 54,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  gpBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpHeaderTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  gpScroll: { padding: 16, paddingBottom: 32, gap: 10 },
  gpHeroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 14,
    marginBottom: 6,
  },
  gpAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FDECEF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpAvatarText: { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  gpName: { fontSize: 15.5, fontWeight: '800', color: colors.text },
  gpEmail: { fontSize: 12.5, color: colors.textMuted, marginTop: 2 },
  gpStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#E8F7EF',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  gpStatusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#15804E' },
  gpStatusText: { fontSize: 11.5, fontWeight: '700', color: '#15804E' },
  gpSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: colors.textMuted,
    marginTop: 6,
    marginLeft: 4,
  },
  gpGroupCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    overflow: 'hidden',
  },
  gpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  gpIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpRowTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  gpRowSub: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  gpRightCount: { fontSize: 13, fontWeight: '700', color: colors.textMuted, marginRight: 4 },
  gpRightBadge: { fontSize: 12.5, fontWeight: '800' },
  gpModePill: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  gpModePillText: { fontSize: 12, fontWeight: '700', color: colors.text },
  gpDivider: { height: 1, backgroundColor: colors.surface, marginLeft: 62 },
  gpInlineDetail: {
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  gpDetailLine: { fontSize: 12.5, color: colors.text, fontWeight: '600' },
  gpLogoutBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: '#FDECEF',
    borderWidth: 1,
    borderColor: '#FECDD3',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  gpLogoutText: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  socialLoginWrap: { marginTop: 14, gap: 10 },
  socialOrRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  socialOrLine: { flex: 1, height: 1, backgroundColor: '#E8ECF1' },
  socialOrText: { fontSize: 12, color: '#94A3B8', fontWeight: '600' },
  socialBtnRow: { flexDirection: 'row', gap: 10 },
  socialFlatBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  socialFlatBtnText: { fontSize: 13.5, fontWeight: '700', color: colors.text },
  gpFormCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
  },
  gpFieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    marginBottom: 6,
    marginTop: 10,
  },
  gpInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
  },
  gpInput: { flex: 1, fontSize: 14, color: colors.text },
  gpSaveBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  gpSaveBtnText: { fontSize: 14.5, fontWeight: '700', color: '#FFFFFF' },
  gpAlertErr: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FDECEF',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 12,
    padding: 11,
    marginBottom: 6,
  },
  gpAlertErrText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: COLORS.primary },
  gpAlertOk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E8F7EF',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    padding: 11,
    marginBottom: 6,
  },
  gpAlertOkText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: '#15804E' },
  gpFormScroll: { padding: 18, paddingBottom: 34 },
  gpPillInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
  },
  gpPillInput: {
    flex: 1,
    height: '100%',
    fontSize: 13.5,
    fontWeight: '500',
    color: colors.text,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none', outlineWidth: 0 } : {}),
  },
  gpPillSaveBtn: {
    height: 48,
    borderRadius: 999,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  gpDeviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  gpDevBadge: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  gpDevBadgeOk: { backgroundColor: '#E8F7EF' },
  gpDevBadgeWait: { backgroundColor: '#FEF3C7' },
  gpDevBadgeErr: { backgroundColor: '#FDECEF' },
  gpDevBadgeText: { fontSize: 11.5, fontWeight: '700' },
  gpEmptyDevices: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  memberStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  memberStatVal: { fontSize: 17, fontWeight: '800', color: colors.text },
  memberPointsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 16,
    padding: 16,
  },
  memberPointsLabel: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  memberPointsVal: { fontSize: 20, fontWeight: '800', color: COLORS.primary, marginTop: 2 },
});
