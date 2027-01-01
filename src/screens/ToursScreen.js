import React, { useEffect, useState, useRef, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  Image,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Pressable,
  PanResponder,
  Animated,
  Easing,
  BackHandler,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SHADOWS, useTheme } from '../theme';
import TourDatePills from '../components/TourDatePills';
import { api } from '../api';
import { getStoredItem, setStoredItem } from '../storage';
import ShimmerImage from '../components/ShimmerImage';

export default function ToursScreen({ initialCategory, initialQuery, filterTrigger = 0, onFilterHandled, onSelectTour, onBack }) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(1);
  const [tours, setTours] = useState([]);
  const [isOffline, setIsOffline] = useState(false);
  const [q, setQ] = useState(initialQuery || '');
  const [filterOpen, setFilterOpen] = useState(false);

  const sheetTranslateY = useRef(new Animated.Value(600)).current;
  const sheetBackdropOpacity = useRef(new Animated.Value(0)).current;

  const openFilterSheet = () => {
    sheetTranslateY.setValue(600);
    sheetBackdropOpacity.setValue(0);
    setFilterOpen(true);
  };

  useEffect(() => {
    if (filterTrigger > 0) {
      openFilterSheet();
      onFilterHandled && onFilterHandled();
    }
  }, [filterTrigger]);
  const [sort, setSort] = useState('default'); // 'default' | 'price_asc' | 'price_desc'
  const [month, setMonth] = useState(0);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');

  useEffect(() => {
    if (!filterOpen) return;
    const id = requestAnimationFrame(() => {
      Animated.parallel([
        Animated.timing(sheetBackdropOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    });
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeFilterSheet();
      return true;
    });
    return () => {
      cancelAnimationFrame(id);
      sub.remove();
    };
  }, [filterOpen, sheetTranslateY, sheetBackdropOpacity]);

  const closeFilterSheet = () => {
    Animated.parallel([
      Animated.timing(sheetBackdropOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(sheetTranslateY, {
        toValue: 800,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setFilterOpen(false);
    });
  };

  const handlePanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gs) => gs.dy > 4 && Math.abs(gs.dy) > Math.abs(gs.dx),
      onPanResponderMove: (_, gs) => {
        if (gs.dy > 0) sheetTranslateY.setValue(gs.dy);
      },
      onPanResponderRelease: (_, gs) => {
        if (gs.dy > 90 || gs.vy > 0.6) {
          closeFilterSheet();
        } else {
          Animated.spring(sheetTranslateY, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(sheetTranslateY, { toValue: 0, useNativeDriver: true }).start();
      },
    })
  ).current;

  const sheetPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gs) => gs.dy > 12 && Math.abs(gs.dy) > Math.abs(gs.dx) * 1.2,
      onPanResponderMove: (_, gs) => {
        if (gs.dy > 0) sheetTranslateY.setValue(gs.dy);
      },
      onPanResponderRelease: (_, gs) => {
        if (gs.dy > 100 || gs.vy > 0.6) {
          closeFilterSheet();
        } else {
          Animated.spring(sheetTranslateY, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(sheetTranslateY, { toValue: 0, useNativeDriver: true }).start();
      },
    })
  ).current;
  const [sliderWidth, setSliderWidth] = useState(300);
  const activeThumbRef = useRef(null); // 'min' | 'max' | null

  const calcSliderVal = (locationX) => {
    const ratio = Math.min(1, Math.max(0, locationX / Math.max(1, sliderWidth)));
    return Math.round((ratio * 200000) / 500) * 500;
  };

  const handleSliderGrant = (locationX) => {
    const val = calcSliderVal(locationX);
    const curMin = Number(minPrice || 0);
    const curMax = Number(maxPrice || 200000);
    const thumb = Math.abs(val - curMin) <= Math.abs(val - curMax) ? 'min' : 'max';
    activeThumbRef.current = thumb;
    if (thumb === 'min') {
      setMinPrice(String(Math.min(val, curMax - 2000)));
    } else {
      setMaxPrice(String(Math.max(val, curMin + 2000)));
    }
  };

  const handleSliderMove = (locationX) => {
    const val = calcSliderVal(locationX);
    const curMin = Number(minPrice || 0);
    const curMax = Number(maxPrice || 200000);
    const thumb = activeThumbRef.current || (Math.abs(val - curMin) <= Math.abs(val - curMax) ? 'min' : 'max');
    if (thumb === 'min') {
      setMinPrice(String(Math.min(val, curMax - 2000)));
    } else {
      setMaxPrice(String(Math.max(val, curMin + 2000)));
    }
  };

  const loadTours = (queryStr = q, catId = initialCategory?.id || 0, pageNum = 1, append = false, opts = {}) => {
    if (append) setLoadingMore(true);
    else if (opts.refresh) setRefreshing(true);
    else setLoading(true);
    const useSort  = opts.sort ?? sort;
    const useMonth = opts.month ?? month;
    const useMin   = opts.minPrice ?? minPrice;
    const useMax   = opts.maxPrice ?? maxPrice;
    const params = [`page=${pageNum}`, 'limit=20', `sort=${useSort}`];
    if (catId) params.push(`kategori_id=${catId}`);
    if (useMonth > 0) params.push(`month=${useMonth}`);
    if (queryStr.trim()) params.push(`q=${encodeURIComponent(queryStr.trim())}`);
    if (useMin.trim()) params.push(`min_price=${encodeURIComponent(useMin.trim())}`);
    if (useMax.trim()) params.push(`max_price=${encodeURIComponent(useMax.trim())}`);
    api
      .tours(params.join('&'))
      .then((res) => {
        if (res?.ok) {
          const rows = res.tours || [];
          setTours((prev) => (append ? [...prev, ...rows] : rows));
          setHasMore(rows.length >= 20);
          setPage(pageNum);
          setIsOffline(false);
          if (!append && pageNum === 1 && !catId && !queryStr.trim() && useSort === 'default' && !useMonth && !useMin.trim() && !useMax.trim()) {
            setStoredItem('dp_tours_cache', rows);
          }
        }
      })
      .catch(async () => {
        setIsOffline(true);
        if (!append && pageNum === 1) {
          const cached = await getStoredItem('dp_tours_cache');
          if (Array.isArray(cached) && cached.length > 0) {
            setTours(cached);
          }
        }
      })
      .finally(() => {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      });
  };

  useEffect(() => {
    setQ(initialQuery || '');
    loadTours(initialQuery || '', initialCategory?.id || 0);
  }, [initialCategory, initialQuery]);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={[styles.topBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <View style={styles.headerRow}>
          {onBack ? (
            <TouchableOpacity onPress={onBack} style={{ padding: 4, marginRight: 6 }}>
              <Ionicons name="arrow-back" size={22} color={colors.text} />
            </TouchableOpacity>
          ) : null}
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            {initialCategory ? initialCategory.baslik : 'Tüm Turlar'}
          </Text>
        </View>
        <View style={[styles.searchWrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} style={{ marginLeft: 10 }} />
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder="Tur ara..."
            placeholderTextColor={colors.textMuted}
            value={q}
            onChangeText={setQ}
            onSubmitEditing={() => loadTours(q, initialCategory?.id || 0)}
            returnKeyType="search"
          />
          <TouchableOpacity
            style={styles.filterBtn}
            onPress={openFilterSheet}
          >
            <Ionicons name="options-outline" size={19} color={colors.text} />
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={tours}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadTours(q, initialCategory?.id || 0, 1, false, { refresh: true })}
              colors={[COLORS.primary]}
              tintColor={COLORS.primary}
            />
          }
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (!loadingMore && hasMore) {
              loadTours(q, initialCategory?.id || 0, page + 1, true);
            }
          }}
          ListFooterComponent={
            loadingMore ? <ActivityIndicator style={{ marginVertical: 16 }} color={COLORS.primary} /> : null
          }
          ListEmptyComponent={
            isOffline ? (
              <View style={{ margin: 16, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 24, alignItems: 'center', gap: 10 }}>
                <Ionicons name="cloud-offline-outline" size={32} color="#94A3B8" />
                <Text style={{ fontSize: 15.5, fontWeight: '800', color: colors.text, textAlign: 'center' }}>İnternet Bağlantınız Yok</Text>
                <Text style={{ fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 19 }}>
                  Turları listelemek için internete bağlanın. Turdaysanız Rehberim sekmesinden Wi-Fi ile bağlanabilirsiniz.
                </Text>
                <TouchableOpacity
                  style={{ marginTop: 4, backgroundColor: COLORS.primary, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10 }}
                  activeOpacity={0.85}
                  onPress={() => loadTours(q, initialCategory?.id || 0)}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>Tekrar Dene</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <Text style={styles.empty}>Aradığınız kriterlere uygun tur bulunamadı.</Text>
            )
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, SHADOWS.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              activeOpacity={0.9}
              onPress={() => onSelectTour && onSelectTour(item)}
            >
              <View style={styles.imgWrap}>
                {item.resim ? (
                  <ShimmerImage source={{ uri: item.resim }} style={styles.img} />
                ) : (
                  <View style={[styles.img, { backgroundColor: COLORS.border }]} />
                )}
                {item.gunkonaklama ? (
                  <View style={styles.imgDurationPill}>
                    <Text style={styles.imgDurationText} numberOfLines={1}>{item.gunkonaklama}</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.body}>
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {item.baslik}
                </Text>
                {item.ulasim ? (
                  <View style={styles.metaRow}>
                    <Ionicons name="location" size={12} color={COLORS.primary} />
                    <Text style={styles.meta} numberOfLines={1}>
                      {item.ulasim}
                    </Text>
                  </View>
                ) : null}
                <TourDatePills dates={item.tarihler} />
                <Text style={styles.price}>
                  {Number(item.grup_talebi) === 1
                    ? 'Özel Grup Talebi'
                    : item.fiyat > 0
                    ? `${Number(item.fiyat).toLocaleString('tr-TR')} ${item.parabirim}`
                    : 'Fiyat Alınız'}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      {/* Filtreleme Bottom Sheet (In-app overlay — Android Dialog sıçraması yok) */}
      {filterOpen && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 999, justifyContent: 'flex-end' }]} pointerEvents="box-none">
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: 'rgba(15,23,42,0.45)', opacity: sheetBackdropOpacity },
            ]}
          >
            <Pressable style={StyleSheet.absoluteFill} onPress={closeFilterSheet} />
          </Animated.View>
          <Animated.View
            style={[styles.sheetCard, { transform: [{ translateY: sheetTranslateY }] }]}
            {...sheetPanResponder.panHandlers}
          >
            <View {...handlePanResponder.panHandlers} style={{ paddingTop: 6, paddingBottom: 8 }}>
              <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: '#CBD5E1', alignSelf: 'center', marginBottom: 10 }} />
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>Sırala & Filtrele</Text>
                <TouchableOpacity onPress={closeFilterSheet}>
                  <Ionicons name="close" size={22} color={colors.text} />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              bounces={false}
            >
            <Text style={styles.sheetLabel}>Bölge veya Tur Ara</Text>
            <View style={styles.modalSearchWrap}>
              <TextInput
                style={styles.modalSearchInput}
                placeholder="Bölge veya Tur Ara..."
                placeholderTextColor={colors.textMuted}
                value={q}
                onChangeText={setQ}
              />
              <Ionicons name="search-outline" size={18} color={colors.textMuted} />
            </View>

            <Text style={styles.sheetLabel}>Sıralama</Text>
            <View style={styles.sortRow}>
              {[
                { key: 'default', label: 'Varsayılan' },
                { key: 'price_asc', label: 'Artan Fiyat' },
                { key: 'price_desc', label: 'Azalan Fiyat' },
              ].map((s) => (
                <TouchableOpacity
                  key={s.key}
                  style={[styles.sortPill, sort === s.key && styles.sortPillActive]}
                  onPress={() => setSort(s.key)}
                >
                  <Text style={[styles.sortText, sort === s.key && styles.sortTextActive]}>{s.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.sheetLabel}>Fiyat Aralığı</Text>
            <View style={styles.priceRow}>
              <TextInput
                style={styles.priceInput}
                placeholder="Min Tutar"
                placeholderTextColor={colors.textMuted}
                value={minPrice}
                onChangeText={setMinPrice}
                keyboardType="number-pad"
              />
              <Text style={{ color: colors.textMuted }}>—</Text>
              <TextInput
                style={styles.priceInput}
                placeholder="Max Tutar"
                placeholderTextColor={colors.textMuted}
                value={maxPrice}
                onChangeText={setMaxPrice}
                keyboardType="number-pad"
              />
            </View>

            {/* Fiyat Çubuğu (Slider) */}
            <View style={styles.sliderWrap}>
              <View
                style={styles.sliderTrackWrap}
                onLayout={(e) => setSliderWidth(e.nativeEvent.layout.width)}
                onStartShouldSetResponder={() => true}
                onMoveShouldSetResponder={() => true}
                onResponderTerminationRequest={() => false}
                onResponderGrant={(e) => handleSliderGrant(e.nativeEvent.locationX)}
                onResponderMove={(e) => handleSliderMove(e.nativeEvent.locationX)}
                onResponderRelease={() => { activeThumbRef.current = null; }}
              >
                <View pointerEvents="none" style={styles.sliderTrack}>
                  <View
                    style={[
                      styles.sliderFill,
                      {
                        left: `${Math.min(95, Math.max(0, (Number(minPrice || 0) / 200000) * 100))}%`,
                        width: `${Math.max(5, Math.min(100, (Number(maxPrice || 200000) / 200000) * 100) - Math.max(0, (Number(minPrice || 0) / 200000) * 100))}%`,
                      },
                    ]}
                  />
                </View>
                <View
                  pointerEvents="none"
                  style={[
                    styles.sliderThumb,
                    {
                      left: `${Math.min(92, Math.max(2, (Number(minPrice || 0) / 200000) * 100))}%`,
                    },
                  ]}
                />
                <View
                  pointerEvents="none"
                  style={[
                    styles.sliderThumb,
                    {
                      left: `${Math.min(96, Math.max(6, (Number(maxPrice || 200000) / 200000) * 100))}%`,
                    },
                  ]}
                />
              </View>
              <View style={styles.sliderStops}>
                {[
                  { label: 'Tümü', min: '', max: '' },
                  { label: '0 - 5.000', min: '0', max: '5000' },
                  { label: '5.000 - 25.000', min: '5000', max: '25000' },
                  { label: '25.000 - 100.000', min: '25000', max: '100000' },
                  { label: '100.000+', min: '100000', max: '' },
                ].map((st) => {
                  const active = minPrice === st.min && maxPrice === st.max;
                  return (
                    <TouchableOpacity
                      key={st.label}
                      style={[styles.stopPill, active && styles.sortPillActive]}
                      onPress={() => {
                        setMinPrice(st.min);
                        setMaxPrice(st.max);
                      }}
                    >
                      <Text style={[styles.stopText, active && styles.sortTextActive]}>{st.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <Text style={styles.sheetLabel}>Dönem / Ay</Text>
            <View style={styles.monthGrid}>
              {Array.from({ length: 12 }, (_, idx) => {
                const d = new Date();
                d.setMonth(d.getMonth() + idx);
                const mNum = d.getMonth() + 1;
                const yr = d.getFullYear();
                const aylar = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
                return { m: mNum, label: `${aylar[mNum - 1]} ${yr}` };
              }).map((item) => (
                <TouchableOpacity
                  key={item.label}
                  style={[styles.monthPill, month === item.m && styles.sortPillActive]}
                  onPress={() => setMonth(month === item.m ? 0 : item.m)}
                >
                  <Text style={[styles.sortText, month === item.m && styles.sortTextActive]}>{item.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            </ScrollView>

            <View style={styles.sheetActions}>
              <TouchableOpacity
                style={styles.clearBtn}
                onPress={() => {
                  setSort('default');
                  setMonth(0);
                  setMinPrice('');
                  setMaxPrice('');
                  setFilterOpen(false);
                  loadTours(q, initialCategory?.id || 0, 1, false, { sort: 'default', month: 0, minPrice: '', maxPrice: '' });
                }}
              >
                <Text style={styles.clearBtnText}>Temizle</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.applyBtn}
                onPress={() => {
                  setFilterOpen(false);
                  loadTours(q, initialCategory?.id || 0, 1, false);
                }}
              >
                <Text style={styles.applyBtnText}>Uygula</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      )}
    </View>
  );
}

const createStyles = (colors, isDark) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.card },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topBar: {
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  title: { flex: 1, fontSize: 19, fontWeight: '800', color: colors.text },
  searchWrap: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 6,
    height: 44,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    height: 40,
    paddingHorizontal: 10,
    fontSize: 13.5,
    color: colors.text,
    outlineStyle: 'none',
  },
  filterBtn: { paddingHorizontal: 10, height: 38, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 16, gap: 12 },
  card: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 12,
    alignItems: 'center',
  },
  imgWrap: { position: 'relative', width: 112, height: 112 },
  img: { width: 112, height: 112, borderRadius: 12, resizeMode: 'cover' },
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
  body: { flex: 1, justifyContent: 'space-between' },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 5,
  },
  badgeText: { fontSize: 10.5, fontWeight: '700', color: colors.text },
  cardTitle: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 4, lineHeight: 19 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 6 },
  meta: { fontSize: 11.5, color: colors.textMuted, flex: 1 },
  price: { fontSize: 15.5, fontWeight: '800', color: '#059669' },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: 40, fontSize: 14 },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  sheetCard: { backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 24, maxHeight: '82%' },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  sheetLabel: { fontSize: 13, fontWeight: '700', color: colors.text, marginBottom: 8, marginTop: 6 },
  modalSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    backgroundColor: colors.surface,
    marginBottom: 12,
  },
  modalSearchInput: { flex: 1, height: 40, fontSize: 13.5, color: colors.text, outlineStyle: 'none' },
  sortRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  sortPill: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: 'center', backgroundColor: colors.surface },
  sortPillActive: { backgroundColor: colors.primarySoft, borderColor: COLORS.primary },
  sortText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  sortTextActive: { color: COLORS.primary, fontWeight: '700' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  priceInput: { flex: 1, minWidth: 0, height: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, backgroundColor: colors.surface, color: colors.text, outlineStyle: 'none' },
  sliderWrap: { marginBottom: 16 },
  sliderTrackWrap: { position: 'relative', justifyContent: 'center', height: 34, marginBottom: 6 },
  sliderTrack: { height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden' },
  sliderFill: { position: 'absolute', height: '100%', backgroundColor: COLORS.primary, borderRadius: 3 },
  sliderThumb: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.card,
    borderWidth: 3,
    borderColor: COLORS.primary,
    marginLeft: -9,
  },
  sliderStops: { flexDirection: 'row', gap: 6 },
  stopPill: { flex: 1, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: colors.border, alignItems: 'center', backgroundColor: colors.surface },
  stopText: { fontSize: 10.5, fontWeight: '600', color: colors.textMuted },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 20 },
  monthPill: { width: '31%', paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.border, alignItems: 'center', backgroundColor: colors.surface },
  sheetActions: { flexDirection: 'row', gap: 10 },
  clearBtn: { flex: 1, height: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', alignItems: 'center' },
  clearBtnText: { fontSize: 14, fontWeight: '700', color: colors.text },
  applyBtn: { flex: 2, height: 46, borderRadius: 12, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  applyBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
});
