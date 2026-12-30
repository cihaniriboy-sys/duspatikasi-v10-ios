import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Linking,
  Alert,
  SafeAreaView,
  BackHandler,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme';
import { api } from '../api';

export default function SupportInfoModal({ visible, initialMode = 'support', user, onClose }) {
  const [mode, setMode] = useState(initialMode); // 'support' | 'about' | 'detail'
  const [loading, setLoading] = useState(false);
  const [pages, setPages] = useState([]);
  const [contactInfo, setContactInfo] = useState({
    telefon: '444 0 000',
    whatsapp: '',
    email: 'info@duspatikasi.com',
    adres: 'İstanbul, Türkiye',
    sirket_unvani: 'Düş Patikası Turizm',
  });
  const [selectedPage, setSelectedPage] = useState(null);

  const [adSoyad, setAdSoyad] = useState('');
  const [email, setEmail] = useState('');
  const [telefon, setTelefon] = useState('');
  const [konu, setKonu] = useState('');
  const [konuModalOpen, setKonuModalOpen] = useState(false);
  const [mesaj, setMesaj] = useState('');
  const [sending, setSending] = useState(false);
  const [formStatus, setFormStatus] = useState(null);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setMode(initialMode || 'support');
    setSelectedPage(null);
    setFormStatus(null);
    const full = `${user?.ad || ''} ${user?.soyad || ''}`.trim();
    if (full && !adSoyad) setAdSoyad(full);
    if (user?.email && !email) setEmail(user.email);
    if (user?.telefon && !telefon) setTelefon(user.telefon);

    setLoading(true);
    setIsOffline(false);
    api.pages()
      .then((res) => {
        if (res?.ok) {
          if (Array.isArray(res.pages)) setPages(res.pages);
          if (res.contact) setContactInfo((prev) => ({ ...prev, ...res.contact }));
        }
      })
      .catch(() => {
        setIsOffline(true);
      })
      .finally(() => setLoading(false));
  }, [visible, initialMode]);

  const isGuide = Boolean(user?.isGuide) || user?.rol === 'rehber' || user?.role === 'rehber' || Boolean(user?.rehber_id);
  const guideTopics = ['Katılımcı Listesi Farkı', 'Oda Kodu Desteği', 'Cihaz / Yayın Desteği', 'Tur Programı Hakkında', 'Diğer'];
  const customerTopics = ['Görüş & Öneri', 'Şikayet', 'Teşekkür', 'Vize Başvuru Talebi', 'Grup Rezervasyon Talepleri'];

  const handleSend = async (customKonu) => {
    setFormStatus(null);
    if (isGuide) {
      if (!mesaj.trim()) {
        const msg = 'Lütfen mesaj alanını doldurunuz.';
        setFormStatus({ type: 'error', text: msg });
        Alert.alert('Eksik Bilgi', msg);
        return;
      }
    } else if (!adSoyad.trim() || !email.trim() || !telefon.trim() || !mesaj.trim()) {
      const msg = 'Lütfen Ad Soyad, E-Posta, Telefon ve Mesaj alanlarını doldurunuz.';
      setFormStatus({ type: 'error', text: msg });
      Alert.alert('Eksik Bilgi', msg);
      return;
    }
    setSending(true);
    try {
      const res = await api.sendContact({
        is_guide: isGuide,
        user_id: user?.id || 0,
        ad_soyad: (adSoyad || user?.ad_soyad || `${user?.ad || ''} ${user?.soyad || ''}` || '').trim(),
        email: (email || user?.email || '').trim(),
        telefon: (telefon || user?.telefon || '').trim(),
        konu: customKonu || konu || (isGuide ? 'Oda Kodu Desteği' : 'Görüş & Öneri'),
        mesaj: mesaj.trim(),
      });
      if (res?.ok) {
        const okMsg = res.message || 'Mesajınız başarıyla iletildi. En kısa sürede dönüş yapılacaktır.';
        setFormStatus({ type: 'success', text: okMsg });
        Alert.alert('Gönderildi', okMsg);
        setMesaj('');
      } else {
        const errMsg = res?.error || 'Mesaj gönderilemedi.';
        setFormStatus({ type: 'error', text: errMsg });
        Alert.alert('Hata', errMsg);
      }
    } catch {
      setIsOffline(true);
      const errMsg = 'İnternet bağlantınız yok veya sunucuya ulaşılamadı. Form göndermek için internete bağlanın.';
      setFormStatus({ type: 'error', text: errMsg });
      Alert.alert('İnternet Bağlantısı Gerekli', errMsg);
    } finally {
      setSending(false);
    }
  };

  const renderForm = (formTopic) => (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{isGuide ? 'Operasyon Destek & Hızlı Not' : 'Bize Yazın'}</Text>
      <Text style={styles.cardSub}>
        {isGuide
          ? 'Tur veya cihaz ile ilgili acil notlarınızı doğrudan merkez operasyon ekibine iletin.'
          : 'Sorularınız veya grup talepleriniz için formu doldurabilirsiniz.'}
      </Text>

      {!isGuide ? (
        <>
          <TextInput
            style={styles.input}
            placeholder="Ad Soyad *"
            placeholderTextColor="#94A3B8"
            value={adSoyad}
            onChangeText={setAdSoyad}
          />
          <TextInput
            style={styles.input}
            placeholder="E-Posta Adresi *"
            placeholderTextColor="#94A3B8"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            style={styles.input}
            placeholder="Telefon Numaranız *"
            placeholderTextColor="#94A3B8"
            keyboardType="phone-pad"
            value={telefon}
            onChangeText={setTelefon}
          />
        </>
      ) : null}
      <TouchableOpacity
        style={styles.selectField}
        activeOpacity={0.8}
        onPress={() => setKonuModalOpen(true)}
      >
        <Text style={[styles.selectFieldText, !(konu || formTopic) && { color: '#94A3B8' }]}>
          {konu || formTopic || 'Konu Seçiniz'}
        </Text>
        <Ionicons name="chevron-down" size={18} color="#64748B" />
      </TouchableOpacity>
      <TextInput
        style={[styles.input, { height: 100, textAlignVertical: 'top', paddingTop: 12 }]}
        placeholder="Mesajınız *"
        placeholderTextColor="#94A3B8"
        multiline
        value={mesaj}
        onChangeText={setMesaj}
      />

      {isOffline ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <Ionicons name="cloud-offline-outline" size={18} color="#B45309" />
          <Text style={{ flex: 1, fontSize: 12.5, fontWeight: '600', color: '#92400E', lineHeight: 18 }}>
            İnternet bağlantınız yok. Destek veya grup talebi göndermek için internete bağlanın.
          </Text>
        </View>
      ) : null}

      {formStatus ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            padding: 12,
            borderRadius: 12,
            marginBottom: 10,
            backgroundColor: formStatus.type === 'success' ? '#ECFDF5' : '#FEF2F2',
            borderWidth: 1,
            borderColor: formStatus.type === 'success' ? '#A7F3D0' : '#FECACA',
          }}
        >
          <Ionicons
            name={formStatus.type === 'success' ? 'checkmark-circle' : 'alert-circle'}
            size={18}
            color={formStatus.type === 'success' ? '#059669' : '#DC2626'}
          />
          <Text style={{ flex: 1, fontSize: 13, fontWeight: '600', color: formStatus.type === 'success' ? '#065F46' : '#991B1B' }}>
            {formStatus.text}
          </Text>
        </View>
      ) : null}

      <TouchableOpacity
        style={[styles.primaryBtn, sending && { opacity: 0.7 }]}
        disabled={sending}
        activeOpacity={0.85}
        onPress={() => handleSend(konu || formTopic)}
      >
        {sending ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Text style={styles.primaryBtnText}>{isGuide ? 'Yöneticiye Gönder →' : 'Mesajı Gönder →'}</Text>
        )}
      </TouchableOpacity>
    </View>
  );

  const phoneDigits = String(contactInfo.telefon || '').replace(/[^\d+]/g, '');
  const wpDigits = String(contactInfo.whatsapp || contactInfo.telefon || '').replace(/[^\d]/g, '');

  useEffect(() => {
    if (!visible) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (mode === 'detail') {
        setMode('about');
        setSelectedPage(null);
      } else {
        onClose && onClose();
      }
      return true;
    });
    return () => sub.remove();
  }, [visible, mode]);

  if (!visible) return null;

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 9999, backgroundColor: '#FFFFFF' }]}>
      <SafeAreaView style={styles.root}>
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => {
              if (mode === 'detail') {
                setMode('about');
                setSelectedPage(null);
              } else {
                onClose && onClose();
              }
            }}
          >
            <Ionicons name="chevron-back" size={22} color="#141518" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {mode === 'detail'
              ? selectedPage?.baslik || 'Sayfa'
              : mode === 'about'
              ? 'Hakkımızda & Bilgiler'
              : 'Destek & İletişim'}
          </Text>
          <View style={styles.backBtn} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {loading ? (
            <ActivityIndicator size="small" color={COLORS.primary} style={{ marginTop: 32 }} />
          ) : mode === 'support' ? (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{contactInfo.sirket_unvani || 'Düş Patikası'}</Text>
                <Text style={styles.cardSub}>{contactInfo.adres}</Text>

                <View style={styles.quickRow}>
                  <TouchableOpacity
                    style={styles.quickBtn}
                    onPress={() => phoneDigits && Linking.openURL(`tel:${phoneDigits}`).catch(() => {})}
                  >
                    <Ionicons name="call-outline" size={18} color={COLORS.primary} />
                    <Text style={styles.quickBtnText}>Ara</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.quickBtn}
                    onPress={() => wpDigits && Linking.openURL(`https://wa.me/${wpDigits.startsWith('90') ? wpDigits : '90' + wpDigits.replace(/^0/, '')}`).catch(() => {})}
                  >
                    <Ionicons name="logo-whatsapp" size={18} color="#15804E" />
                    <Text style={styles.quickBtnText}>WhatsApp</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.quickBtn}
                    onPress={() => contactInfo.email && Linking.openURL(`mailto:${contactInfo.email}`).catch(() => {})}
                  >
                    <Ionicons name="mail-outline" size={18} color="#141518" />
                    <Text style={styles.quickBtnText}>E-Posta</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.infoLine}>
                  <Ionicons name="call-outline" size={15} color="#64748B" />
                  <Text style={styles.infoLineText}>{contactInfo.telefon}</Text>
                </View>
                <View style={styles.infoLine}>
                  <Ionicons name="mail-outline" size={15} color="#64748B" />
                  <Text style={styles.infoLineText}>{contactInfo.email}</Text>
                </View>
              </View>

              {renderForm()}
            </>
          ) : mode === 'about' ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Kurumsal & Bilgilendirme</Text>
              <Text style={styles.cardSub}>Hakkımızda, iletişim ve yasal sözleşme sayfaları</Text>
              {pages.length === 0 ? (
                <Text style={{ fontSize: 13, color: '#64748B', paddingVertical: 12 }}>
                  Mobilde gösterilecek sayfa bulunamadı.
                </Text>
              ) : (
                pages.map((p, i) => (
                  <View key={p.id || i}>
                    {i > 0 && <View style={styles.divider} />}
                    <TouchableOpacity
                      style={styles.pageRow}
                      activeOpacity={0.7}
                      onPress={() => {
                        if (p.slug === 'iletisim' && !p.icerik) {
                          setMode('support');
                          return;
                        }
                        setSelectedPage(p);
                        if (p.slug === 'grup-talepleri') {
                          setKonu('Grup Rezervasyon Talepleri');
                        } else {
                          setKonu('');
                        }
                        setMode('detail');
                      }}
                    >
                      <View style={styles.pageIcon}>
                        <Ionicons
                          name={p.sozlesme ? 'document-text-outline' : p.form_aktif ? 'chatbubble-ellipses-outline' : 'information-circle-outline'}
                          size={18}
                          color="#141518"
                        />
                      </View>
                      <Text style={styles.pageTitle} numberOfLines={2}>{p.baslik}</Text>
                      <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>
          ) : (
            <>
              {(selectedPage?.icerik || !selectedPage?.form_aktif) ? (
                <View style={styles.card}>
                  <Text style={styles.detailTitle}>{selectedPage?.baslik}</Text>
                  <Text style={styles.detailBody}>
                    {selectedPage?.icerik || 'İçerik henüz eklenmemiş.'}
                  </Text>
                </View>
              ) : null}
              {selectedPage?.form_aktif ? renderForm(selectedPage.baslik) : null}
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      {konuModalOpen && (
        <TouchableOpacity
          style={[styles.selectBackdrop, StyleSheet.absoluteFillObject, { zIndex: 50 }]}
          activeOpacity={1}
          onPress={() => setKonuModalOpen(false)}
        >
          <View style={styles.selectSheet}>
            <View style={styles.selectSheetHeader}>
              <Text style={styles.selectSheetTitle}>Konu Seçiniz</Text>
              <TouchableOpacity onPress={() => setKonuModalOpen(false)}>
                <Ionicons name="close" size={22} color="#141518" />
              </TouchableOpacity>
            </View>
            {(isGuide ? guideTopics : customerTopics).map((opt, idx) => {
              const selected = konu === opt;
              return (
                <View key={opt}>
                  {idx > 0 && <View style={styles.divider} />}
                  <TouchableOpacity
                    style={styles.selectOption}
                    onPress={() => {
                      setKonu(opt);
                      setKonuModalOpen(false);
                    }}
                  >
                    <Text style={[styles.selectOptionText, selected && { color: COLORS.primary, fontWeight: '700' }]}>
                      {opt}
                    </Text>
                    {selected ? <Ionicons name="checkmark" size={18} color={COLORS.primary} /> : null}
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        </TouchableOpacity>
      )}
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
    borderBottomWidth: 1,
    borderBottomColor: '#E8ECF1',
    backgroundColor: '#FFFFFF',
  },
  backBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: '#141518' },
  tabRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 4 },
  tabBtn: {
    flex: 1,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: { backgroundColor: COLORS.primary },
  tabBtnText: { fontSize: 13.5, fontWeight: '600', color: '#475569' },
  tabBtnTextActive: { color: '#FFFFFF', fontWeight: '700' },
  scroll: { padding: 20, gap: 14, paddingBottom: 40 },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8ECF1',
    borderRadius: 14,
    padding: 16,
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#141518', marginBottom: 4 },
  cardSub: { fontSize: 13, color: '#64748B', marginBottom: 14, lineHeight: 18 },
  quickRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  quickBtn: {
    flex: 1,
    height: 44,
    borderRadius: 11,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickBtnText: { fontSize: 13, fontWeight: '700', color: '#141518' },
  infoLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  infoLineText: { fontSize: 13, color: '#475569', fontWeight: '500' },
  topicRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  topicChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  topicChipActive: { backgroundColor: COLORS.primary },
  topicChipText: { fontSize: 12.5, fontWeight: '600', color: '#475569' },
  topicChipTextActive: { color: '#FFFFFF' },
  input: {
    height: 46,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#141518',
    marginBottom: 10,
  },
  selectField: {
    height: 46,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectFieldText: { fontSize: 14, color: '#141518', fontWeight: '500' },
  selectBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  selectSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 28,
  },
  selectSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  selectSheetTitle: { fontSize: 16, fontWeight: '700', color: '#141518' },
  selectOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  selectOptionText: { fontSize: 14.5, color: '#141518', fontWeight: '500' },
  primaryBtn: {
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: { fontSize: 14.5, fontWeight: '700', color: '#FFFFFF' },
  pageRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  pageIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E8ECF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageTitle: { flex: 1, fontSize: 14, fontWeight: '600', color: '#141518' },
  divider: { height: 1, backgroundColor: '#F1F5F9' },
  detailTitle: { fontSize: 17, fontWeight: '800', color: '#141518', marginBottom: 10 },
  detailBody: { fontSize: 13.5, color: '#334155', lineHeight: 21 },
});
