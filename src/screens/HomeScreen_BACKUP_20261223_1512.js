import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SHADOWS } from '../theme';
import { api, LOGO_URL } from '../api';

const { width } = Dimensions.get('window');

export default function HomeScreen({ onSelectCategory, onSelectTour, onSearch, onOpenAccount }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ categories: [], sliders: [], sections: [] });
  const [searchText, setSearchText] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [expandedCatId, setExpandedCatId] = useState(null);

  useEffect(() => {
    api
      .home()
      .then((res) => {
        if (res?.ok) setData(res);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header: Logo + Sağ Üst Hamburger Menü */}
      <View style={styles.header}>
        <Image source={{ uri: LOGO_URL }} style={styles.logo} />
        <TouchableOpacity style={styles.menuBtn} onPress={() => setMenuOpen(true)}>
          <Ionicons name="menu-outline" size={22} color={COLORS.text} />
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={18} color={COLORS.textMuted} style={{ marginLeft: 12 }} />
        <TextInput
          style={styles.searchInput}
          placeholder="Nereye gitmek istersiniz?"
          placeholderTextColor={COLORS.textMuted}
          value={searchText}
          onChangeText={setSearchText}
          onSubmitEditing={() => onSearch && onSearch(searchText)}
          returnKeyType="search"
        />
        <TouchableOpacity
          style={styles.filterIconBtn}
          onPress={() => onSearch && onSearch(searchText)}
        >
          <Ionicons name="options-outline" size={18} color={COLORS.textMuted} />
        </TouchableOpacity>
      </View>

      {/* Soldan Açılan Kategori Menüsü */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.drawerBackdrop}>
          <View style={styles.drawerPanel}>
            <View style={styles.drawerHeader}>
              <Image source={require('../../assets/logo.png')} style={styles.drawerLogo} />
              <TouchableOpacity onPress={() => setMenuOpen(false)} style={{ padding: 6 }}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            <Text style={styles.drawerTitle}>Kategoriler</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {(data.menu || data.categories)?.map((c) => {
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
                      <Ionicons
                        name={hasKids ? (isExp ? 'chevron-down' : 'chevron-forward') : 'chevron-forward'}
                        size={16}
                        color={COLORS.textMuted}
                      />
                    </TouchableOpacity>
                    {hasKids && isExp && (
                      <View style={styles.drawerSubWrap}>
                        <TouchableOpacity
                          style={styles.drawerSubItem}
                          onPress={() => {
                            setMenuOpen(false);
                            onSelectCategory && onSelectCategory(c);
                          }}
                        >
                          <Text style={[styles.drawerSubText, { color: COLORS.primary, fontWeight: '700' }]}>
                            Tüm {c.baslik}
                          </Text>
                        </TouchableOpacity>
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
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setMenuOpen(false)} />
        </View>
      </Modal>

      {/* Hero Sliders */}
      {data.sliders?.length > 0 && (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sliderRow}
        >
          {data.sliders.map((s) => (
            <View key={s.id} style={styles.sliderCard}>
              {s.resim ? (
                <Image source={{ uri: s.resim }} style={styles.sliderImg} />
              ) : null}
            </View>
          ))}
        </ScrollView>
      )}

      {/* Categories / Öne Çıkan Rotalar */}
      <Text style={styles.sectionTitle}>Öne Çıkan Rotalar</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.catRow}
      >
        {data.categories?.map((c) => (
          <TouchableOpacity
            key={c.id}
            style={[styles.catCard, SHADOWS.card]}
            onPress={() => onSelectCategory && onSelectCategory(c)}
          >
            {c.resim ? (
              <Image source={{ uri: c.resim }} style={styles.catImg} />
            ) : (
              <View style={[styles.catImg, { backgroundColor: COLORS.navy }]} />
            )}
            <View style={styles.catOverlay}>
              <Ionicons name="location-outline" size={13} color="#FFFFFF" />
              <Text style={styles.catText} numberOfLines={2}>{c.baslik}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Category Tour Sections */}
      {data.sections?.map((sec) => (
        <View key={sec.category_id} style={{ marginTop: 10 }}>
          <View style={styles.secHeader}>
            <Text style={styles.sectionTitle}>{sec.title}</Text>
            <TouchableOpacity onPress={() => onSelectCategory && onSelectCategory({ id: sec.category_id, baslik: sec.title })}>
              <Text style={styles.seeAll}>Tümü →</Text>
            </TouchableOpacity>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tourRow}
          >
            {sec.tours?.map((t) => (
              <TouchableOpacity
                key={t.id}
                style={[styles.tourCard, SHADOWS.card]}
                activeOpacity={0.9}
                onPress={() => onSelectTour && onSelectTour(t)}
              >
                <View style={styles.tourImgWrap}>
                  {t.resim ? (
                    <Image source={{ uri: t.resim }} style={styles.tourImg} />
                  ) : (
                    <View style={[styles.tourImg, { backgroundColor: COLORS.border }]} />
                  )}
                  {t.gunkonaklama ? (
                    <View style={styles.durationBadge}>
                      <Ionicons name="moon-outline" size={11} color={COLORS.text} />
                      <Text style={styles.durationText}>{t.gunkonaklama}</Text>
                    </View>
                  ) : null}
                  {t.kampanya ? (
                    <View style={styles.kampanyaBadge}>
                      <Text style={styles.kampanyaText}>{t.kampanya}</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.tourBody}>
                  <Text style={styles.tourTitle} numberOfLines={2}>{t.baslik}</Text>

                  {(t.cikislar || t.ulasim) ? (
                    <View style={styles.metaRow}>
                      <Ionicons name="location-outline" size={12} color={COLORS.textMuted} />
                      <Text style={styles.tourMeta} numberOfLines={1}>
                        {[t.cikislar, t.ulasim].filter(Boolean).join(' • ')}
                      </Text>
                    </View>
                  ) : null}

                  {t.tarihler?.length > 0 ? (
                    <View style={styles.datesRow}>
                      {t.tarihler.map((dt, idx) => (
                        <View key={idx} style={styles.dateChip}>
                          <Ionicons name="calendar-outline" size={10} color={COLORS.primary} />
                          <Text style={styles.dateChipText}>{dt}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <View style={styles.tourFooter}>
                    <View>
                      <Text style={styles.priceCaption}>Kişi Başı Başlangıç</Text>
                      <Text style={styles.tourPrice}>
                        {t.fiyat > 0 ? `${Number(t.fiyat).toLocaleString('tr-TR')} ${t.parabirim}` : 'Fiyat Alınız'}
                      </Text>
                    </View>
                    <View style={styles.rezPill}>
                      <Text style={styles.rezPillText}>Rezervasyon Yap ↗</Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      ))}
      <View style={{ height: 28 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
  },
  menuBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logo: { width: 235, height: 60, resizeMode: 'contain', marginLeft: -38 },
  searchWrap: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 14,
    backgroundColor: '#F1F5F9',
    borderRadius: 26,
    paddingHorizontal: 6,
    height: 46,
    alignItems: 'center',
  },
  searchInput: { flex: 1, paddingHorizontal: 10, height: 42, fontSize: 13.5, color: COLORS.text },
  filterIconBtn: {
    paddingHorizontal: 12,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  drawerBackdrop: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  drawerPanel: {
    width: '78%',
    maxWidth: 320,
    backgroundColor: '#FFFFFF',
    paddingTop: 24,
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  drawerLogo: { width: 150, height: 40, resizeMode: 'contain', marginLeft: -16 },
  drawerTitle: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, marginBottom: 8, textTransform: 'uppercase' },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  drawerItemText: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  drawerSubWrap: { backgroundColor: '#F8FAFC', paddingLeft: 12, borderRadius: 10, marginBottom: 4 },
  drawerSubItem: { paddingVertical: 10, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  drawerSubText: { fontSize: 13, color: COLORS.textMuted, fontWeight: '500' },
  sliderRow: { paddingHorizontal: 16, gap: 12, marginBottom: 6 },
  sliderCard: {
    width: width - 32,
    aspectRatio: 18 / 9,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    marginRight: 12,
  },
  sliderImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  sliderOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
  },
  sliderTitle: { color: '#FFF', fontSize: 14.5, fontWeight: '700' },
  secHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingRight: 16,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 10,
  },
  seeAll: { fontSize: 12.5, fontWeight: '700', color: COLORS.primary, marginTop: 6 },
  catRow: { paddingHorizontal: 16, paddingBottom: 6 },
  catCard: {
    width: 172,
    height: 135,
    borderRadius: 16,
    overflow: 'hidden',
    marginRight: 12,
    position: 'relative',
    backgroundColor: COLORS.navy,
  },
  catImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  catOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.25)',
    backdropFilter: 'blur(12px)',
  },
  catText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: '#FFFFFF', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" },
  tourRow: { paddingHorizontal: 16, paddingBottom: 8 },
  tourCard: {
    width: 305,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginRight: 14,
  },
  tourImgWrap: { position: 'relative', width: '100%', height: 165 },
  tourImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  durationBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  durationText: { fontSize: 11, fontWeight: '700', color: COLORS.text },
  kampanyaBadge: {
    position: 'absolute',
    top: 38,
    left: 10,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  kampanyaText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
  datesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 10 },
  dateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  dateChipText: { fontSize: 10.5, fontWeight: '600', color: COLORS.text },
  favBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.94)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  tourBody: { padding: 13 },
  tourTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginBottom: 6, lineHeight: 19, minHeight: 38 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 10 },
  tourMeta: { fontSize: 12, color: COLORS.textMuted, flex: 1 },
  tourFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: 8, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  priceCaption: { fontSize: 10, color: COLORS.textMuted, marginBottom: 1 },
  tourPrice: { fontSize: 15.5, fontWeight: '800', color: COLORS.text },
  rezPill: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },
  rezPillText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
});
