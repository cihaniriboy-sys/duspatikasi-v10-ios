import React from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  Share,
  Linking,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, TYPOGRAPHY as FONTS } from '../theme';
import { BASE_URL, LOGO_URL } from '../api';
import OfflineQrCode from './OfflineQrCode';

function getStatusBadge(durum) {
  const d = Number(durum || 0);
  if (d === 1) return { label: 'Onaylandı', bg: '#ECFDF5', fg: '#059669' };
  if (d === 2) return { label: 'İptal', bg: '#FEF2F2', fg: '#DC2626' };
  return { label: 'Beklemede', bg: '#FEF9C3', fg: '#A16207' };
}

function formatMoney(val) {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return '0,00';
  return num.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Tek tip Seyahat Voucher tam sayfa görünümü (Web / Admin voucher ile birebir veri).
 */
export default function VoucherModal({ voucher, onClose, useSafeArea = false }) {
  if (!voucher) return null;

  const bs = getStatusBadge(voucher.durum);
  const code = String(voucher.reservation_code || '');
  const cur = voucher.para_amblem || 'TRY';
  const guests = Array.isArray(voucher.misafirler) ? voucher.misafirler : [];
  const firstBinis =
    (voucher.binis_noktasi && voucher.binis_noktasi !== '-')
      ? voucher.binis_noktasi
      : (guests[0]?.binisyeri ? String(guests[0].binisyeri).replace(/^[•·\-\s]+/u, '') : '-');
  const todayStr = voucher.duzenleme_tarihi || new Date().toLocaleDateString('tr-TR');
  const tarihVeSure = [voucher.tur_tarihi || '-', voucher.tur_gun || ''].filter((x) => x && x !== '-').join(' • ') || '-';
  const kisiText = voucher.kisi_text || `${voucher.yetiskin_sayi || voucher.kisi_sayisi || guests.length || 1} Yetişkin`;
  const Wrapper = useSafeArea ? SafeAreaView : View;

  return (
    <Wrapper style={{ flex: 1, backgroundColor: '#F6F7FB' }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 14,
          paddingVertical: 10,
          backgroundColor: '#FFFFFF',
          borderBottomWidth: 1,
          borderBottomColor: '#E2E8F0',
        }}
      >
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onClose}
            style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="chevron-back" size={22} color="#141518" />
          </TouchableOpacity>

          <Text style={[{ fontSize: 16, color: '#141518' }, FONTS.bold]}>Seyahat Voucher</Text>

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => {
              const text = `Düş Patikası Turizm - Seyahat Voucher\nKod: #${code}\nTur: ${voucher.tur_adi || '-'}\nTarih: ${voucher.tur_tarihi || '-'}\nKatılımcı: ${voucher.kisi_sayisi || 1} Kişi\nTutar: ${voucher.toplamtutar} ${cur}\nDurum: ${bs.label}`;
              Share.share({ message: text }).catch(() => {});
            }}
            style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="share-outline" size={20} color="#141518" />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 14, paddingBottom: 48 }}
          showsVerticalScrollIndicator
          nestedScrollEnabled
          bounces
        >
          <View style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 16, overflow: 'hidden' }}>
            {/* 1. Üst Acente & QR Başlık */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <View style={{ height: 34, justifyContent: 'center', overflow: 'hidden', alignSelf: 'flex-start', marginBottom: 4 }}>
                  <Image source={{ uri: LOGO_URL }} style={{ width: 145, height: 66, resizeMode: 'contain', marginLeft: -2 }} />
                </View>
                <Text style={[{ fontSize: 10.5, color: '#475569', lineHeight: 15 }, FONTS.medium]}>
                  DÜŞ PATİKASI TURİZM SEYAHAT ACENTASI{'\n'}info@duspatikasi.com · 0 212 975 08 75
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <View style={{ backgroundColor: bs.bg, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 3 }}>
                  <Text style={[{ fontSize: 11, color: bs.fg }, FONTS.bold]}>{bs.label}</Text>
                </View>
                <View style={{ padding: 4, borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 8, backgroundColor: '#FFFFFF' }}>
                  <OfflineQrCode value={`${BASE_URL}/rezervasyon/voucher?code=${encodeURIComponent(code)}`} size={58} />
                </View>
              </View>
            </View>

            {/* 2. Koyu Başlık Şeridi */}
            <View style={{ backgroundColor: '#1E293B', paddingHorizontal: 14, paddingVertical: 11, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={[{ fontSize: 11.5, color: '#FFFFFF', letterSpacing: 0.5 }, FONTS.bold]}>
                  TUR REZERVASYON BELGESİ / VOUCHER
                </Text>
                <Text style={[{ fontSize: 10.5, color: '#CBD5E1', marginTop: 2 }, FONTS.regular]}>
                  Düzenleme Tarihi: {todayStr}
                </Text>
              </View>
              <Text style={[{ fontSize: 12.5, color: '#F8FAFC' }, FONTS.bold]}>
                #{code}
              </Text>
            </View>

            {/* 3. Tur ve Operasyon Bilgileri */}
            <View style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}>
              <Text style={[{ fontSize: 11, color: '#D1000E', letterSpacing: 0.6, marginBottom: 8 }, FONTS.bold]}>
                TUR VE OPERASYON BİLGİLERİ
              </Text>
              <Text style={[{ fontSize: 14.5, color: '#0F172A', lineHeight: 20, marginBottom: 10 }, FONTS.bold]}>
                {voucher.tur_adi || `Tur #${voucher.tur_id || ''}`}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#E2E8F0' }}>
                {[
                  ['Tur Tarihi / Süre', tarihVeSure],
                  ['Konaklama / Otel', voucher.otel_adi || '-'],
                  ['Ulaşım', voucher.tur_ulasim || '-'],
                  ['Biniş Noktası', firstBinis || '-'],
                ].map(([lbl, val]) => (
                  <View key={lbl} style={{ width: '47%' }}>
                    <Text style={[{ fontSize: 10.5, color: '#64748B' }, FONTS.medium]}>{lbl}</Text>
                    <Text style={[{ fontSize: 12.5, color: '#0F172A', marginTop: 1 }, FONTS.bold]} numberOfLines={2}>{val}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* 4. Rezervasyon & Ödeme Özeti */}
            <View style={{ padding: 14, gap: 7, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}>
              <Text style={[{ fontSize: 11, color: '#D1000E', letterSpacing: 0.6, marginBottom: 2 }, FONTS.bold]}>
                REZERVASYON VE ÖDEME BİLGİLERİ
              </Text>
              {[
                ['Müşteri Adı Soyadı', voucher.adsoyad || '-'],
                ['Kişi Sayısı', kisiText],
                ['Telefon', voucher.telefon || '-'],
                ...(voucher.email ? [['E-Posta', voucher.email]] : []),
                ['Ödeme Yöntemi', voucher.payment_gateway || '-'],
                ...(voucher.adres && voucher.adres !== '-' ? [['Adres / Şehir', voucher.adres]] : []),
                ...(Number(voucher.kupon_indirim || 0) > 0
                  ? [[`Kupon İndirimi (${voucher.kupon_kodu || 'İndirim'})`, `-${formatMoney(voucher.kupon_indirim)} ${cur}`]]
                  : []),
                ...(Number(voucher.kullanilan_puan || 0) > 0 || Number(voucher.puan_indirim || 0) > 0
                  ? [[`Düş Puan İndirimi (${voucher.kullanilan_puan || 0} Puan)`, `-${formatMoney(voucher.puan_indirim || voucher.kullanilan_puan || 0)} ${cur}`]]
                  : []),
                ['Toplam Tutar', `${formatMoney(voucher.toplamtutar)} ${cur}`],
              ].map(([k, v]) => (
                <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 2 }}>
                  <Text style={[{ fontSize: 12.5, color: '#64748B' }, FONTS.medium]}>{k}</Text>
                  <Text
                    style={[
                      {
                        fontSize: k === 'Toplam Tutar' ? 14 : 12.5,
                        color: k === 'Toplam Tutar' ? '#16A34A' : '#0F172A',
                        textAlign: 'right',
                        flex: 1,
                      },
                      FONTS.bold,
                    ]}
                  >
                    {v}
                  </Text>
                </View>
              ))}
            </View>

            {/* 5. Katılımcılar */}
            {guests.length > 0 ? (
              <View style={{ padding: 14, gap: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}>
                <Text style={[{ fontSize: 11, color: '#D1000E', letterSpacing: 0.6, marginBottom: 2 }, FONTS.bold]}>KATILIMCI BİLGİLERİ</Text>
                {guests.map((m, mi) => (
                  <View key={mi} style={{ backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, padding: 10, gap: 4 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={[{ fontSize: 13, color: '#0F172A', flex: 1 }, FONTS.bold]}>
                        {mi + 1}. {m.adsoyad || [m.ad, m.soyad].filter(Boolean).join(' ') || 'Katılımcı'}
                      </Text>
                      <View style={{ backgroundColor: '#FFF1F2', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}>
                        <Text style={[{ fontSize: 11, color: COLORS.primary }, FONTS.bold]}>
                          {m.oda ? `${m.oda}. Oda · ` : ''}{m.tip || 'Yetişkin'}
                        </Text>
                      </View>
                    </View>
                    {(m.cinsiyet || m.tc || m.dogumtarihi || m.dogum || m.telefon || m.binisyeri) ? (
                      <Text style={[{ fontSize: 11.5, color: '#475569', lineHeight: 17 }, FONTS.regular]}>
                        {[
                          m.cinsiyet ? `Cinsiyet: ${m.cinsiyet}` : '',
                          (m.dogumtarihi || m.dogum) ? `Doğum: ${m.dogumtarihi || m.dogum}` : '',
                          m.tc ? `T.C.: ${m.tc}` : '',
                          m.telefon ? `Tel: ${m.telefon}` : '',
                          m.binisyeri ? `Biniş: ${String(m.binisyeri).replace(/^[•\s]+/, '')}` : '',
                        ].filter(Boolean).join(' · ')}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}

            {/* 6. Fatura Bilgileri */}
            {(voucher.fatura_farkli || voucher.fatura_unvan || voucher.fatura_vergi_no) ? (
              <View style={{ padding: 14, gap: 6, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}>
                <Text style={[{ fontSize: 11, color: '#D1000E', letterSpacing: 0.6, marginBottom: 2 }, FONTS.bold]}>FATURA BİLGİLERİ</Text>
                {[
                  ['Ünvan / Firma', voucher.fatura_unvan || '-'],
                  ['Vergi Dairesi', voucher.fatura_vergi_dairesi || '-'],
                  ['Vergi / TC No', voucher.fatura_vergi_no || '-'],
                  ['Fatura Adresi', voucher.fatura_adres || '-'],
                ].map(([fk, fv]) => (
                  <View key={fk} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                    <Text style={[{ fontSize: 12, color: '#64748B' }, FONTS.medium]}>{fk}</Text>
                    <Text style={[{ fontSize: 12, color: '#0F172A', textAlign: 'right', flex: 1 }, FONTS.bold]}>{fv}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {/* 7. Rezervasyon Notu */}
            {voucher.notlar ? (
              <View style={{ padding: 14, gap: 4, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}>
                <Text style={[{ fontSize: 11, color: '#D1000E', letterSpacing: 0.6 }, FONTS.bold]}>REZERVASYON NOTU</Text>
                <Text style={[{ fontSize: 12.5, color: '#0F172A', lineHeight: 18 }, FONTS.regular]}>{voucher.notlar}</Text>
              </View>
            ) : null}

            {/* 8. Önemli Bilgiler & Notlar */}
            <View style={{ padding: 14, backgroundColor: '#F8FAFC', gap: 6 }}>
              <Text style={[{ fontSize: 11, color: '#D1000E', letterSpacing: 0.6 }, FONTS.bold]}>ÖNEMLİ BİLGİLER &amp; NOTLAR</Text>
              <Text style={[{ fontSize: 11.5, color: '#475569', lineHeight: 18 }, FONTS.regular]}>
                {voucher.voucher_notlari ||
                  '• Tur tarihinden en az 3 gün önce rehber, otel ve buluşma saati detayları SMS ve E-Posta ile iletilecektir.\n• Yurt dışı turlarda pasaport geçerlilik süresinin tur dönüş tarihinden itibaren en az 6 ay olması gerekmektedir.\n• İletişim & Operasyon Destek: 0 212 975 08 75 • info@duspatikasi.com'}
              </Text>
            </View>

            {/* 9. Alt Footer + Yazdır / PDF */}
            <View style={{ padding: 14, borderTopWidth: 1, borderTopColor: '#E2E8F0', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <Text style={[{ fontSize: 11, color: '#64748B', flex: 1 }, FONTS.medium]}>
                Elektronik Olarak Onaylanmıştır · İyi Yolculuklar Dileriz
              </Text>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  const url = `${BASE_URL}/rezervasyon/voucher?code=${encodeURIComponent(code)}`;
                  Linking.openURL(url).catch(() => Alert.alert('Hata', 'Tarayıcı açılamadı.'));
                }}
                style={{ backgroundColor: '#0F172A', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}
              >
                <Ionicons name="print-outline" size={14} color="#FFFFFF" />
                <Text style={[{ fontSize: 11.5, color: '#FFFFFF' }, FONTS.bold]}>Yazdır / PDF</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
    </Wrapper>
  );
}
