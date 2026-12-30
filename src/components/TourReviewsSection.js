import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme';
import { api } from '../api';

export default function TourReviewsSection({ tourId, reviews = [], user }) {
  const defaultName = user
    ? (`${user.ad || ''} ${user.soyad || ''}`.trim() || user.adsoyad || user.name || '')
    : '';
  const defaultEmail = user?.email ? String(user.email) : '';

  const [adsoyad, setAdsoyad] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [puan, setPuan] = useState(5);
  const [baslik, setBaslik] = useState('');
  const [yorum, setYorum] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    if (defaultName && !adsoyad) setAdsoyad(defaultName);
    if (defaultEmail && !email) setEmail(defaultEmail);
  }, [defaultName, defaultEmail]);

  const handleSubmit = async () => {
    if (submitting) return;
    setFeedback({ type: '', text: '' });

    const adVal = adsoyad.trim();
    const mailVal = email.trim();
    const baslikVal = baslik.trim();
    const yorumVal = yorum.trim();
    const wordCount = yorumVal.split(/\s+/).filter(Boolean).length;

    if (adVal.length < 3 || !/[a-zA-ZçğıöşüÇĞİÖŞÜ]/.test(adVal)) {
      setFeedback({ type: 'error', text: 'Lütfen geçerli bir Ad Soyad giriniz (en az 3 karakter).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mailVal)) {
      setFeedback({ type: 'error', text: 'Lütfen geçerli bir e-posta adresi giriniz.' });
      return;
    }
    if (baslikVal.length < 3) {
      setFeedback({ type: 'error', text: 'Lütfen en az 3 karakterlik bir yorum başlığı giriniz.' });
      return;
    }
    if (yorumVal.length < 15 || wordCount < 2) {
      setFeedback({
        type: 'error',
        text: 'Lütfen en az 15 karakter ve en az 2 kelimeden oluşan anlamlı bir yorum yazınız.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const token = user?.token || user?.hash || '';
      const res = await api.addTourComment(
        {
          tur_id: tourId,
          user_id: user?.id || 0,
          adsoyad: adVal,
          email: mailVal,
          baslik: baslikVal,
          yorum: yorumVal,
          puan,
        },
        token
      );
      if (res?.ok) {
        setFeedback({
          type: 'ok',
          text: res.message || 'Yorumunuz alındı. Admin onayından sonra yayınlanacaktır.',
        });
        setBaslik('');
        setYorum('');
        setPuan(5);
      } else {
        setFeedback({ type: 'error', text: res?.error || 'Yorum gönderilemedi.' });
      }
    } catch (e) {
      setFeedback({ type: 'error', text: 'Bağlantı hatası oluştu. Lütfen tekrar deneyin.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Misafir Yorumları</Text>

      {Array.isArray(reviews) && reviews.length > 0 ? (
        <View style={{ gap: 10, marginBottom: 18 }}>
          {reviews.map((item, idx) => {
            const stars = Math.max(1, Math.min(5, Number(item.puan || 5)));
            return (
              <View key={item.id || idx} style={styles.reviewBox}>
                <View style={styles.reviewHeader}>
                  <Text style={styles.reviewAuthor}>{item.adsoyad || 'Misafir'}</Text>
                  <View style={styles.starRow}>
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Ionicons
                        key={s}
                        name={s <= stars ? 'star' : 'star-outline'}
                        size={13}
                        color="#F59E0B"
                      />
                    ))}
                  </View>
                </View>
                {!!item.baslik && <Text style={styles.reviewHeading}>{item.baslik}</Text>}
                <Text style={styles.reviewBody}>{item.yorum}</Text>
                {!!item.cevap && (
                  <View style={styles.replyBox}>
                    <Text style={styles.replyTitle}>Düş Patikası Yanıtı</Text>
                    <Text style={styles.replyBody}>{item.cevap}</Text>
                  </View>
                )}
                {!!item.tarih && <Text style={styles.reviewDate}>{item.tarih}</Text>}
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={styles.emptyText}>
          Henüz onaylanmış yorum bulunmuyor. İlk yorumu siz yazın!
        </Text>
      )}

      <Text style={styles.formTitle}>Yorum Yaz</Text>

      <Text style={styles.label}>
        Adınız Soyadınız <Text style={styles.req}>*</Text>
      </Text>
      <TextInput
        style={styles.input}
        value={adsoyad}
        onChangeText={setAdsoyad}
        placeholder="Adınız Soyadınız"
        placeholderTextColor="#94A3B8"
      />

      <Text style={styles.label}>
        E-posta Adresiniz <Text style={styles.req}>*</Text>
      </Text>
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        placeholder="ornek@eposta.com"
        placeholderTextColor="#94A3B8"
        keyboardType="email-address"
        autoCapitalize="none"
      />

      <Text style={styles.label}>Değerlendirme</Text>
      <View style={styles.ratingSelectRow}>
        {[5, 4, 3, 2, 1].map((s) => {
          const active = puan === s;
          return (
            <TouchableOpacity
              key={s}
              style={[styles.ratingChip, active && styles.ratingChipActive]}
              onPress={() => setPuan(s)}
            >
              <Ionicons name="star" size={13} color={active ? '#FFFFFF' : '#F59E0B'} />
              <Text style={[styles.ratingChipText, active && styles.ratingChipTextActive]}>
                {s}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.label}>
        Yorum Başlığı <Text style={styles.req}>*</Text>
      </Text>
      <TextInput
        style={styles.input}
        value={baslik}
        onChangeText={setBaslik}
        placeholder="Yorumunuz için kısa bir başlık"
        placeholderTextColor="#94A3B8"
      />

      <Text style={styles.label}>
        Yorumunuz <Text style={styles.req}>*</Text>
      </Text>
      <TextInput
        style={[styles.input, styles.textArea]}
        value={yorum}
        onChangeText={setYorum}
        placeholder="Tur hakkındaki deneyiminizi paylaşın (en az 15 karakter)..."
        placeholderTextColor="#94A3B8"
        multiline
        textAlignVertical="top"
      />

      {!!feedback.text && (
        <Text
          style={[
            styles.feedbackText,
            feedback.type === 'ok' ? styles.feedbackOk : styles.feedbackErr,
          ]}
        >
          {feedback.text}
        </Text>
      )}

      <TouchableOpacity
        style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
        onPress={handleSubmit}
        disabled={submitting}
      >
        {submitting ? (
          <View style={styles.submitRow}>
            <ActivityIndicator size="small" color="#FFFFFF" />
            <Text style={styles.submitBtnText}>Gönderiliyor...</Text>
          </View>
        ) : (
          <Text style={styles.submitBtnText}>Yorum Gönder</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 16,
  },
  reviewBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  reviewAuthor: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  starRow: {
    flexDirection: 'row',
    gap: 2,
  },
  reviewHeading: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 3,
  },
  reviewBody: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
  },
  replyBox: {
    marginTop: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderLeftWidth: 3,
    borderLeftColor: '#C8102E',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  replyTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#C8102E',
    marginBottom: 2,
  },
  replyBody: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 18,
  },
  reviewDate: {
    marginTop: 6,
    fontSize: 11,
    color: '#94A3B8',
  },
  formTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 5,
    marginTop: 8,
  },
  req: {
    color: '#DC2626',
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
  },
  textArea: {
    minHeight: 90,
  },
  ratingSelectRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  ratingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  ratingChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  ratingChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  ratingChipTextActive: {
    color: '#FFFFFF',
  },
  feedbackText: {
    marginTop: 10,
    fontSize: 12.5,
    fontWeight: '600',
  },
  feedbackOk: {
    color: '#15803D',
  },
  feedbackErr: {
    color: '#DC2626',
  },
  submitBtn: {
    marginTop: 14,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
