import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme';
import { api, DEFAULT_TOUR_IMAGE } from '../api';
import { getStoredItem } from '../storage';
import { flushPendingEndTours } from '../utils/pendingEndTours';

export default function GuideToursScreen({ user, onBack, onOpenTourDetail, onStartBroadcast }) {
  const [filter, setFilter] = useState('all'); // 'all' | 'aktif' | 'planli'
  const [tours, setTours] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const cachedDash = await getStoredItem('dp_guide_dashboard');
      if (cachedDash && Array.isArray(cachedDash.assigned_tours)) {
        setTours((prev) => (prev.length === 0 ? cachedDash.assigned_tours : prev));
      }
      const pendingIds = await flushPendingEndTours(user?.token || '');
      const res = await api.guideDashboard(user?.token || '', user?.email || '');
      if (res?.ok && Array.isArray(res.assigned_tours)) {
        setTours(res.assigned_tours.filter((t) => !pendingIds.includes(Number(t.atama_id))));
      }
    } catch {} finally {
      setLoading(false);
    }
  }, [user?.token, user?.email]);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const filtered = tours.filter((t) => {
    if (filter === 'all') return true;
    if (filter === 'planli') return t.durum === 'planli' && !t.is_past;
    return t.durum === filter;
  });

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.headerActionBtn} activeOpacity={0.7} onPress={onBack}>
          <Ionicons name="chevron-back" size={22} color="#141518" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Atandığım Turlar</Text>
        <View style={styles.headerActionBtn} />
      </View>

      <View style={styles.filterWrap}>
        {[
          { key: 'all', label: `Tümü (${tours.length})` },
          { key: 'aktif', label: `Aktif (${tours.filter((t) => t.durum === 'aktif').length})` },
          { key: 'planli', label: `Yaklaşan (${tours.filter((t) => t.durum === 'planli' && !t.is_past).length})` },
        ].map((f) => {
          const active = filter === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterBtn, active && styles.filterBtnActive]}
              activeOpacity={0.8}
              onPress={() => setFilter(f.key)}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />
        }
      >
        {loading && tours.length === 0 ? (
          <View style={styles.emptyBox}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.emptySub}>Atanan turlar yükleniyor...</Text>
          </View>
        ) : filtered.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="compass-outline" size={32} color="#94A3B8" />
            <Text style={styles.emptyTitle}>Atanmış tur bulunamadı</Text>
            <Text style={styles.emptySub}>Bu filtreye uygun bir tur atamanız henüz yok.</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filtered.map((tour, idx) => (
              <View
                key={tour.atama_id || tour.tur_id || idx}
                style={styles.tourRowCard}
              >
                {/* Üst Durum & Oda Kodu Şeridi */}
                <View style={styles.cardHeaderStrip}>
                  <View style={styles.cardHeaderLeft}>
                    <View
                      style={[
                        styles.statusDot,
                        tour.durum === 'aktif'
                          ? { backgroundColor: '#15804E' }
                          : tour.durum === 'tamamlandi' || tour.is_past
                          ? { backgroundColor: '#94A3B8' }
                          : null,
                      ]}
                    />
                    <Text
                      style={[
                        styles.statusLabelText,
                        tour.durum === 'aktif'
                          ? { color: '#15804E' }
                          : tour.durum === 'tamamlandi' || tour.is_past
                          ? { color: '#64748B' }
                          : null,
                      ]}
                    >
                      {tour.durum === 'aktif'
                        ? 'Aktif Tur'
                        : tour.durum === 'tamamlandi'
                        ? 'Tamamlandı'
                        : tour.is_past
                        ? 'Tarihi Geçti'
                        : tour.is_today
                        ? 'Bugünkü Tur'
                        : 'Yaklaşan Tur'}
                    </Text>
                    {tour.grup_adi ? (
                      <Text style={styles.groupMutedText}>· {tour.grup_adi}</Text>
                    ) : null}
                  </View>

                  {tour.oda_kodu ? (
                    <View style={styles.codeBadge}>
                      <Text style={styles.codeBadgeText}>{tour.oda_kodu}</Text>
                      <Ionicons name="copy-outline" size={12} color="#64748B" />
                    </View>
                  ) : null}
                </View>

                {/* Orta Tur Bilgisi */}
                <TouchableOpacity
                  style={styles.tourCardTop}
                  activeOpacity={0.82}
                  onPress={() =>
                    onOpenTourDetail && onOpenTourDetail({ id: tour.tur_id, title: tour.baslik })
                  }
                >
                  <Image
                    source={{ uri: tour.resim || DEFAULT_TOUR_IMAGE }}
                    style={styles.tourRowImg}
                    resizeMode="cover"
                  />

                  <View style={styles.tourRowBody}>
                    <Text style={styles.tourTitle} numberOfLines={2}>
                      {tour.baslik}
                    </Text>

                    <View style={styles.metaRow}>
                      <Ionicons name="calendar-outline" size={13} color="#64748B" />
                      <Text style={styles.metaText}>{tour.tarih} · {tour.saat}</Text>
                    </View>

                    <View style={styles.metaRow}>
                      <Ionicons name="people-outline" size={13} color="#64748B" />
                      <Text style={styles.metaText}>
                        {tour.katilimci} Kişi
                        {tour.katilimci === 0 ? ' · Katılımcı bekleniyor' : ''}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>

                {/* Alt Aksiyon Şeridi */}
                <View style={styles.tourCardFooter}>
                  <TouchableOpacity
                    style={styles.detailFlatBtn}
                    activeOpacity={0.82}
                    onPress={() =>
                      onOpenTourDetail && onOpenTourDetail({ id: tour.tur_id, title: tour.baslik })
                    }
                  >
                    <Ionicons name="information-circle-outline" size={15} color="#141518" />
                    <Text style={styles.detailFlatBtnText}>Tur Detayı</Text>
                  </TouchableOpacity>

                  {onStartBroadcast ? (
                    tour.durum === 'tamamlandi' || (tour.is_past && tour.durum !== 'aktif') ? (
                      <View
                        style={[
                          styles.broadcastCtaBtn,
                          { backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0' },
                        ]}
                      >
                        <Ionicons
                          name={tour.durum === 'tamamlandi' ? 'checkmark-done-outline' : 'time-outline'}
                          size={15}
                          color="#94A3B8"
                        />
                        <Text style={[styles.broadcastCtaText, { color: '#94A3B8' }]}>
                          {tour.durum === 'tamamlandi' ? 'Tamamlandı' : 'Tarihi Geçti'}
                        </Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.broadcastCtaBtn}
                        activeOpacity={0.85}
                        onPress={() => onStartBroadcast(tour)}
                      >
                        <Ionicons name="radio-outline" size={15} color="#FFFFFF" />
                        <Text style={styles.broadcastCtaText}>Yayın Aç →</Text>
                      </TouchableOpacity>
                    )
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  topBar: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E8ECF1',
  },
  headerActionBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#141518', letterSpacing: -0.2 },
  filterWrap: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 6,
  },
  filterBtn: {
    flex: 1,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtnActive: { backgroundColor: COLORS.primary },
  filterText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  filterTextActive: { color: '#FFFFFF' },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingTop: 12, paddingBottom: 28 },
  list: { gap: 12 },
  tourRowCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E8ECF1',
    overflow: 'hidden',
  },
  cardHeaderStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderColor: '#F1F5F9',
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.primary },
  statusLabelText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  groupMutedText: { fontSize: 12, fontWeight: '500', color: '#64748B' },
  codeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 7,
  },
  codeBadgeText: { fontSize: 11, fontWeight: '700', color: '#1E293B' },
  tourCardTop: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tourRowImg: { width: 64, height: 64, borderRadius: 10, backgroundColor: '#F1F5F9' },
  tourRowBody: { flex: 1, gap: 4 },
  tourTitle: { fontSize: 14.5, fontWeight: '800', color: '#141518', lineHeight: 19 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 12, fontWeight: '500', color: '#64748B' },
  tourCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    borderColor: '#F1F5F9',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FAFBFC',
  },
  detailFlatBtn: {
    flex: 0.9,
    height: 36,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  detailFlatBtnText: { fontSize: 12.5, fontWeight: '700', color: '#141518' },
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
  broadcastCtaText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  emptyBox: {
    backgroundColor: '#F7F8FA',
    borderWidth: 1,
    borderColor: '#E8ECF1',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#141518', marginTop: 4 },
  emptySub: { fontSize: 12.5, color: '#64748B', textAlign: 'center' },
});
