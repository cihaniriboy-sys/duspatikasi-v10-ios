import React, { useState, useEffect, useCallback, useRef , useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Pressable,
  ScrollView,
  FlatList,
  Image,
  StyleSheet,
  RefreshControl,
  Modal,
  ActivityIndicator,
  Platform,
  Animated,
  PanResponder,
  Easing,
  BackHandler,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, useTheme } from '../theme';
import { api, DEFAULT_TOUR_IMAGE } from '../api';
import { getStoredItem, setStoredItem } from '../storage';
import { flushPendingEndTours } from '../utils/pendingEndTours';

export default function GuideHomeScreen({
  user,
  onBack,
  onOpenTourDetail,
  onStartBroadcast,
  onResumeBroadcast,
  onOpenLiveGuide,
  onOpenTours,
  onOpenParticipants,
  onOpenSessions,
  onOpenProfile,
}) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [isOnline, setIsOnline] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dashLoading, setDashLoading] = useState(true);
  const [dashboard, setDashboard] = useState(null);
  const [infoModal, setInfoModal] = useState(null); // { title, items, emptyText }
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifList, setNotifList] = useState([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [unreadNotif, setUnreadNotif] = useState(0);
  const notifDragY = useRef(new Animated.Value(600)).current;
  const notifBackdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!notifOpen) return;
    const id = requestAnimationFrame(() => {
      Animated.parallel([
        Animated.timing(notifBackdropOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(notifDragY, {
          toValue: 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    });
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeNotifSheet();
      return true;
    });
    return () => {
      cancelAnimationFrame(id);
      sub.remove();
    };
  }, [notifOpen, notifDragY, notifBackdropOpacity]);

  const closeNotifSheet = () => {
    Animated.parallel([
      Animated.timing(notifBackdropOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(notifDragY, {
        toValue: 800,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setNotifOpen(false);
    });
  };

  const notifPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gs) => gs.dy > 4 && Math.abs(gs.dy) > Math.abs(gs.dx),
      onPanResponderMove: (_, gs) => {
        if (gs.dy > 0) notifDragY.setValue(gs.dy);
      },
      onPanResponderRelease: (_, gs) => {
        if (gs.dy > 80 || gs.vy > 0.55) {
          closeNotifSheet();
        } else {
          Animated.spring(notifDragY, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(notifDragY, { toValue: 0, useNativeDriver: true }).start();
      },
    })
  ).current;

  const notifSheetPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gs) => gs.dy > 12 && Math.abs(gs.dy) > Math.abs(gs.dx) * 1.2,
      onPanResponderMove: (_, gs) => {
        if (gs.dy > 0) notifDragY.setValue(gs.dy);
      },
      onPanResponderRelease: (_, gs) => {
        if (gs.dy > 90 || gs.vy > 0.6) {
          closeNotifSheet();
        } else {
          Animated.spring(notifDragY, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(notifDragY, { toValue: 0, useNativeDriver: true }).start();
      },
    })
  ).current;

  const loadDashboard = useCallback(async () => {
    const pendingIds = await flushPendingEndTours(user?.token || '');
    const filterTours = (arr) =>
      Array.isArray(arr)
        ? arr.filter((t) => !pendingIds.includes(Number(t.atama_id)))
        : [];
    const cached = await getStoredItem('dp_guide_dashboard');
    try {
      const res = await api.guideDashboard(user?.token || '', user?.email || '');
      if (res?.ok) {
        const cleaned = {
          ...res,
          assigned_tours: filterTours(res.assigned_tours),
        };
        setDashboard(cleaned);
        setUnreadNotif(Number(res?.guide?.unread_notifications || 0));
        setStoredItem('dp_guide_dashboard', cleaned);
        setStoredItem('dp_guide_tours', cleaned.assigned_tours);
        // Rehberin atanan turlarının detay/program bilgisini çevrimdışı için arka planda önbelleğe al
        (cleaned.assigned_tours || []).forEach((t) => {
          if (t?.tur_id) {
            api.tourDetail(t.tur_id).then((dRes) => {
              if (dRes?.ok && dRes.tour) {
                setStoredItem(`dp_tour_detail_${t.tur_id}`, dRes.tour);
              }
            }).catch(() => {});
          }
        });
        return;
      }
    } catch {} finally {
      setDashLoading(false);
    }
    if (cached) {
      setDashboard({
        ...cached,
        assigned_tours: filterTours(cached.assigned_tours),
      });
    }
  }, [user?.token, user?.email]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadDashboard();
    setRefreshing(false);
  };

  const isGuideActive = dashboard?.guide ? Number(dashboard.guide.durum) === 1 : true;
  const effectiveOnline = isGuideActive && isOnline;

  const fullName =
    (dashboard?.guide?.ad_soyad && dashboard.guide.ad_soyad !== 'Rehber'
      ? dashboard.guide.ad_soyad
      : `${user?.ad || ''} ${user?.soyad || ''}`.trim()) ||
    'Rehber';

  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || 'DP';

  const assignedTours = dashboard?.assigned_tours || [];
  const tourList = assignedTours.filter((t) => t.durum !== 'tamamlandi' && (!t.is_past || t.durum === 'aktif'));

  const handleOpenTour = (tourItem) => {
    if (!tourItem) return;
    if (tourItem?.tur_id && onOpenTourDetail) {
      onOpenTourDetail({ id: tourItem.tur_id, title: tourItem.baslik });
    } else {
      setInfoModal({
        title: tourItem.baslik,
        subtitle: `${tourItem.tarih} · Saat ${tourItem.saat} · ${tourItem.katilimci} katılımcı`,
        items: [
          { label: 'Durum', value: 'Planlı Tur' },
          { label: 'Bölge', value: tourItem.sehir || 'Türkiye' },
          { label: 'Grup', value: tourItem.grup_adi || '1. Grup' },
        ],
      });
    }
  };

  const activeSession = dashboard?.active_session || null;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      {/* Üst Alan: Rehber Paneli ve Bildirim */}
      <View style={[styles.topBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        {onBack ? (
          <TouchableOpacity
            style={[styles.headerActionBtn, { backgroundColor: colors.surface }]}
            activeOpacity={0.7}
            onPress={onBack}
          >
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </TouchableOpacity>
        ) : (
          <View style={styles.headerActionBtn} />
        )}

        <Text style={[styles.headerTitle, { color: colors.text }]}>Rehber Paneli</Text>

        <TouchableOpacity
          style={styles.headerActionBtn}
          activeOpacity={0.7}
          onPress={async () => {
            notifDragY.setValue(600);
            notifBackdropOpacity.setValue(0);
            setNotifOpen(true);
            setNotifLoading(true);
            try {
              const [res] = await Promise.all([
                api.guideNotifications(user?.token || ''),
                new Promise((resolve) => setTimeout(resolve, 260)),
              ]);
              if (res?.ok) {
                setNotifList(Array.isArray(res.notifications) ? res.notifications : []);
                if ((res.unread || 0) > 0) {
                  setUnreadNotif(0);
                  api.guideNotificationsRead(user?.token || '').catch(() => {});
                }
              }
            } catch {}
            setNotifLoading(false);
          }}
        >
          <Ionicons name="notifications-outline" size={21} color={colors.text} />
          {unreadNotif > 0 && <View style={styles.notifDot} />}
        </TouchableOpacity>
      </View>

      {dashLoading && !refreshing ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        {/* Karşılama Alanı */}
        <View style={styles.greetingBlock}>
          <Text style={styles.greetingTitle}>Merhaba, {fullName}</Text>
          <Text style={styles.greetingSub}>
            Bugünkü turlarınızı ve rehberlik işlemlerinizi buradan yönetebilirsiniz.
          </Text>
        </View>

        {/* Rehberlik Durumu */}
        <View style={styles.statusStrip}>
          <View style={styles.statusCopy}>
            <Text style={styles.statusLabel}>Rehberlik Durumunuz</Text>
            <Text style={styles.statusNote}>
              {!isGuideActive
                ? 'Hesabınız yönetici tarafından pasif duruma alınmıştır.'
                : effectiveOnline
                ? 'Yeni bir tur oturumu başlatmaya hazırsınız.'
                : 'Rehberlik durumunuz geçici olarak duraklatıldı.'}
            </Text>
          </View>
          <TouchableOpacity
            style={[
              styles.statusPill,
              !isGuideActive ? styles.statusPillPassive : !effectiveOnline && styles.statusPillAway,
            ]}
            activeOpacity={isGuideActive ? 0.8 : 1}
            onPress={() => {
              if (!isGuideActive) {
                setInfoModal({
                  title: 'Hesap Pasif',
                  subtitle: 'Rehberlik yetkiniz şu anda kapalıdır.',
                  items: [
                    { label: 'Durum', value: 'Pasif (Admin tarafından kapatıldı)' },
                    { label: 'İşlem', value: 'Yönetici onayı aktif edildiğinde yayın başlatabilirsiniz.' },
                  ],
                });
                return;
              }
              setIsOnline((prev) => !prev);
            }}
          >
            <View
              style={[
                styles.statusDot,
                !isGuideActive ? styles.statusDotPassive : !effectiveOnline && styles.statusDotAway,
              ]}
            />
            <Text
              style={[
                styles.statusPillText,
                !isGuideActive ? styles.statusPillTextPassive : !effectiveOnline && styles.statusPillTextAway,
              ]}
            >
              {!isGuideActive ? 'Pasif' : effectiveOnline ? 'Çevrimiçi' : 'Müsait Değil'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Aktif Yayın Varsa Devam Et Şeridi */}
        {dashboard?.active_session ? (
          <TouchableOpacity
            style={styles.activeResumeCard}
            activeOpacity={0.86}
            onPress={() => onResumeBroadcast && onResumeBroadcast(dashboard.active_session)}
          >
            <View style={{ flex: 1, gap: 3 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={styles.activePulseDot} />
                <Text style={styles.activeResumeEyebrow}>
                  CANLI YAYIN DEVAM EDİYOR · {dashboard.active_session.oda_kodu}
                </Text>
              </View>
              <Text style={styles.activeResumeTitle} numberOfLines={1}>
                {dashboard.active_session.baslik}
              </Text>
            </View>
            <View style={styles.activeResumeBtn}>
              <Text style={styles.activeResumeBtnText}>Yayına Dön →</Text>
            </View>
          </TouchableOpacity>
        ) : null}

        {/* Atanan Turlar / Programım */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Atanan Turlarım</Text>
            <Text style={styles.sectionDateHint}>{tourList.length} Tur</Text>
          </View>

          <View style={styles.tourList}>
            {tourList.length === 0 ? (
              <View style={[styles.tourRowCard, { alignItems: 'center', paddingVertical: 24, paddingHorizontal: 16, gap: 8 }]}>
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="compass-outline" size={22} color={colors.textMuted} />
                </View>
                <Text style={{ fontSize: 14.5, fontWeight: '700', color: colors.text, textAlign: 'center' }}>
                  Henüz Atanmış Turunuz Yok
                </Text>
                <Text style={{ fontSize: 12.5, color: colors.textMuted, textAlign: 'center', lineHeight: 18 }}>
                  Yönetici tarafından size bir tur atandığında burada görünecektir.
                </Text>
              </View>
            ) : tourList.map((tour, idx) => (
              <View
                key={tour.atama_id || tour.tur_id || idx}
                style={styles.tourRowCard}
              >
                {/* Üst Durum & Oda Kodu Şeridi */}
                <View style={styles.cardHeaderStrip}>
                  <View style={styles.cardHeaderLeft}>
                    <View
                      style={[
                        styles.upcomingDot,
                        tour.durum === 'aktif' && { backgroundColor: '#15804E' },
                      ]}
                    />
                    <Text
                      style={[
                        styles.upcomingTextInline,
                        tour.durum === 'aktif' && { color: '#15804E' },
                      ]}
                    >
                      {tour.durum === 'aktif' ? 'Aktif Tur' : tour.is_today ? 'Bugünkü Tur' : 'Yaklaşan Tur'}
                    </Text>
                    {tour.grup_adi ? (
                      <Text style={styles.groupMutedText}>· {tour.grup_adi}</Text>
                    ) : null}
                  </View>

                  {tour.oda_kodu ? (
                    <View style={styles.codeBadge}>
                      <Text style={styles.codeBadgeText}>{tour.oda_kodu}</Text>
                      <Ionicons name="copy-outline" size={12} color={colors.textMuted} />
                    </View>
                  ) : null}
                </View>

                {/* Orta Tur Bilgisi */}
                <TouchableOpacity
                  style={styles.tourCardTop}
                  activeOpacity={0.82}
                  onPress={() => handleOpenTour(tour)}
                >
                  <Image
                    source={{ uri: tour.resim || DEFAULT_TOUR_IMAGE }}
                    style={styles.tourRowImg}
                    resizeMode="cover"
                  />

                  <View style={styles.tourRowBody}>
                    <Text style={styles.tourRowTitle} numberOfLines={2}>
                      {tour.baslik}
                    </Text>

                    <View style={styles.tourRowMeta}>
                      <Ionicons name="calendar-outline" size={13} color={colors.textMuted} />
                      <Text style={styles.tourRowMetaText} numberOfLines={1}>
                        {tour.tarih} · {tour.saat}
                      </Text>
                    </View>

                    <View style={styles.tourRowMeta}>
                      <Ionicons name="people-outline" size={13} color={colors.textMuted} />
                      <Text style={styles.tourRowMetaText}>
                        {Number(tour.canli_dinleyici || 0) > 0
                          ? `${tour.canli_dinleyici} Dinleyici Bağlı${tour.katilimci > 0 ? ` · ${tour.katilimci} Kayıtlı` : ''}`
                          : tour.katilimci > 0
                          ? `${tour.katilimci} Kişi`
                          : '0 Kişi · Katılımcı bekleniyor'}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>

                {/* Alt Aksiyon Şeridi */}
                <View style={styles.tourCardFooter}>
                  <TouchableOpacity
                    style={styles.detailFlatBtn}
                    activeOpacity={0.82}
                    onPress={() => handleOpenTour(tour)}
                  >
                    <Ionicons name="information-circle-outline" size={15} color={colors.text} />
                    <Text style={styles.detailFlatBtnText}>Tur Detayı</Text>
                  </TouchableOpacity>

                  {activeSession &&
                  (activeSession.atama_id === tour.atama_id ||
                    (activeSession.oda_kodu && activeSession.oda_kodu === tour.oda_kodu)) ? (
                    <TouchableOpacity
                      style={[styles.broadcastCtaBtn, { backgroundColor: '#15804E' }]}
                      activeOpacity={0.85}
                      onPress={() =>
                        onResumeBroadcast
                          ? onResumeBroadcast(activeSession)
                          : onOpenLiveGuide && onOpenLiveGuide()
                      }
                    >
                      <Ionicons name="radio" size={15} color="#FFFFFF" />
                      <Text style={styles.broadcastCtaText}>Yayında · Dön →</Text>
                    </TouchableOpacity>
                  ) : tour.is_past || tour.durum === 'tamamlandi' ? (
                    <View
                      style={[
                        styles.broadcastCtaBtn,
                        { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
                      ]}
                    >
                      <Ionicons name="checkmark-circle-outline" size={15} color={colors.textMuted} />
                      <Text style={[styles.broadcastCtaText, { color: colors.textMuted }]}>
                        {tour.durum === 'tamamlandi' ? 'Tamamlandı' : 'Tarihi Geçti'}
                      </Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.broadcastCtaBtn}
                      activeOpacity={0.85}
                      onPress={() => {
                        if (activeSession) {
                          setInfoModal({
                            title: 'Aktif Yayınınız Sürüyor',
                            message: 'Şu anda başka bir odada canlı yayınınız açık. Yeni bir yayın başlatmadan önce mevcut yayını duraklatın veya tamamlayın.',
                          });
                          return;
                        }
                        if (onStartBroadcast) onStartBroadcast(tour);
                        else if (onOpenLiveGuide) onOpenLiveGuide();
                      }}
                    >
                      <Ionicons name="radio-outline" size={15} color="#FFFFFF" />
                      <Text style={styles.broadcastCtaText}>Yayın Aç →</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Hızlı İşlemler — Saf Flat Butonlar */}
        <View style={styles.sectionBlock}>
          <Text style={[styles.sectionTitle, { marginBottom: 12 }]}>Hızlı İşlemler</Text>

          <View style={styles.quickRow}>
            <TouchableOpacity
              style={styles.flatBtn}
              activeOpacity={0.82}
              onPress={() => onOpenTours && onOpenTours()}
            >
              <Ionicons name="map-outline" size={18} color={colors.text} />
              <Text style={styles.flatBtnText} numberOfLines={1}>
                Atandığım Turlar
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.flatBtn}
              activeOpacity={0.82}
              onPress={() => onOpenParticipants && onOpenParticipants()}
            >
              <Ionicons name="people-outline" size={18} color={colors.text} />
              <Text style={styles.flatBtnText} numberOfLines={1}>
                Tur Katılımcıları
              </Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.quickRow, { marginTop: 10 }]}>
            <TouchableOpacity
              style={[styles.flatBtn, styles.flatBtnBrand]}
              activeOpacity={0.82}
              onPress={() => {
                if (!isGuideActive) {
                  setInfoModal({
                    title: 'Canlı Rehberlik Kapalı',
                    subtitle: 'Hesabınız yönetici tarafından pasif durumdadır.',
                    items: [
                      { label: 'Durum', value: 'Pasif' },
                      { label: 'Bilgi', value: 'Canlı yayın başlatabilmek için rehber hesabınızın aktif olması gerekir.' },
                    ],
                  });
                  return;
                }
                onOpenLiveGuide && onOpenLiveGuide();
              }}
            >
              <Ionicons name="radio-outline" size={18} color={COLORS.primary} />
              <Text style={[styles.flatBtnText, styles.flatBtnBrandText]} numberOfLines={1}>
                Canlı Rehberlik
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.flatBtn}
              activeOpacity={0.82}
              onPress={() => onOpenSessions && onOpenSessions()}
            >
              <Ionicons name="time-outline" size={18} color={colors.text} />
              <Text style={styles.flatBtnText} numberOfLines={1}>
                Oturumlarım
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
      )}

      {/* Gerçek Bildirimler Alt Penceresi (In-app overlay — Dialog flash yok) */}
      {notifOpen && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 999, justifyContent: 'flex-end' }]} pointerEvents="box-none">
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: 'rgba(15, 23, 42, 0.36)', opacity: notifBackdropOpacity },
            ]}
          >
            <Pressable style={StyleSheet.absoluteFill} onPress={closeNotifSheet} />
          </Animated.View>
          <Animated.View
            style={[styles.notifSheetCard, { transform: [{ translateY: notifDragY }] }]}
            {...notifSheetPan.panHandlers}
          >
            <View {...notifPan.panHandlers} style={{ paddingTop: 4 }}>
              <View style={styles.notifHandle} />
              <View style={styles.notifHeader}>
                <Text style={styles.notifTitle}>Bildirimler</Text>
                <TouchableOpacity style={styles.notifCloseBtn} onPress={closeNotifSheet}>
                  <Ionicons name="close" size={18} color={colors.text} />
                </TouchableOpacity>
              </View>
            </View>

            {notifLoading ? (
              <View style={{ paddingVertical: 36, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={COLORS.primary} />
              </View>
            ) : notifList.length === 0 ? (
              <View style={{ paddingVertical: 36, alignItems: 'center', gap: 6 }}>
                <Ionicons name="notifications-off-outline" size={28} color="#94A3B8" />
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text }}>
                  Henüz bildiriminiz yok
                </Text>
                <Text style={{ fontSize: 12, color: colors.textMuted, textAlign: 'center' }}>
                  Yeni tur atamaları ve yönetici duyuruları burada görünür.
                </Text>
              </View>
            ) : (
              <FlatList
                data={notifList}
                keyExtractor={(item, idx) => String(item.id || idx)}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 12 }}
                renderItem={({ item }) => {
                  const iconName =
                    item.tip === 'tur'
                      ? 'map-outline'
                      : item.tip === 'cihaz'
                      ? 'phone-portrait-outline'
                      : item.tip === 'yayin'
                      ? 'radio-outline'
                      : 'megaphone-outline';

  return (
                    <View style={styles.notifItemRow}>
                      <View style={styles.notifItemIcon}>
                        <Ionicons name={iconName} size={17} color={colors.text} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.notifItemTitle}>{item.baslik}</Text>
                        {item.mesaj ? (
                          <Text style={styles.notifItemMsg}>{item.mesaj}</Text>
                        ) : null}
                        {item.tarih ? (
                          <Text style={styles.notifItemDate}>{item.tarih}</Text>
                        ) : null}
                      </View>
                      {!item.okundu && <View style={styles.notifUnreadDot} />}
                    </View>
                  );
                }}
              />
            )}
          </Animated.View>
        </View>
      )}

      {/* Sade Bilgi Modalı */}
      <Modal
        visible={!!infoModal}
        transparent
        animationType="fade"
        onRequestClose={() => setInfoModal(null)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setInfoModal(null)}
        >
          <View style={styles.modalSheet} onStartShouldSetResponder={() => true}>
            <Text style={styles.modalTitle}>{infoModal?.title}</Text>
            {infoModal?.subtitle ? (
              <Text style={styles.modalSub}>{infoModal.subtitle}</Text>
            ) : null}

            <View style={styles.modalList}>
              {(infoModal?.items || []).map((row, idx) => (
                <View key={idx} style={styles.modalRow}>
                  <Text style={styles.modalRowLabel}>{row.label}</Text>
                  <Text style={styles.modalRowVal}>{row.value}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={styles.modalCloseBtn}
              activeOpacity={0.85}
              onPress={() => setInfoModal(null)}
            >
              <Text style={styles.modalCloseText}>Kapat</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const createStyles = (colors, isDark) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.card,
  },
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
  headerActionBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.2,
  },
  notifDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 24,
  },
  greetingBlock: {
    marginBottom: 14,
  },
  greetingTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  greetingSub: {
    fontSize: 13,
    lineHeight: 19,
    color: '#5B6270',
  },
  statusStrip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  statusCopy: {
    flex: 1,
  },
  statusLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 2,
  },
  statusNote: {
    fontSize: 11.5,
    color: '#5B6270',
    lineHeight: 16,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 999,
    backgroundColor: '#E8F7EF',
  },
  statusPillAway: {
    backgroundColor: '#ECEFF3',
  },
  statusPillPassive: {
    backgroundColor: '#FEE2E2',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#15804E',
  },
  statusDotAway: {
    backgroundColor: '#6E737D',
  },
  statusDotPassive: {
    backgroundColor: '#DC2626',
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15804E',
  },
  statusPillTextAway: {
    color: '#6E737D',
  },
  statusPillTextPassive: {
    color: '#DC2626',
  },
  activeResumeCard: {
    backgroundColor: '#E8F7EF',
    borderWidth: 1,
    borderColor: '#BBEAD1',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  activePulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#15804E',
  },
  activeResumeEyebrow: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#15804E',
    letterSpacing: 0.3,
  },
  activeResumeTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.text,
  },
  activeResumeBtn: {
    backgroundColor: '#15804E',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  activeResumeBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  sectionBlock: {
    marginBottom: 18,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.text,
  },
  sectionDateHint: {
    fontSize: 12.5,
    fontWeight: '500',
    color: colors.textMuted,
  },
  tourList: {
    gap: 12,
  },
  tourRowCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  cardHeaderStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  upcomingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.primary,
  },
  upcomingTextInline: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  groupMutedText: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textMuted,
  },
  codeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 7,
  },
  codeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text,
  },
  tourCardTop: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tourRowImg: {
    width: 64,
    height: 64,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  tourRowBody: {
    flex: 1,
    gap: 4,
  },
  tourRowTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: colors.text,
    lineHeight: 19,
  },
  tourRowMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  tourRowMetaText: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textMuted,
  },
  tourCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FAFBFC',
  },
  detailFlatBtn: {
    flex: 0.9,
    height: 36,
    borderRadius: 9,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  detailFlatBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.text,
  },
  broadcastCtaBtn: {
    flex: 1.2,
    height: 36,
    borderRadius: 9,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  broadcastCtaText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  primaryCta: {
    height: 50,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryCtaText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
  quickRow: {
    flexDirection: 'row',
    gap: 10,
  },
  flatBtn: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 10,
  },
  flatBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  flatBtnBrand: {
    backgroundColor: '#FDECEF',
  },
  flatBtnBrandText: {
    color: COLORS.primary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    paddingBottom: 28,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 4,
  },
  modalSub: {
    fontSize: 13,
    color: '#5B6270',
    marginBottom: 14,
  },
  modalList: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  modalRow: {
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalRowLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 2,
  },
  modalRowVal: {
    fontSize: 12.5,
    color: '#5B6270',
  },
  modalCloseBtn: {
    height: 46,
    borderRadius: 13,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  notifSheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.36)',
    justifyContent: 'flex-end',
  },
  notifSheetCard: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 22,
    minHeight: '58%',
    maxHeight: '78%',
  },
  notifHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 12,
  },
  notifHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  notifTitle: { fontSize: 16.5, fontWeight: '800', color: colors.text },
  notifCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  notifItemIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  notifItemTitle: { fontSize: 13.5, fontWeight: '700', color: colors.text },
  notifItemMsg: { fontSize: 12.5, color: colors.textMuted, lineHeight: 18, marginTop: 2 },
  notifItemDate: { fontSize: 11, color: '#94A3B8', marginTop: 4 },
  notifUnreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
    marginTop: 6,
  },
});
