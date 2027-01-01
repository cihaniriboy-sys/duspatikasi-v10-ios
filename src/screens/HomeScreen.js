import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Animated,
  Image,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  BackHandler,
  StyleSheet,
  Dimensions,
  Platform,
  Linking,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SHADOWS, useTheme } from '../theme';
import TourDatePills from '../components/TourDatePills';
import { api, LOGO_URL } from '../api';
import { getStoredItem, setStoredItem } from '../storage';
import ShimmerImage from '../components/ShimmerImage';

const { width } = Dimensions.get('window');
const SLIDE_W = Math.round(width * 0.84);
const SLIDE_GAP = 12;
const SNAP_INTERVAL = SLIDE_W + SLIDE_GAP;

export default function HomeScreen({ onSelectCategory, onSelectTour, onSearch, onOpenAccount, onOpenFilter }) {
  const { isDark, colors } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState({ categories: [], sliders: [], sections: [] });
  const [isOffline, setIsOffline] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [expandedCatId, setExpandedCatId] = useState(null);
  const [wpNumber, setWpNumber] = useState('');
  const sliderScrollX = useRef(new Animated.Value(0)).current;
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  const loadHome = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await api.home();
      if (res?.ok) {
        setData(res);
        setIsOffline(false);
        setStoredItem('dp_home_cache', res);
        return;
      }
    } catch {}
    const cached = await getStoredItem('dp_home_cache');
    if (cached?.ok) {
      setData(cached);
    }
    setIsOffline(true);
  };

  useEffect(() => {
    loadHome(false).finally(() => setLoading(false));
    api.pages()
      .then((res) => {
        if (res?.ok && res.contact) {
          const raw = res.contact.whatsapp || res.contact.telefon || '';
          if (raw) setWpNumber(String(raw));
        }
      })
      .catch(() => {});
  }, []);

  const handleOpenWhatsApp = async () => {
    let raw = wpNumber;
    if (!raw) {
      try {
        const res = await api.pages();
        raw = res?.contact?.whatsapp || res?.contact?.telefon || '902129750875';
        setWpNumber(String(raw));
      } catch {
        raw = '902129750875';
      }
    }
    let digits = String(raw).replace(/\D/g, '');
    if (digits.startsWith('0')) digits = '90' + digits.slice(1);
    else if (digits.length === 10) digits = '90' + digits;
    if (!digits) {
      Alert.alert('Bilgi', 'WhatsApp destek numarası bulunamadı.');
      return;
    }
    Linking.openURL(`https://wa.me/${digits}`).catch(() => {
      Alert.alert('Hata', 'WhatsApp uygulaması açılamadı.');
    });
  };

  useEffect(() => {
    if (!menuOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setMenuOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [menuOpen]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (menuOpen) {
    return (
      <View style={[styles.drawerPanel, { backgroundColor: colors.bg }]}>
        <View style={styles.drawerHeader}>
          <Text style={styles.drawerHeaderTitle}>Kategoriler</Text>
          <TouchableOpacity
            onPress={() => setMenuOpen(false)}
            style={styles.drawerCloseBtn}
            activeOpacity={0.75}
          >
            <Ionicons name="close" size={18} color={colors.text} />
          </TouchableOpacity>
        </View>
        <ScrollView showsVerticalScrollIndicator={false}>
          {(data.menu || data.categories)
            ?.filter((c) => {
              const title = String(c.baslik || '').trim().toLowerCase();
              const sef = String(c.sef || c.seflink || '').trim().toLowerCase();
              return !title.includes('bize ulaş') && !title.includes('iletişim') && sef !== 'iletisim';
            })
            .map((c) => {
              const hasKids = c.children && c.children.length > 0;
              const isExp = expandedCatId === c.id;
              return (
                <View key={c.id}>
                  <TouchableOpacity
                    style={styles.drawerItem}
                    onPress={() => {
                      if (hasKids) {
                        setExpandedCatId(isExp ? null : c.id);
                      } else {
                        setMenuOpen(false);
                        onSelectCategory && onSelectCategory(c);
                      }
                    }}
                  >
                    <Text style={styles.drawerItemText}>{c.baslik}</Text>
                    {hasKids ? (
                      <Ionicons
                        name={isExp ? 'chevron-down' : 'chevron-forward'}
                        size={16}
                        color={colors.textMuted}
                      />
                    ) : null}
                  </TouchableOpacity>
                  {hasKids && isExp && (
                    <View style={styles.drawerSubWrap}>
                      {c.children.map((sub) => (
                        <TouchableOpacity
                          key={sub.id}
                          style={styles.drawerSubItem}
                          onPress={() => {
                            setMenuOpen(false);
                            onSelectCategory && onSelectCategory(sub);
                          }}
                        >
                          <Text style={styles.drawerSubText}>{sub.baslik}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
        </ScrollView>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadHome(true).finally(() => setRefreshing(false))}
          colors={[colors.primary]}
          tintColor={colors.primary}
        />
      }
    >
      {/* Header: Logo + Sağ Üst WhatsApp & Modern Staggered Menü */}
      <View style={[styles.header, { backgroundColor: colors.bg }]}>
        <Image source={{ uri: LOGO_URL }} style={styles.logo} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TouchableOpacity
            style={[
              styles.wpBtn,
              {
                backgroundColor: isDark ? '#0D2E1E' : '#ECFDF5',
                borderColor: isDark ? '#14532D' : '#BBF7D0',
              },
            ]}
            activeOpacity={0.75}
            onPress={handleOpenWhatsApp}
            accessibilityLabel="WhatsApp Canlı Destek"
          >
            <Ionicons name="logo-whatsapp" size={19} color={isDark ? '#4ADE80' : '#15803D'} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.menuBtn} activeOpacity={0.7} onPress={() => setMenuOpen(true)}>
            <View style={styles.hamWrap}>
              <View style={[styles.hamLineFull, { backgroundColor: colors.text }]} />
              <View style={[styles.hamLineMid, { backgroundColor: colors.text }]} />
              <View style={[styles.hamLineFull, { backgroundColor: colors.text }]} />
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* Search Bar (Filtre İçinde) */}
      <View style={[styles.searchWrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Ionicons name="search-outline" size={18} color={colors.textMuted} style={{ marginLeft: 12 }} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Nereye gitmek istersiniz?"
          placeholderTextColor={colors.textMuted}
          value={searchText}
          onChangeText={setSearchText}
          onSubmitEditing={() => onSearch && onSearch(searchText)}
          returnKeyType="search"
        />
        <TouchableOpacity
          style={styles.filterIconBtn}
          activeOpacity={0.75}
          onPress={() => (onOpenFilter ? onOpenFilter(searchText) : onSearch && onSearch(searchText))}
        >
          <Ionicons name="options-outline" size={19} color={colors.text} />
        </TouchableOpacity>
      </View>

      {/* Categories / Öne Çıkan Rotalar (Yuvarlak Flat Tasarım) */}
      {isOffline && (
        <View style={{ marginHorizontal: 16, marginTop: 8, marginBottom: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: isDark ? 'rgba(245,158,11,0.14)' : '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <Ionicons name="cloud-offline-outline" size={16} color="#B45309" />
            <Text style={{ flex: 1, fontSize: 12, fontWeight: '600', color: '#92400E' }}>
              İnternet yok · {data.sections?.length ? 'Çevrimdışı önizleme gösteriliyor' : 'Turlar yüklenemedi'}
            </Text>
          </View>
          <TouchableOpacity onPress={() => loadHome(true).finally(() => setRefreshing(false))}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: COLORS.primary }}>Tekrar Dene</Text>
          </TouchableOpacity>
        </View>
      )}
      {isOffline && !(data.categories?.length) && !(data.sections?.length) ? (
        <View style={{ margin: 16, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 24, alignItems: 'center', gap: 10 }}>
          <Ionicons name="wifi-outline" size={34} color="#94A3B8" />
          <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text, textAlign: 'center' }}>İnternet Bağlantınız Yok</Text>
          <Text style={{ fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 19 }}>
            Turları ve güncel fiyatları incelemek için internete bağlanın. Turdaysanız alt menüden Rehberim sekmesine geçip Wi-Fi ile dinleyebilirsiniz.
          </Text>
          <TouchableOpacity
            style={{ marginTop: 4, backgroundColor: COLORS.primary, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10 }}
            activeOpacity={0.85}
            onPress={() => loadHome(true).finally(() => setRefreshing(false))}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>Tekrar Dene</Text>
          </TouchableOpacity>
        </View>
      ) : null}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Öne Çıkan Rotalar</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.catRow}
      >
        {data.categories?.map((c) => (
          <TouchableOpacity
            key={c.id}
            style={styles.catCircleItem}
            activeOpacity={0.82}
            onPress={() => onSelectCategory && onSelectCategory(c)}
          >
            <View style={styles.catCircleWrap}>
              {c.resim ? (
                <ShimmerImage source={{ uri: c.resim }} style={styles.catCircleImg} />
              ) : (
                <View style={[styles.catCircleImg, { backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }]}>
                  <Ionicons name="compass-outline" size={26} color="#94A3B8" />
                </View>
              )}
            </View>
            <Text style={[styles.catCircleText, { color: colors.text }]} numberOfLines={2}>
              {c.baslik}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Mobil Slider Alanı (Öne Çıkan Rotalar'dan Sonra, Turlardan Önce) */}
      {data.sliders?.length > 0 && (
        <View style={{ marginTop: 12, marginBottom: 4 }}>
          <Animated.ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={SNAP_INTERVAL}
            disableIntervalMomentum={true}
            decelerationRate="fast"
            snapToAlignment="start"
            contentContainerStyle={styles.sliderRow}
            scrollEventThrottle={16}
            onScroll={Animated.event(
              [{ nativeEvent: { contentOffset: { x: sliderScrollX } } }],
              {
                useNativeDriver: true,
                listener: (e) => {
                  const x = e.nativeEvent.contentOffset.x || 0;
                  const idx = Math.max(0, Math.min(data.sliders.length - 1, Math.round(x / SNAP_INTERVAL)));
                  setActiveSlideIdx(idx);
                },
              }
            )}
          >
            {data.sliders.map((s, index) => {
              const inputRange = [
                (index - 1) * SNAP_INTERVAL,
                index * SNAP_INTERVAL,
                (index + 1) * SNAP_INTERVAL,
              ];
              const scale = sliderScrollX.interpolate({
                inputRange,
                outputRange: [0.93, 1, 0.93],
                extrapolate: 'clamp',
              });
              const opacity = sliderScrollX.interpolate({
                inputRange,
                outputRange: [0.82, 1, 0.82],
                extrapolate: 'clamp',
              });
              return (
                <Animated.View
                  key={s.id}
                  style={{
                    width: SLIDE_W,
                    marginRight: index === data.sliders.length - 1 ? 0 : SLIDE_GAP,
                    transform: [{ scale }],
                    opacity,
                  }}
                >
                  <TouchableOpacity
                    style={[styles.sliderCard, { borderWidth: 1, borderColor: colors.border }]}
                    activeOpacity={s.link ? 0.88 : 1}
                    onPress={() => {
                      if (s.link && /^https?:\/\//i.test(s.link)) {
                        Linking.openURL(s.link).catch(() => {});
                      }
                    }}
                  >
                    {s.resim ? (
                      <ShimmerImage source={{ uri: s.resim }} style={styles.sliderImg} resizeMode="contain" />
                    ) : null}
                  </TouchableOpacity>
                </Animated.View>
              );
            })}
          </Animated.ScrollView>

          {data.sliders.length > 1 && (
            <View style={styles.sliderDotsRow}>
              {data.sliders.map((s, idx) => {
                const active = idx === activeSlideIdx;
                return (
                  <View
                    key={s.id || idx}
                    style={[
                      styles.sliderDot,
                      active && styles.sliderDotActive,
                    ]}
                  />
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Category Tour Sections */}
      {data.sections?.map((sec) => (
        <View key={sec.category_id} style={{ marginTop: 10 }}>
          <View style={styles.secHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{sec.title}</Text>
            <TouchableOpacity onPress={() => onSelectCategory && onSelectCategory({ id: sec.category_id, baslik: sec.title })}>
              <Text style={styles.seeAll}>Tümü →</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.tourList}>
            {sec.tours?.map((t) => (
              <TouchableOpacity
                key={t.id}
                style={[styles.tourCard, SHADOWS.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                activeOpacity={0.9}
                onPress={() => onSelectTour && onSelectTour(t)}
              >
                <View style={styles.tourImgWrap}>
                  {t.resim ? (
                    <ShimmerImage source={{ uri: t.resim }} style={styles.tourImg} />
                  ) : (
                    <View style={[styles.tourImg, { backgroundColor: COLORS.border }]} />
                  )}
                  {t.gunkonaklama ? (
                    <View style={styles.imgDurationPill}>
                      <Text style={styles.imgDurationText} numberOfLines={1}>{t.gunkonaklama}</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.tourBody}>
                  {t.kampanya ? (
                    <View style={styles.badgeRow}>
                      <View style={styles.kampanyaBadge}>
                        <Text style={styles.kampanyaText}>{t.kampanya}</Text>
                      </View>
                    </View>
                  ) : null}

                  <Text style={[styles.tourTitle, { color: colors.text }]} numberOfLines={2}>{t.baslik}</Text>

                  {(t.cikislar || t.ulasim) ? (
                    <View style={styles.metaRow}>
                      <Ionicons name="location" size={12} color={COLORS.primary} />
                      <Text style={styles.tourMeta} numberOfLines={1}>
                        {[t.cikislar, t.ulasim].filter(Boolean).join(' • ')}
                      </Text>
                    </View>
                  ) : null}

                  <TourDatePills dates={t.tarihler} />

                  <Text style={styles.tourPrice}>
                    {Number(t.grup_talebi) === 1
                      ? 'Özel Grup Talebi'
                      : t.fiyat > 0
                      ? `${Number(t.fiyat).toLocaleString('tr-TR')} ${t.parabirim}`
                      : 'Fiyat Alınız'}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}

      <View style={{ height: 28 }} />
    </ScrollView>
  );
}

const createStyles = (colors, isDark) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: colors.card,
  },
  wpBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hamWrap: {
    width: 22,
    gap: 5,
    alignItems: 'flex-end',
  },
  hamLineFull: {
    width: 22,
    height: 2,
    borderRadius: 2,
    backgroundColor: '#141518',
  },
  hamLineMid: {
    width: 15,
    height: 2,
    borderRadius: 2,
    backgroundColor: '#141518',
    marginRight: 3,
  },
  logo: { width: 220, height: 54, resizeMode: 'contain', marginLeft: -34 },
  searchWrap: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: '#E8ECF1',
    borderRadius: 14,
    paddingHorizontal: 6,
    height: 46,
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
    paddingHorizontal: 10,
    height: '100%',
    fontSize: 13.5,
    color: colors.text,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none', outlineWidth: 0 } : {}),
  },
  filterIconBtn: {
    paddingHorizontal: 11,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  drawerBackdrop: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  drawerPanel: {
    flex: 1,
    width: '100%',
    backgroundColor: colors.card,
    paddingTop: 24,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  drawerHeaderTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  drawerCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerTitle: { fontSize: 12, fontWeight: '700', color: colors.textMuted, marginBottom: 8, textTransform: 'uppercase' },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  drawerItemText: { fontSize: 14, fontWeight: '600', color: colors.text },
  drawerSubWrap: { backgroundColor: colors.surface, paddingLeft: 12, borderRadius: 10, marginBottom: 4 },
  drawerSubItem: { paddingVertical: 10, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  drawerSubText: { fontSize: 13, color: colors.textMuted, fontWeight: '500' },
  sliderRow: { paddingHorizontal: 16, paddingVertical: 4 },
  sliderCard: {
    width: '100%',
    aspectRatio: 16 / 10,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: colors.card,
  },
  sliderImg: { width: '100%', height: '100%', backgroundColor: colors.card },
  sliderDotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  sliderDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: isDark ? 'rgba(148,163,184,0.45)' : '#CBD5E1',
  },
  sliderDotActive: {
    width: 18,
    backgroundColor: COLORS.primary,
  },
  secHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingRight: 16,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 10,
  },
  seeAll: { fontSize: 12.5, fontWeight: '700', color: COLORS.primary, marginTop: 6 },
  catRow: { paddingHorizontal: 16, paddingBottom: 8, gap: 14 },
  catCircleItem: {
    width: 86,
    alignItems: 'center',
    gap: 8,
  },
  catCircleWrap: {
    width: 82,
    height: 82,
    borderRadius: 41,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E8ECF1',
    backgroundColor: colors.surface,
  },
  catCircleImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  catCircleText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
    lineHeight: 16,
  },
  tourList: { paddingHorizontal: 16, gap: 12 },
  tourCard: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 12,
    alignItems: 'center',
  },
  tourImgWrap: { position: 'relative', width: 112, height: 112 },
  tourImg: { width: 112, height: 112, borderRadius: 12, resizeMode: 'cover' },
  imgDurationPill: {
    position: 'absolute',
    top: 6,
    left: 6,
    maxWidth: 100,
    backgroundColor: isDark ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.94)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  imgDurationText: { fontSize: 9.5, fontWeight: '800', color: colors.text },
  tourBody: { flex: 1, justifyContent: 'space-between' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  durationBadge: {
    backgroundColor: colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  durationText: { fontSize: 10.5, fontWeight: '700', color: colors.text },
  kampanyaBadge: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  kampanyaText: { fontSize: 10.5, fontWeight: '700', color: COLORS.primary },
  tourTitle: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 4, lineHeight: 19 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 6 },
  tourMeta: { fontSize: 11.5, color: colors.textMuted, flex: 1 },
  tourPrice: { fontSize: 15.5, fontWeight: '800', color: '#059669' },
});
