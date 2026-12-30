import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme';
import { api } from '../api';

export default function GuideSessionsScreen({ user, onBack, onStartBroadcast, onResumeSession }) {
  const [filter, setFilter] = useState('all'); // 'all' | 'aktif' | 'sonlandi'
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.guideSessions(user?.token || '', user?.email || '');
      if (res?.ok && Array.isArray(res.sessions)) {
        setSessions(res.sessions);
      }
    } catch {}
    setLoading(false);
  }, [user?.token, user?.email]);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const filtered = sessions.filter((s) => filter === 'all' || s.durum === filter);

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.headerActionBtn} activeOpacity={0.7} onPress={onBack}>
          <Ionicons name="chevron-back" size={22} color="#141518" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Oturumlarım</Text>
        <View style={styles.headerActionBtn} />
      </View>

      <View style={styles.filterWrap}>
        {[
          { key: 'all', label: 'Tümü' },
          { key: 'aktif', label: 'Aktif' },
          { key: 'sonlandi', label: 'Sonlanan' },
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
        {loading ? (
          <View style={{ paddingVertical: 60, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={COLORS.primary} />
          </View>
        ) : filtered.length === 0 ? (
          <View style={styles.emptyBox}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="radio-outline" size={26} color={COLORS.primary} />
            </View>
            <Text style={styles.emptyTitle}>Henüz yayın oturumu yok</Text>
            <Text style={styles.emptySub}>
              Başlattığınız canlı yayınlar ve sonlanan oturumlarınız burada listelenir.
            </Text>
            {onStartBroadcast ? (
              <TouchableOpacity
                style={styles.primaryBtn}
                activeOpacity={0.85}
                onPress={onStartBroadcast}
              >
                <Text style={styles.primaryBtnText}>Canlı Yayın Başlat →</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : (
          <View style={styles.list}>
            {filtered.map((s) => {
              const isLive = s.durum === 'aktif';
              const CardComp = isLive && onResumeSession ? TouchableOpacity : View;
              return (
                <CardComp
                  key={s.id}
                  style={[styles.sessionCard, isLive && styles.sessionCardLive]}
                  activeOpacity={0.85}
                  onPress={isLive && onResumeSession ? () => onResumeSession(s) : undefined}
                >
                  <View style={styles.cardTop}>
                    <View style={[styles.stateBadge, isLive ? styles.stateLive : styles.stateDone]}>
                      <View style={[styles.stateDot, isLive ? styles.dotLive : styles.dotDone]} />
                      <Text style={[styles.stateText, isLive ? styles.textLive : styles.textDone]}>
                        {isLive ? 'Aktif Yayın · Yayına Dön →' : 'Sonlandı'}
                      </Text>
                    </View>
                    {s.oda_kodu ? (
                      <View style={styles.roomBadge}>
                        <Text style={styles.roomCode}>{s.oda_kodu}</Text>
                      </View>
                    ) : null}
                  </View>

                  <Text style={styles.turTitle} numberOfLines={2}>{s.tur_adi}</Text>

                  <View style={styles.metaStrip}>
                    <View style={styles.metaItem}>
                      <Ionicons name="calendar-outline" size={13} color="#64748B" />
                      <Text style={styles.metaText}>{s.tarih}</Text>
                    </View>
                    <View style={styles.metaItem}>
                      <Ionicons name="time-outline" size={13} color="#64748B" />
                      <Text style={styles.metaText}>{s.sure}</Text>
                    </View>
                    <View style={styles.metaItem}>
                      <Ionicons name="people-outline" size={13} color="#64748B" />
                      <Text style={styles.metaText}>{s.dinleyici} dinleyici</Text>
                    </View>
                  </View>
                </CardComp>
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
  list: { gap: 10 },
  sessionCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8ECF1',
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  sessionCardLive: {
    borderColor: '#BBEAD1',
    backgroundColor: '#FAFEFC',
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  stateLive: { backgroundColor: '#E8F7EF' },
  stateDone: { backgroundColor: '#F1F5F9' },
  stateDot: { width: 6.5, height: 6.5, borderRadius: 4 },
  dotLive: { backgroundColor: '#15804E' },
  dotDone: { backgroundColor: '#64748B' },
  stateText: { fontSize: 11, fontWeight: '700' },
  textLive: { color: '#15804E' },
  textDone: { color: '#475569' },
  roomBadge: {
    backgroundColor: '#F7F8FA',
    borderWidth: 1,
    borderColor: '#E8ECF1',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 7,
  },
  roomCode: { fontSize: 11, fontWeight: '700', color: '#141518' },
  turTitle: { fontSize: 14.5, fontWeight: '700', color: '#141518', lineHeight: 20 },
  metaStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 12, fontWeight: '500', color: '#64748B' },
  emptyBox: {
    backgroundColor: '#F7F8FA',
    borderWidth: 1,
    borderColor: '#E8ECF1',
    borderRadius: 16,
    padding: 26,
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  emptyIconWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FDECEF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 15.5, fontWeight: '700', color: '#141518' },
  emptySub: { fontSize: 12.5, color: '#64748B', textAlign: 'center', lineHeight: 18 },
  primaryBtn: {
    marginTop: 8,
    height: 46,
    paddingHorizontal: 22,
    borderRadius: 13,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
});
