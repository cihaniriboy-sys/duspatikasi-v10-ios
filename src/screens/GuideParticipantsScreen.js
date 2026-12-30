import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  RefreshControl,
  BackHandler,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme';
import { api } from '../api';

export default function GuideParticipantsScreen({ user, onBack }) {
  const [tours, setTours] = useState([]);
  const [selectedAtamaId, setSelectedAtamaId] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tourQuery, setTourQuery] = useState('');
  const [participants, setParticipants] = useState([]);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const selectedTour = tours.find((t) => Number(t.atama_id || t.tur_id) === Number(selectedAtamaId)) || tours[0] || null;

  const loadTours = useCallback(async () => {
    try {
      const res = await api.guideDashboard(user?.token || '', user?.email || '');
      if (res?.ok && Array.isArray(res.assigned_tours)) {
        setTours(res.assigned_tours);
        if (res.assigned_tours.length > 0 && selectedAtamaId === 0) {
          const first = res.assigned_tours[0];
          setSelectedAtamaId(Number(first.atama_id || first.tur_id));
        }
      }
    } catch {}
  }, [user?.token, user?.email, selectedAtamaId]);

  const loadParticipants = useCallback(
    async (tour) => {
      if (!tour) return;
      try {
        const res = await api.guideParticipants(
          user?.token || '',
          user?.email || '',
          Number(tour.tur_id || 0),
          Number(tour.atama_id || 0)
        );
        if (res?.ok && Array.isArray(res.participants)) {
          setParticipants(res.participants);
        }
      } catch {}
    },
    [user?.token, user?.email]
  );

  useEffect(() => {
    loadTours();
  }, [loadTours]);

  useEffect(() => {
    if (selectedTour) {
      loadParticipants(selectedTour);
    }
  }, [selectedTour?.atama_id, selectedTour?.tur_id, loadParticipants]);

  useEffect(() => {
    if (!pickerOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPickerOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [pickerOpen]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadTours();
    if (selectedTour) await loadParticipants(selectedTour);
    setRefreshing(false);
  };

  const filtered = participants.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.ad_soyad.toLowerCase().includes(q) ||
      (p.kod && p.kod.toLowerCase().includes(q)) ||
      (p.telefon && p.telefon.includes(q))
    );
  });

  const getStatusInfo = (t) => {
    if (!t) return { label: 'Planlı', bg: '#EFF6FF', color: '#1D4ED8' };
    if (t.durum === 'aktif') return { label: 'Aktif', bg: '#E8F7EF', color: '#15804E' };
    if (t.durum === 'tamamlandi') return { label: 'Tamamlandı', bg: '#F1F5F9', color: '#64748B' };
    if (t.is_past) return { label: 'Tarihi Geçti', bg: '#F1F5F9', color: '#64748B' };
    return { label: t.is_today ? 'Bugün' : 'Yaklaşan', bg: '#FEF2F2', color: COLORS.primary };
  };

  const selectedStatus = getStatusInfo(selectedTour);

  if (pickerOpen) {
    return (
      <View style={styles.root}>
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.headerActionBtn}
            activeOpacity={0.7}
            onPress={() => setPickerOpen(false)}
          >
            <Ionicons name="chevron-back" size={22} color="#141518" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Tur Seçin ({tours.length})</Text>
          <View style={styles.headerActionBtn} />
        </View>

        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            placeholder="Tur adı, tarih, grup veya oda kodu ara..."
            placeholderTextColor="#94A3B8"
            value={tourQuery}
            onChangeText={setTourQuery}
          />
          {tourQuery ? (
            <TouchableOpacity onPress={() => setTourQuery('')} activeOpacity={0.7}>
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          ) : null}
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {tours
            .filter((t) => {
              const tq = tourQuery.trim().toLowerCase();
              if (!tq) return true;
              return (
                (t.baslik && t.baslik.toLowerCase().includes(tq)) ||
                (t.tarih && t.tarih.toLowerCase().includes(tq)) ||
                (t.grup_adi && t.grup_adi.toLowerCase().includes(tq)) ||
                (t.oda_kodu && t.oda_kodu.toLowerCase().includes(tq))
              );
            })
            .map((t) => {
              const keyId = Number(t.atama_id || t.tur_id);
              const isSelected = keyId === Number(selectedTour?.atama_id || selectedTour?.tur_id);
              const st = getStatusInfo(t);
              return (
                <TouchableOpacity
                  key={keyId}
                  style={[styles.modalRow, isSelected && styles.modalRowActive]}
                  activeOpacity={0.8}
                  onPress={() => {
                    setSelectedAtamaId(keyId);
                    setPickerOpen(false);
                  }}
                >
                  <View style={styles.modalRowCopy}>
                    <View style={styles.modalRowTop}>
                      <View style={[styles.badgePill, { backgroundColor: st.bg }]}>
                        <Text style={[styles.badgeText, { color: st.color }]}>{st.label}</Text>
                      </View>
                      {t.oda_kodu ? (
                        <Text style={styles.modalCodeText}>{t.oda_kodu}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.modalRowTitle} numberOfLines={2}>
                      {t.baslik}
                    </Text>
                    <Text style={styles.modalRowMeta}>
                      {t.tarih}{t.grup_adi ? ` · ${t.grup_adi}` : ''}
                    </Text>
                  </View>
                  {isSelected ? (
                    <Ionicons name="checkmark-circle" size={22} color={COLORS.primary} />
                  ) : (
                    <Ionicons name="chevron-forward" size={18} color="#CBD5E1" />
                  )}
                </TouchableOpacity>
              );
            })}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.headerActionBtn} activeOpacity={0.7} onPress={onBack}>
          <Ionicons name="chevron-back" size={22} color="#141518" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Tur Katılımcıları</Text>
        <View style={styles.headerActionBtn} />
      </View>

      {/* Modern Tekli Tur Seçici (Dropdown Tetikleyici) */}
      {selectedTour && (
        <TouchableOpacity
          style={styles.selectorCard}
          activeOpacity={0.82}
          onPress={() => setPickerOpen(true)}
        >
          <View style={styles.selectorCopy}>
            <View style={styles.selectorTopRow}>
              <Text style={styles.selectorLabel}>SEÇİLİ TUR</Text>
              <View style={[styles.badgePill, { backgroundColor: selectedStatus.bg }]}>
                <Text style={[styles.badgeText, { color: selectedStatus.color }]}>
                  {selectedStatus.label}
                </Text>
              </View>
            </View>
            <Text style={styles.selectorTitle} numberOfLines={1}>
              {selectedTour.baslik}
            </Text>
            <Text style={styles.selectorMeta} numberOfLines={1}>
              {selectedTour.tarih}
              {selectedTour.grup_adi ? ` · ${selectedTour.grup_adi}` : ''}
              {selectedTour.oda_kodu ? ` · ${selectedTour.oda_kodu}` : ''}
            </Text>
          </View>
          <View style={styles.selectorChevronWrap}>
            <Ionicons name="chevron-down" size={18} color="#141518" />
          </View>
        </TouchableOpacity>
      )}

      {/* Flat Arama Çubuğu */}
      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={18} color="#64748B" />
        <TextInput
          style={styles.searchInput}
          placeholder="İsim veya rezervasyon kodu ara..."
          placeholderTextColor="#94A3B8"
          value={query}
          onChangeText={setQuery}
        />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />
        }
      >
        {filtered.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="people-outline" size={30} color="#94A3B8" />
            <Text style={styles.emptyTitle}>Katılımcı kaydı bulunamadı</Text>
            <Text style={styles.emptySub}>
              Rezervasyonlu yolcular veya odaya katılan misafir dinleyiciler burada listelenir. Rezervasyonu olmayan VIP/misafirler de oda koduyla yayına katılabilir.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filtered.map((p) => {
              const initials = p.ad_soyad
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0].toUpperCase())
                .join('') || 'M';
              const isGuest = p.kaynak === 'yayin';
              return (
                <View key={p.id} style={styles.rowCard}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initials}</Text>
                  </View>
                  <View style={styles.rowCopy}>
                    <Text style={styles.rowName}>{p.ad_soyad}</Text>
                    <Text style={styles.rowMeta}>
                      {p.kisi} Kişi{p.kod ? ` · ${p.kod}` : ''}{p.telefon ? ` · ${p.telefon}` : ''}
                    </Text>
                  </View>
                  <View style={[styles.statusPill, isGuest && styles.guestPill]}>
                    <Text style={[styles.statusText, isGuest && styles.guestText]}>
                      {isGuest ? 'Misafir · Yayından' : 'Kayıtlı'}
                    </Text>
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
  selectorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    marginTop: 14,
    padding: 13,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  selectorCopy: { flex: 1, gap: 3 },
  selectorTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  selectorLabel: { fontSize: 10.5, fontWeight: '800', color: '#64748B', letterSpacing: 0.6 },
  selectorTitle: { fontSize: 14, fontWeight: '700', color: '#141518' },
  selectorMeta: { fontSize: 12, color: '#64748B' },
  selectorChevronWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeText: { fontSize: 10.5, fontWeight: '700' },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 20,
    marginTop: 10,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
    color: '#141518',
    outlineStyle: 'none',
  },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingTop: 14, paddingBottom: 28 },
  list: { gap: 8 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8ECF1',
    borderRadius: 14,
    padding: 12,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 13, fontWeight: '800', color: '#141518' },
  rowCopy: { flex: 1, gap: 2 },
  rowName: { fontSize: 14, fontWeight: '700', color: '#141518' },
  rowMeta: { fontSize: 12, color: '#64748B' },
  statusPill: {
    backgroundColor: '#E8F7EF',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: { fontSize: 11, fontWeight: '700', color: '#15804E' },
  guestPill: { backgroundColor: '#EEF2FF' },
  guestText: { color: '#4338CA' },
  emptyBox: {
    backgroundColor: '#F7F8FA',
    borderWidth: 1,
    borderColor: '#E8ECF1',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#141518', marginTop: 4 },
  emptySub: { fontSize: 12.5, color: '#64748B', textAlign: 'center', lineHeight: 18 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 10,
    paddingHorizontal: 20,
    paddingBottom: 24,
    maxHeight: '75%',
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#141518' },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalList: { flexGrow: 0 },
  modalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E8ECF1',
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  modalRowActive: {
    borderColor: COLORS.primary,
    backgroundColor: '#FFF5F5',
  },
  modalRowCopy: { flex: 1, gap: 3 },
  modalRowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modalCodeText: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  modalRowTitle: { fontSize: 13.5, fontWeight: '700', color: '#141518' },
  modalRowMeta: { fontSize: 12, color: '#64748B' },
});
