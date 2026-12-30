import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme';
import { api, LOGO_URL } from '../api';
import { useSocialAuth } from '../socialAuth';

export default function WelcomeScreen({ onExplore, onJoinLive, onGuideLogin, onAuth, onSocialSuccess }) {
  const [socialCfg, setSocialCfg] = useState({ facebook: { enabled: false }, google: { enabled: false } });
  const { socialLoading, startGoogle, startFacebook } = useSocialAuth(socialCfg, onSocialSuccess);

  useEffect(() => {
    api.socialConfig().then((res) => {
      if (res?.ok) setSocialCfg(res);
    }).catch(() => {});
  }, []);
  return (
    <View style={styles.container}>
      <View style={styles.top}>
        <Image source={{ uri: LOGO_URL }} style={styles.logo} />
        <Text style={styles.headline}>Turları keşfedin,{'\n'}yolculuğa başlayın.</Text>
        <Text style={styles.subhead}>
          Rotaları inceleyin veya tur sırasında{'\n'}rehberinize bağlanın.
        </Text>
      </View>

      <View style={styles.bottom}>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#F1F5F9', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 }}>
            <Ionicons name="map-outline" size={14} color={COLORS.primary} />
            <Text style={{ fontSize: 12, fontWeight: '600', color: COLORS.text }}>100+ Kültür Rotası</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#F1F5F9', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 }}>
            <Ionicons name="mic-outline" size={14} color={COLORS.primary} />
            <Text style={{ fontSize: 12, fontWeight: '600', color: COLORS.text }}>Canlı Ses Yayını</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.primaryBtn} onPress={onExplore} activeOpacity={0.85}>
          <Text style={styles.primaryBtnText}>Turları Keşfet →</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.secondaryBtn} onPress={onJoinLive} activeOpacity={0.85}>
          <Ionicons name="headset-outline" size={18} color={COLORS.text} />
          <Text style={styles.secondaryBtnText}>Canlı Rehbere Katıl</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.guideLink} onPress={onGuideLogin}>
          <Ionicons name="mic-outline" size={15} color={COLORS.textMuted} />
          <Text style={styles.guideLinkMuted}>
            Tur rehberi misiniz ? <Text style={styles.guideLinkBold}>Giriş yapın</Text>
          </Text>
        </TouchableOpacity>

        {(socialCfg?.google?.enabled || socialCfg?.facebook?.enabled) && (
          <>
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>veya</Text>
              <View style={styles.dividerLine} />
            </View>

            <View style={styles.socialRow}>
              {socialCfg?.google?.enabled && (
                <TouchableOpacity
                  style={[styles.socialBtn, socialLoading === 'google' && { opacity: 0.7 }]}
                  disabled={!!socialLoading}
                  onPress={startGoogle}
                >
                  {socialLoading === 'google' ? (
                    <ActivityIndicator size="small" color="#EA4335" />
                  ) : (
                    <Ionicons name="logo-google" size={17} color="#EA4335" />
                  )}
                  <Text style={styles.socialText}>Google</Text>
                </TouchableOpacity>
              )}
              {socialCfg?.facebook?.enabled && (
                <TouchableOpacity
                  style={[styles.socialBtn, socialLoading === 'facebook' && { opacity: 0.7 }]}
                  disabled={!!socialLoading}
                  onPress={startFacebook}
                >
                  {socialLoading === 'facebook' ? (
                    <ActivityIndicator size="small" color="#1877F2" />
                  ) : (
                    <Ionicons name="logo-facebook" size={17} color="#1877F2" />
                  )}
                  <Text style={styles.socialText}>Facebook</Text>
                </TouchableOpacity>
              )}
            </View>
          </>
        )}

        <TouchableOpacity style={[styles.emailLink, { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }]} onPress={onAuth}>
          <Ionicons name="mail-outline" size={16} color={COLORS.text} />
          <Text style={styles.emailText}>E-Posta ile devam et</Text>
        </TouchableOpacity>

        <Text style={styles.legal}>
          Devam ederek Kullanım Koşulları ve KVKK metnini kabul edersiniz.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 28,
    justifyContent: 'flex-start',
  },
  top: { marginBottom: 56 },
  logo: { width: 245, height: 64, resizeMode: 'contain', alignSelf: 'center', marginLeft: 0, marginBottom: 32 },
  headline: {
    fontSize: 30,
    fontWeight: '800',
    color: COLORS.text,
    lineHeight: 36,
    letterSpacing: -0.6,
    marginBottom: 12,
    textAlign: 'center',
  },
  subhead: {
    fontSize: 15,
    color: COLORS.textMuted,
    lineHeight: 22,
    textAlign: 'center',
  },
  bottom: { width: '100%' },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '700' },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F1F5F9',
    height: 52,
    borderRadius: 14,
    marginBottom: 16,
  },
  secondaryBtnText: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  guideLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 18,
  },
  guideLinkMuted: { fontSize: 13, color: COLORS.textMuted },
  guideLinkBold: { color: COLORS.text, fontWeight: '700' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#E2E8F0' },
  dividerText: { fontSize: 12, color: COLORS.textMuted },
  socialRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  socialBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  socialText: { fontSize: 13.5, fontWeight: '700', color: COLORS.text },
  emailLink: { alignItems: 'center', paddingVertical: 8, marginBottom: 6 },
  emailText: { fontSize: 13.5, fontWeight: '600', color: COLORS.text },
  legal: { fontSize: 11, color: COLORS.textMuted, textAlign: 'center' },
});
