import React, { useCallback, useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  AppState,
  StyleSheet,
  Dimensions,
  Share,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SHADOWS, useTheme } from '../theme';
import { api, BASE_URL } from '../api';
import { getStoredItem, setStoredItem } from '../storage';
import TourReviewsSection from '../components/TourReviewsSection';
import ImageGalleryModal from '../components/ImageGalleryModal';

const { width } = Dimensions.get('window');

function stripHtml(html) {
  return String(html || '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/\*?\]:pointer-events-auto[^>]*>/gi, '')
    .replace(/[^<\n]*data-turn-id=[^>]*>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]*>?/gm, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\r\n|\r/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function renderFormattedText(raw, limit = 0, textColor = COLORS.text) {
  const clean = stripHtml(raw);
  if (!clean) return null;
  const text = limit > 0 && clean.length > limit ? `${clean.slice(0, limit)}...` : clean;
  return text.split('\n').filter(Boolean).map((line, idx) => {
    const isHeading =
      line.length <= 55 &&
      (!line.endsWith('.') || line.endsWith('...') || /^\d+\.\s*G[üu]n/i.test(line) || line === line.toUpperCase());
    return (
      <Text
        key={idx}
        style={
          isHeading
            ? { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 13.5, fontWeight: '700', color: textColor, marginTop: idx === 0 ? 0 : 10, marginBottom: 2 }
            : { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13.5, color: textColor, lineHeight: 20, marginBottom: 4 }
        }
      >
        {line}
      </Text>
    );
  });
}

export default function TourDetailScreen({ tourId, user, onRequireAuth, onBack, onBook }) {
  const isGuideView = Boolean(user?.isGuide);
  const [loading, setLoading] = useState(true);
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [tour, setTour] = useState(null);
  const [isOfflineCache, setIsOfflineCache] = useState(false);
  const [activeTab, setActiveTab] = useState('fiyatlar');
  const [openAcc, setOpenAcc] = useState('dahil');
  const [showFullProgram, setShowFullProgram] = useState(false);
  const [isFav, setIsFav] = useState(false);
  const [favNotice, setFavNotice] = useState('');
  const [selectedDateIdx, setSelectedDateIdx] = useState(0);
  const [selectedHotelIdx, setSelectedHotelIdx] = useState(0);
  const [roomList, setRoomList] = useState([{ adults: 2, child06: 0, child712: 0 }]);
  const [refreshing, setRefreshing] = useState(false);

  const fetchTourDetail = useCallback((isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    api
      .tourDetail(tourId)
      .then((res) => {
        if (res?.ok && res.tour) {
          setTour(res.tour);
          setIsOfflineCache(false);
          setStoredItem(`dp_tour_detail_${tourId}`, res.tour);
          if (!isRefresh) {
            setSelectedDateIdx(0);
            setSelectedHotelIdx(0);
          }
        }
      })
      .catch(async () => {
        if (!isRefresh && user?.isGuide) {
          const cached = await getStoredItem(`dp_tour_detail_${tourId}`);
          if (cached) {
            setTour(cached);
            setIsOfflineCache(true);
            setSelectedDateIdx(0);
            setSelectedHotelIdx(0);
          }
        }
      })
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  }, [tourId, user?.isGuide]);

  useEffect(() => {
    fetchTourDetail(false);

    if (user?.token && !user?.isGuide) {
      api.memberFavorites(user.token).then((res) => {
        if (res?.ok && Array.isArray(res.favorites)) {
          setIsFav(res.favorites.some((f) => Number(f.id) === Number(tourId)));
        }
      }).catch(() => {});
    } else {
      setIsFav(false);
    }
  }, [tourId, user?.token, user?.isGuide, fetchTourDetail]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        fetchTourDetail(true);
      }
    });
    return () => sub.remove();
  }, [fetchTourDetail]);

  const showFavBanner = (msg) => {
    setFavNotice(msg);
    setTimeout(() => setFavNotice(''), 2600);
  };

  const handleToggleFav = async () => {
    if (!user?.token) {
      showFavBanner('Favorilere eklemek için üye girişi yapmanız gerekmektedir.');
      Alert.alert(
        'Üye Girişi Gerekli',
        'Favorilere eklemek için lütfen üye girişi yapınız.',
        [
          { text: 'Vazgeç', style: 'cancel' },
          { text: 'Giriş Yap', onPress: () => onRequireAuth && onRequireAuth() },
        ]
      );
      return;
    }
    if (user?.isGuide) {
      showFavBanner('Rehber hesabıyla değil, normal üye hesabıyla favoriye ekleyebilirsiniz.');
      Alert.alert('Bilgi', 'Favorilere eklemek için normal üye hesabıyla giriş yapınız.');
      return;
    }
    try {
      const res = await api.toggleFavorite(user.token, tourId);
      if (res?.ok) {
        setIsFav(Boolean(res.favorited));
        showFavBanner(res.message || (res.favorited ? 'Tur favorilerinize eklendi.' : 'Tur favorilerden çıkarıldı.'));
      } else {
        showFavBanner(res?.error || 'Favori işlemi tamamlanamadı.');
      }
    } catch {
      showFavBanner('Sunucuya bağlanılamadı.');
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!tour) {
    return (
      <View style={styles.center}>
        <Ionicons name="cloud-offline-outline" size={32} color="#94A3B8" style={{ marginBottom: 8 }} />
        <Text style={{ color: colors.textMuted, marginBottom: 12, textAlign: 'center', paddingHorizontal: 24 }}>
          Tur detayı yüklenemedi. İnternet bağlantınızı kontrol edin.
        </Text>
        <TouchableOpacity style={styles.backBtnInline} onPress={onBack}>
          <Text style={{ color: '#FFF', fontWeight: '700' }}>← Geri Dön</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const dates = tour.dates || [];
  const activeDate = dates[selectedDateIdx] || null;
  const hotels = activeDate?.oteller || [];
  const activeHotel = hotels[selectedHotelIdx] || null;

  const unitPrice =
    (activeHotel?.kisi_basi > 0 ? Number(activeHotel.kisi_basi) : 0) ||
    (Number(activeDate?.yetiskin_fiyat || activeDate?.fiyat || 0) > 0
      ? Number(activeDate.yetiskin_fiyat || activeDate.fiyat)
      : Number(tour.fiyat || 0));

  const singlePrice = Number(activeHotel?.tek_kisi || activeHotel?.single || activeDate?.tek_kisi || activeDate?.single || unitPrice);
  const triplePrice = Number(activeHotel?.uc_kisi || activeDate?.uc_kisi || unitPrice * 3);
  const childPrice = Number(activeHotel?.cocuk || activeDate?.cocuk || 0);

  const totalAdults = roomList.reduce((sum, r) => sum + r.adults, 0);
  const totalChildren = roomList.reduce((sum, r) => sum + r.child06 + r.child712, 0);
  const totalPrice = roomList.reduce((sum, r) => {
    let rPrice = 0;
    if (r.adults === 1) rPrice = singlePrice;
    else if (r.adults === 2) rPrice = unitPrice * 2;
    else if (r.adults === 3) rPrice = triplePrice;
    else rPrice = unitPrice * r.adults;
    if (childPrice > 0) {
      rPrice += childPrice * (r.child06 + r.child712);
    }
    return sum + rPrice;
  }, 0);

  const updateRoom = (idx, field, delta, minVal = 0, maxVal = 6) => {
    setRoomList((prev) =>
      prev.map((r, i) =>
        i === idx ? { ...r, [field]: Math.max(minVal, Math.min(maxVal, r[field] + delta)) } : r
      )
    );
  };

  const tabs = [
    { key: 'fiyatlar', label: 'Tarihler ve Fiyatlar' },
    { key: 'program', label: 'Tur Programı' },
    { key: 'ulasim', label: 'Ulaşım Bilgisi' },
    { key: 'notlar', label: 'Önemli Notlar' },
  ];

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchTourDetail(true)}
            colors={[COLORS.primary]}
            tintColor={COLORS.primary}
          />
        }
      >
        {/* Gallery */}
        <View style={styles.galleryWrap}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.x / width);
              if (idx >= 0) setActiveSlideIdx(idx);
            }}
          >
            {(tour.images?.length ? tour.images : ['']).map((img, idx) =>
              img ? (
                <TouchableOpacity
                  key={idx}
                  activeOpacity={0.95}
                  onPress={() => {
                    setActiveSlideIdx(idx);
                    setGalleryOpen(true);
                  }}
                >
                  <Image source={{ uri: img }} style={styles.heroImg} />
                </TouchableOpacity>
              ) : (
                <View key={idx} style={[styles.heroImg, { backgroundColor: COLORS.navy }]} />
              )
            )}
          </ScrollView>
          <TouchableOpacity style={styles.floatingBack} onPress={onBack}>
            <Ionicons name="arrow-back" size={20} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.topRightActions}>
            <TouchableOpacity
              style={styles.floatingIconBtn}
              onPress={handleToggleFav}
            >
              <Ionicons name={isFav ? 'heart' : 'heart-outline'} size={20} color={isFav ? COLORS.primary : COLORS.text} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.floatingIconBtn}
              onPress={() => {
                const shareUrl = tour.share_url || (tour.sef ? `${BASE_URL}/${String(tour.sef).replace(/^\/+/, '')}` : BASE_URL);
                Share.share({
                  title: tour.baslik,
                  message: `${tour.baslik}\n${shareUrl}`,
                  url: shareUrl,
                }).catch(() => {});
              }}
            >
              <Ionicons name="share-outline" size={20} color={colors.text} />
            </TouchableOpacity>
          </View>
          {tour.images?.length > 0 && (
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.photoCount}
              onPress={() => setGalleryOpen(true)}
            >
              <Ionicons name="images-outline" size={12} color="#FFF" />
              <Text style={styles.photoCountText}>
                {tour.images.length > 1
                  ? `${Math.min(activeSlideIdx + 1, tour.images.length)} / ${tour.images.length} Fotoğraf`
                  : 'Tam Ekran'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Title & Meta */}
        <View style={[styles.infoCard, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <Text style={[styles.title, { color: colors.text }]}>{tour.baslik}</Text>
          <View style={styles.metaPills}>
            {tour.gunkonaklama ? (
              <View style={styles.metaPill}>
                <Ionicons name="moon-outline" size={13} color={COLORS.primary} />
                <Text style={styles.metaPillText}>{tour.gunkonaklama}</Text>
              </View>
            ) : null}
            {tour.cikislar ? (
              <View style={styles.metaPill}>
                <Ionicons name="location-outline" size={13} color={COLORS.primary} />
                <Text style={styles.metaPillText}>{tour.cikislar}</Text>
              </View>
            ) : null}
            {tour.ulasim ? (
              <View style={styles.metaPill}>
                <Ionicons name="airplane-outline" size={13} color={COLORS.primary} />
                <Text style={styles.metaPillText}>{tour.ulasim}</Text>
              </View>
            ) : null}
          </View>
          {!isGuideView && (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={async () => {
                let phone = '902129750875';
                try {
                  const p = await api.pages();
                  const raw = String(p?.contact?.whatsapp || p?.contact?.telefon || '').replace(/\D/g, '');
                  if (raw.length >= 10) phone = raw.startsWith('90') ? raw : (raw.startsWith('0') ? '9' + raw : '90' + raw);
                } catch {}
                const dateNote = activeDate?.baslangic_tarihi ? ` (${activeDate.baslangic_tarihi})` : '';
                const msg = encodeURIComponent(`Merhaba, "${tour.baslik}"${dateNote} turu hakkında bilgi almak istiyorum.`);
                Linking.openURL(`https://wa.me/${phone}?text=${msg}`).catch(() => {});
              }}
              style={{
                marginTop: 10,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 7,
                paddingVertical: 9,
                paddingHorizontal: 14,
                borderRadius: 10,
                backgroundColor: isDark ? 'rgba(22,163,74,0.16)' : '#ECFDF5',
                borderWidth: 1,
                borderColor: isDark ? 'rgba(34,197,94,0.35)' : '#A7F3D0',
              }}
            >
              <Ionicons name="logo-whatsapp" size={16} color="#16A34A" />
              <Text style={{ fontSize: 13, fontWeight: '700', color: isDark ? '#4ADE80' : '#15803D' }}>
                Bu Tur Hakkında WhatsApp'tan Sor
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Web-style Underline Tab Bar */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabBarScroll}
          contentContainerStyle={styles.tabBarContent}
        >
          {tabs.map((t) => {
            const isActive = activeTab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                style={[styles.tabBarItem, isActive && styles.tabBarItemActive]}
                onPress={() => setActiveTab(t.key)}
                activeOpacity={0.8}
              >
                <Text style={[styles.tabBarText, isActive && styles.tabBarTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {activeTab === 'fiyatlar' && (
          <>
            {/* Tur Tarihleri & Konaklama / Günübirlik / Özel Grup Talebi */}
        {Number(tour.grup_talebi) === 1 || (tour.tur_tipi === 'gunubirlik' && dates.length === 0) ? (
          <View style={styles.sectionWrap}>
            <View style={{ backgroundColor: isDark ? 'rgba(225,29,72,0.14)' : '#FFF1F2', borderColor: '#FECDD3', borderWidth: 1, borderRadius: 12, padding: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Ionicons name="people" size={18} color={COLORS.primary} />
                <Text style={{ fontSize: 15, fontWeight: '700', color: '#881337' }}>Özel Grup Talebi</Text>
              </View>
              <Text style={{ fontSize: 13, color: '#881337', lineHeight: 19, marginBottom: 10 }}>
                Özel grup talepleriniz için bizimle iletişime geçebilirsiniz. Kişi sayınız ve tercih ettiğiniz tarih için 0 212 975 08 75 numarasından bize ulaşabilirsiniz.
              </Text>
              <TouchableOpacity
                style={[styles.bookBtn, { alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 14 }]}
                onPress={() => Linking.openURL('tel:02129750875')}
              >
                <Text style={styles.bookBtnText}>0 212 975 08 75 • Ara</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : dates.length > 0 && (
          <View style={styles.sectionWrap}>
            <Text style={styles.sectionHeading}>
              {tour.tur_tipi === 'gunubirlik' ? 'Günübirlik Tur Tarihleri' : 'Tur Tarihleri & Konaklama'}
            </Text>
            <View style={{ gap: 10 }}>
              {dates.map((d, idx) => {
                const expanded = idx === selectedDateIdx;
                const dHotels = d.oteller || [];
                const dHotel = expanded ? (dHotels[selectedHotelIdx] || dHotels[0] || null) : (dHotels[0] || null);
                const baseP =
                  (dHotel?.kisi_basi > 0 ? Number(dHotel.kisi_basi) : 0) ||
                  (Number(d.yetiskin_fiyat || d.fiyat || 0) > 0
                    ? Number(d.yetiskin_fiyat || d.fiyat)
                    : Number(tour.fiyat || 0));
                const singleP = Number(dHotel?.tek_kisi || dHotel?.single || d.tek_kisi || d.single || baseP);
                const tripleP = Number(dHotel?.uc_kisi || d.uc_kisi || baseP * 3);
                const childP = Number(dHotel?.cocuk || d.cocuk || 0);

                return (
                  <View key={d.id || idx} style={[styles.dateAccCard, expanded && SHADOWS.card]}>
                    <TouchableOpacity
                      style={styles.dateAccHeader}
                      onPress={() => {
                        setSelectedDateIdx(expanded ? -1 : idx);
                        setSelectedHotelIdx(0);
                      }}
                      activeOpacity={0.8}
                    >
                      <View style={styles.dateHeaderTopRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                          <Ionicons name="calendar-outline" size={16} color={COLORS.primary} />
                          <Text style={styles.dateAccTitle}>{d.baslangic_tarihi}</Text>
                        </View>
                        <Ionicons
                          name={expanded ? 'chevron-up' : 'chevron-down'}
                          size={18}
                          color={colors.textMuted}
                        />
                      </View>

                      <View style={styles.hotelTagPill}>
                        <Ionicons name="business-outline" size={13} color={COLORS.primary} />
                        <Text style={styles.hotelTagText} numberOfLines={1}>
                          {dHotel?.otel_adi || 'Standart Konaklama'}
                        </Text>
                      </View>

                      {(() => {
                        const isClosed = d?.doluluk !== undefined && d?.doluluk !== null && Number(d.doluluk) === 0;
                        return (
                          <>
                            <View style={styles.dateHeaderMidRow}>
                              <View
                                style={[
                                  styles.availBadge,
                                  isClosed && { backgroundColor: isDark ? 'rgba(220,38,38,0.18)' : '#FEF2F2' },
                                ]}
                              >
                                <Ionicons
                                  name={isClosed ? 'close-circle-outline' : 'checkmark'}
                                  size={12}
                                  color={isClosed ? '#DC2626' : '#059669'}
                                />
                                <Text style={[styles.availText, isClosed && { color: '#DC2626' }]}>
                                  {isClosed ? 'Tükendi / Kapalı' : 'Müsait'}
                                </Text>
                              </View>
                              <View style={{ alignItems: 'flex-end' }}>
                                <Text style={styles.kisiBasiLabel}>Kişi Başı</Text>
                                <Text style={styles.dateAccPrice}>
                                  {baseP.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {tour.parabirim}
                                </Text>
                              </View>
                            </View>

                            {!isGuideView && (
                              <TouchableOpacity
                                style={[styles.rezMiniBtn, isClosed && { backgroundColor: '#94A3B8' }]}
                                disabled={isClosed}
                                onPress={() => {
                                  if (isOfflineCache) {
                                    Alert.alert('İnternet Bağlantısı Gerekli', 'Rezervasyon işlemi için internet bağlantısı gereklidir.');
                                    return;
                                  }
                                  setSelectedDateIdx(idx);
                                  setSelectedHotelIdx(0);
                                  onBook?.({
                                    ...tour,
                                    fiyat: baseP || unitPrice,
                                    selectedDate: d?.baslangic_tarihi || '',
                                    selectedHotel: dHotel?.otel_adi || '',
                                    selectedHotelId: dHotel?.id || 0,
                                    adults: totalAdults,
                                    rooms: roomList.length,
                                    totalPrice: totalAdults === 1 ? singleP : baseP * totalAdults,
                                  });
                                }}
                              >
                                <Text style={styles.rezMiniBtnText}>
                                  {isClosed ? 'Tükendi / Kapalı' : 'Rezervasyon →'}
                                </Text>
                              </TouchableOpacity>
                            )}
                          </>
                        );
                      })()}
                    </TouchableOpacity>

                    {expanded && (
                      <View style={styles.dateAccBody}>
                        {tour.tur_tipi === 'gunubirlik' ? (
                          <View style={styles.roomPriceGrid}>
                            <View style={styles.roomPriceBox}>
                              <Ionicons name="person" size={18} color={COLORS.primary} style={{ marginBottom: 4 }} />
                              <Text style={styles.roomPriceLabel}>Yetişkin Fiyatı</Text>
                              <Text style={styles.roomPriceVal}>
                                {baseP.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {tour.parabirim}
                              </Text>
                            </View>
                            <View style={styles.roomPriceBox}>
                              <Ionicons name="body" size={18} color={COLORS.primary} style={{ marginBottom: 4 }} />
                              <Text style={styles.roomPriceLabel}>Çocuk Fiyatı</Text>
                              {Array.isArray(d.cocuk_fiyatlari) && d.cocuk_fiyatlari.length > 0 ? (
                                d.cocuk_fiyatlari.map((cf, cIdx) => (
                                  <Text key={cIdx} style={[styles.roomPriceVal, { fontSize: 12 }]}>
                                    {cf.yas_min}-{cf.yas_max} Yaş: {Number(cf.fiyat).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {tour.parabirim}
                                  </Text>
                                ))
                              ) : (
                                <Text style={styles.roomPriceVal}>Sorunuz</Text>
                              )}
                            </View>
                            <View style={styles.roomPriceBox}>
                              <Ionicons name="people" size={18} color={COLORS.primary} style={{ marginBottom: 4 }} />
                              <Text style={styles.roomPriceLabel}>Kontenjan</Text>
                              <Text style={styles.roomPriceVal}>
                                {d.kontenjan && Number(d.kontenjan) > 0 ? `${d.kontenjan} Kişi` : 'Müsait'}
                              </Text>
                            </View>
                          </View>
                        ) : (
                          <>
                            <View style={styles.konaklamaInfoBar}>
                              <Ionicons name="business-outline" size={14} color={COLORS.primary} />
                              <Text style={styles.konaklamaInfoText} numberOfLines={1}>
                                Konaklama Detayı:{' '}
                                <Text style={{ fontWeight: '700', color: colors.text }}>
                                  {dHotel?.otel_adi || 'Standart Konaklama'}
                                </Text>
                              </Text>
                            </View>

                            {dHotels.length > 1 && (
                              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                                <View style={{ flexDirection: 'row', gap: 8 }}>
                                  {dHotels.map((h, hIdx) => {
                                    const hActive = hIdx === selectedHotelIdx;
                                    return (
                                      <TouchableOpacity
                                        key={h.id || hIdx}
                                        style={[styles.hotelPill, hActive && styles.hotelPillActive]}
                                        onPress={() => setSelectedHotelIdx(hIdx)}
                                      >
                                        <Text style={[styles.hotelPillText, hActive && { color: COLORS.primary }]}>
                                          {h.otel_adi}
                                        </Text>
                                      </TouchableOpacity>
                                    );
                                  })}
                                </View>
                              </ScrollView>
                            )}

                            <View style={styles.roomPriceGrid}>
                              <View style={[styles.roomPriceBox, styles.roomPriceBoxFeatured]}>
                                <Ionicons name="people" size={18} color={COLORS.primary} style={{ marginBottom: 4 }} />
                                <Text style={styles.roomPriceLabel}>İki Kişilik Odada Kişi Başı</Text>
                                <Text style={styles.roomPriceVal}>
                                  {baseP.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {tour.parabirim}
                                </Text>
                                <View style={styles.popularBadge}>
                                  <Text style={styles.popularBadgeText}>En Çok Tercih Edilen</Text>
                                </View>
                              </View>

                              <View style={styles.roomPriceBox}>
                                <Ionicons name="person" size={18} color={COLORS.primary} style={{ marginBottom: 4 }} />
                                <Text style={styles.roomPriceLabel}>Tek Kişilik Oda Fiyatı</Text>
                                <Text style={styles.roomPriceVal}>
                                  {singleP.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {tour.parabirim}
                                </Text>
                              </View>

                              <View style={styles.roomPriceBox}>
                                <Ionicons name="people" size={18} color={COLORS.primary} style={{ marginBottom: 4 }} />
                                <Text style={styles.roomPriceLabel}>Üç Kişi</Text>
                                <Text style={styles.roomPriceVal}>
                                  {tripleP.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {tour.parabirim}
                                </Text>
                              </View>

                              <View style={styles.roomPriceBox}>
                                <Ionicons name="body" size={18} color={COLORS.primary} style={{ marginBottom: 4 }} />
                                <Text style={styles.roomPriceLabel}>Çocuk</Text>
                                <Text style={styles.roomPriceVal}>
                                  {childP > 0
                                    ? `${childP.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${tour.parabirim}`
                                    : 'Sorunuz'}
                                </Text>
                              </View>
                            </View>
                          </>
                        )}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Kişi & Oda Seçimi bir sonraki rezervasyon adımına taşındı */}
        {false && (
        <View style={[styles.bookingCard, SHADOWS.card]}>
          <Text style={styles.secLabel}>Kişi & Oda Seçimi</Text>

          {activeDate && (
            <View style={styles.selectedDateBanner}>
              <Ionicons name="calendar-outline" size={15} color={COLORS.primary} />
              <Text style={styles.selectedDateText} numberOfLines={1}>
                {activeDate.baslangic_tarihi}
              </Text>
            </View>
          )}

          <View style={{ gap: 12 }}>
            {roomList.map((rm, rIdx) => (
              <View key={rIdx} style={styles.guestRowsWrap}>
                <View style={styles.roomHeaderRow}>
                  <Text style={styles.roomHeaderTitle}>{rIdx + 1}. Oda</Text>
                  {roomList.length > 1 && (
                    <TouchableOpacity
                      onPress={() => setRoomList((prev) => prev.filter((_, i) => i !== rIdx))}
                    >
                      <Text style={styles.removeRoomText}>Kaldır</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={styles.guestRow}>
                  <Text style={styles.guestLabel}>Yetişkin</Text>
                  <View style={styles.counterBtns}>
                    <TouchableOpacity style={styles.cBtn} onPress={() => updateRoom(rIdx, 'adults', -1, 1, 6)}>
                      <Text style={styles.cBtnText}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.cVal}>{rm.adults}</Text>
                    <TouchableOpacity style={styles.cBtn} onPress={() => updateRoom(rIdx, 'adults', 1, 1, 6)}>
                      <Text style={styles.cBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.guestRow}>
                  <View>
                    <Text style={styles.guestLabel}>Çocuk</Text>
                    <Text style={styles.guestSub}>0 - 6 Yaş</Text>
                  </View>
                  <View style={styles.counterBtns}>
                    <TouchableOpacity style={styles.cBtn} onPress={() => updateRoom(rIdx, 'child06', -1, 0, 4)}>
                      <Text style={styles.cBtnText}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.cVal}>{rm.child06}</Text>
                    <TouchableOpacity style={styles.cBtn} onPress={() => updateRoom(rIdx, 'child06', 1, 0, 4)}>
                      <Text style={styles.cBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={[styles.guestRow, { borderBottomWidth: 0 }]}>
                  <View>
                    <Text style={styles.guestLabel}>Çocuk</Text>
                    <Text style={styles.guestSub}>7 - 12 Yaş</Text>
                  </View>
                  <View style={styles.counterBtns}>
                    <TouchableOpacity style={styles.cBtn} onPress={() => updateRoom(rIdx, 'child712', -1, 0, 4)}>
                      <Text style={styles.cBtnText}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.cVal}>{rm.child712}</Text>
                    <TouchableOpacity style={styles.cBtn} onPress={() => updateRoom(rIdx, 'child712', 1, 0, 4)}>
                      <Text style={styles.cBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))}
          </View>

          {roomList.length < 5 && (
            <TouchableOpacity
              style={styles.addRoomBtnSolid}
              onPress={() => setRoomList((prev) => [...prev, { adults: 1, child06: 0, child712: 0 }])}
              activeOpacity={0.85}
            >
              <Text style={styles.addRoomBtnSolidText}>+ Oda Ekle ↗</Text>
            </TouchableOpacity>
          )}
        </View>

        )}
        {/* Fiyata Dahil / Hariç / Biniş Yerleri Akordeonları */}
        <View style={styles.accordionWrap}>
          {[
            { key: 'dahil', title: 'Fiyata Dahil Olan Hizmetler', icon: 'checkmark-circle-outline', color: '#16A34A', body: stripHtml(tour.dahil) || '-' },
            { key: 'haric', title: 'Fiyata Dahil Olmayan Hizmetler', icon: 'close-circle-outline', color: '#DC2626', body: stripHtml(tour.haric) || '-' },
            { key: 'binis', title: 'Biniş Yerleri & Hareket Saatleri', icon: 'location-outline', color: COLORS.primary, body: stripHtml(tour.binis_yerleri) || stripHtml(tour.cikislar) || 'Biniş yerleri tur öncesinde bildirilecektir.' },
          ].map((sec) => {
            const open = openAcc === sec.key;
            return (
              <View key={sec.key} style={styles.accCard}>
                <TouchableOpacity
                  style={styles.accHeader}
                  onPress={() => setOpenAcc(open ? '' : sec.key)}
                  activeOpacity={0.8}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                    <Ionicons name={sec.icon} size={18} color={sec.color} />
                    <Text style={styles.accTitle}>{sec.title}</Text>
                  </View>
                  <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
                </TouchableOpacity>
                {open && (
                  <View style={styles.accBody}>
                    <View style={{ gap: 6 }}>
                      {sec.body
                        .split(/\n+|•/)
                        .map((line) => line.replace(/^[•\-*\s]+/, '').trim())
                        .filter(Boolean)
                        .map((line, i) => (
                          <Text key={i} style={styles.bodyText} numberOfLines={1}>
                            {line}
                          </Text>
                        ))}
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </View>
          </>
        )}

        {activeTab === 'program' && (
          <View style={styles.tabPanelCard}>
            {(() => {
              const prog = stripHtml(tour.program) || 'Tur programı bilgisi yakında eklenecektir.';
              return (
                <>
                  {renderFormattedText(tour.program, showFullProgram ? 0 : 420, colors.text) || (
                    <Text style={styles.bodyText}>Tur programı bilgisi yakında eklenecektir.</Text>
                  )}
                  {prog.length > 420 && (
                    <TouchableOpacity
                      style={styles.readMoreBtn}
                      onPress={() => setShowFullProgram(!showFullProgram)}
                    >
                      <Text style={styles.readMoreText}>
                        {showFullProgram ? 'Daha Az Göster ↑' : 'Daha Fazla Oku ↓'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </>
              );
            })()}
          </View>
        )}

        {activeTab === 'ulasim' && (
          <View style={styles.tabPanelCard}>
            {stripHtml(tour.ulasim_bilgisi) ? (
              renderFormattedText(tour.ulasim_bilgisi, 0, colors.text)
            ) : (
              <View style={{ gap: 10 }}>
                <Text style={styles.bodyText}>Ulaşım Tipi: {tour.ulasim || 'Uçaklı'}</Text>
                <Text style={styles.bodyText}>Çıkış Noktası: {tour.cikislar || 'İstanbul'}</Text>
                <Text style={styles.bodyText}>Tur Süresi: {tour.gunkonaklama || '-'}</Text>
              </View>
            )}
          </View>
        )}

        {activeTab === 'notlar' && (
          <View style={styles.tabPanelCard}>
            {renderFormattedText(tour.notlar, 0, colors.text) || (
              <Text style={styles.bodyText}>Özel not bulunmamaktadır.</Text>
            )}
          </View>
        )}

        <TourReviewsSection
          tourId={tour.id}
          reviews={tour.yorumlar || []}
          user={user}
        />
      </ScrollView>

      {/* Bottom Sticky Bar (Rehber modunda gizlenir) */}
      {!isGuideView && (
        <View style={styles.bottomBar}>
          {Number(tour.grup_talebi) === 1 || (tour.tur_tipi === 'gunubirlik' && dates.length === 0) ? (
            <>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.priceLabel}>Özel Grup Talebi</Text>
                <Text style={[styles.priceVal, { fontSize: 13 }]} numberOfLines={2}>
                  Özel grup talepleriniz için bizimle iletişime geçebilirsiniz.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.bookBtn}
                onPress={() => Linking.openURL('tel:02129750875')}
              >
                <Text style={styles.bookBtnText}>Bize Ulaşın →</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <View>
                <Text style={styles.priceLabel}>
                  {tour.tur_tipi === 'gunubirlik'
                    ? `${totalAdults} Yetişkin${totalChildren > 0 ? ` • ${totalChildren} Çocuk` : ''}`
                    : `${totalAdults} Yetişkin${totalChildren > 0 ? ` • ${totalChildren} Çocuk` : ''} • ${roomList.length} Oda Toplam`}
                </Text>
                <Text style={styles.priceVal}>
                  {totalPrice > 0
                    ? `${Number(totalPrice).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${tour.parabirim}`
                    : 'Fiyat Alınız'}
                </Text>
              </View>
              {(() => {
                const isClosedActive = activeDate?.doluluk !== undefined && activeDate?.doluluk !== null && Number(activeDate.doluluk) === 0;
                return (
                  <TouchableOpacity
                    style={[styles.bookBtn, isClosedActive && { backgroundColor: '#94A3B8' }]}
                    disabled={isClosedActive}
                    onPress={() => {
                      if (isOfflineCache) {
                        Alert.alert('İnternet Bağlantısı Gerekli', 'Rezervasyon işlemi için internet bağlantısı gereklidir.');
                        return;
                      }
                      onBook &&
                      onBook({
                        ...tour,
                        fiyat: unitPrice,
                        selectedDate: activeDate?.baslangic_tarihi || '',
                        selectedHotel: activeHotel?.otel_adi || '',
                        selectedHotelId: activeHotel?.id || 0,
                        adults: totalAdults,
                        rooms: roomList.length,
                        totalPrice,
                      });
                    }}
                  >
                    <Text style={styles.bookBtnText}>
                      {isClosedActive ? 'Tükendi / Kapalı' : 'Rezervasyon Yap →'}
                    </Text>
                  </TouchableOpacity>
                );
              })()}
            </>
          )}
        </View>
      )}

      {favNotice ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: 84,
            left: 16,
            maxWidth: '80%',
            zIndex: 99,
            backgroundColor: 'rgba(20, 21, 24, 0.92)',
            borderRadius: 12,
            paddingHorizontal: 14,
            paddingVertical: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Ionicons name="heart" size={16} color={COLORS.primary} />
          <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '600' }}>{favNotice}</Text>
        </View>
      ) : null}
      {galleryOpen && tour.images?.length > 0 ? (
        <ImageGalleryModal
          images={tour.images}
          initialIndex={activeSlideIdx}
          title={tour.baslik}
          onClose={() => setGalleryOpen(false)}
        />
      ) : null}
    </View>
  );
}

const createStyles = (colors, isDark) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.card },
  scroll: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.card },
  backBtnInline: { backgroundColor: COLORS.primary, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  galleryWrap: { position: 'relative', height: 245 },
  heroImg: { width, height: 245, resizeMode: 'cover' },
  floatingBack: {
    position: 'absolute',
    top: 16,
    left: 16,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.card,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 3,
  },
  topRightActions: {
    position: 'absolute',
    top: 16,
    right: 16,
    flexDirection: 'row',
    gap: 8,
  },
  floatingIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.card,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 3,
  },
  photoCount: {
    position: 'absolute',
    bottom: 30,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  photoCountText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  infoCard: {
    backgroundColor: colors.card,
    marginTop: -20,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    paddingTop: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 10, lineHeight: 26 },
  metaPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  metaPillText: { fontSize: 12, fontWeight: '600', color: colors.text },
  bookingCard: {
    backgroundColor: colors.card,
    margin: 16,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secLabel: { fontSize: 13, fontWeight: '700', color: colors.text, marginBottom: 8 },
  dateChip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
  },
  dateChipActive: { borderColor: COLORS.primary, backgroundColor: colors.primarySoft },
  dateChipText: { fontSize: 12.5, fontWeight: '700', color: colors.text },
  dateChipTextActive: { color: COLORS.primary },
  quotaSub: { fontSize: 10.5, color: colors.textMuted, marginTop: 2 },
  hotelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  hotelRowActive: { borderColor: COLORS.primary, backgroundColor: colors.primarySoft },
  hotelName: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.text, marginRight: 8 },
  hotelPrice: { fontSize: 13.5, fontWeight: '800', color: '#059669' },
  counterGrid: { flexDirection: 'row', gap: 10 },
  counterBox: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  counterLabel: { fontSize: 11.5, fontWeight: '600', color: colors.textMuted, marginBottom: 6 },
  counterBtns: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cBtnText: { fontSize: 16, fontWeight: '700', color: colors.text },
  cVal: { fontSize: 15, fontWeight: '800', color: colors.text },
  tabBarScroll: {
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginTop: 8,
  },
  tabBarContent: { paddingHorizontal: 16, gap: 22 },
  tabBarItem: {
    paddingVertical: 13,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBarItemActive: { borderBottomColor: COLORS.primary },
  tabBarText: { fontSize: 13.5, fontWeight: '600', color: colors.textMuted },
  tabBarTextActive: { color: COLORS.primary, fontWeight: '700' },
  tabPanelCard: {
    margin: 16,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  roomHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  roomHeaderTitle: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  removeRoomText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  selectedDateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  selectedDateText: { fontSize: 13, fontWeight: '700', color: colors.text, flex: 1 },
  guestRowsWrap: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: colors.card,
  },
  guestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  guestLabel: { fontSize: 13.5, fontWeight: '700', color: colors.text },
  guestSub: { fontSize: 11.5, color: colors.textMuted, marginTop: 2 },
  addRoomBtnSolid: {
    marginTop: 12,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addRoomBtnSolidText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },
  addRoomBtn: {
    marginTop: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: isDark ? 'rgba(225,29,72,0.14)' : '#FFF5F6',
  },
  addRoomBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  accordionWrap: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  accCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  accHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  accTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  accBody: { paddingHorizontal: 14, paddingBottom: 14, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
  bodyText: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13.5, color: colors.text, lineHeight: 20 },
  readMoreBtn: { marginTop: 10, alignSelf: 'flex-start' },
  readMoreText: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  sectionWrap: { paddingHorizontal: 16, marginTop: 14, marginBottom: 14 },
  sectionHeading: { fontSize: 15, fontWeight: '800', color: colors.text, marginBottom: 10 },
  dateAccCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  dateAccCardActive: {
    borderColor: COLORS.primary,
  },
  dateAccHeader: {
    padding: 14,
    gap: 10,
  },
  dateHeaderTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hotelTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  hotelTagText: { fontSize: 12, fontWeight: '600', color: colors.text },
  dateHeaderMidRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kisiBasiLabel: { fontSize: 11, color: colors.textMuted },
  rezMiniBtn: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
  },
  rezMiniBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  konaklamaInfoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
  },
  konaklamaInfoText: { fontSize: 12, color: colors.textMuted, flex: 1 },
  dateAccTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  dateAccSub: { fontSize: 12, color: colors.textMuted, marginTop: 3 },
  availBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  availText: { fontSize: 11.5, fontWeight: '700', color: '#059669' },
  dateAccPrice: { fontSize: 15, fontWeight: '800', color: colors.text },
  dateAccBody: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  hotelPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  hotelPillActive: { borderColor: COLORS.primary, backgroundColor: isDark ? 'rgba(225,29,72,0.14)' : '#FFF5F6' },
  hotelPillText: { fontSize: 12, fontWeight: '600', color: colors.text },
  roomPriceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  roomPriceBox: {
    width: '48.5%',
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomPriceBoxFeatured: {
    borderColor: '#FDA4AF',
    backgroundColor: isDark ? 'rgba(225,29,72,0.14)' : '#FFF5F6',
  },
  roomPriceLabel: { fontSize: 11, color: colors.textMuted, textAlign: 'center', marginBottom: 4 },
  roomPriceVal: { fontSize: 14, fontWeight: '800', color: colors.text, textAlign: 'center' },
  popularBadge: {
    marginTop: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  popularBadgeText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
  bottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.card,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  priceLabel: { fontSize: 11.5, color: colors.textMuted },
  priceVal: { fontSize: 19, fontWeight: '800', color: '#059669' },
  bookBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    height: 46,
    borderRadius: 12,
    justifyContent: 'center',
  },
  bookBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
