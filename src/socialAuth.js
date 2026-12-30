import { useEffect, useState } from 'react';
import { Alert, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { api, BASE_URL } from './api';

WebBrowser.maybeCompleteAuthSession();

let NativeGoogleSignin = null;
let statusCodes = {};
let FbLoginManager = null;
let FbAccessToken = null;
if (Platform.OS !== 'web') {
  try {
    const gMod = require('@react-native-google-signin/google-signin');
    NativeGoogleSignin = gMod.GoogleSignin;
    statusCodes = gMod.statusCodes || {};
  } catch {}
  try {
    const fbMod = require('react-native-fbsdk-next');
    FbLoginManager = fbMod.LoginManager;
    FbAccessToken = fbMod.AccessToken;
  } catch {}
}

function extractTokenFromUrl(url, key) {
  if (!url) return '';
  const m = String(url).match(new RegExp('[#?&]' + key + '=([^&]+)'));
  return m ? decodeURIComponent(m[1]) : '';
}

/**
 * Google (native in-app picker) ve Facebook (native Facebook App SDK) oturum akışını yönetir.
 */
export function useSocialAuth(socialCfg, onSuccess) {
  const [socialLoading, setSocialLoading] = useState(null);

  const gEnabled = !!socialCfg?.google?.enabled;
  const gWebId = socialCfg?.google?.client_id || '';
  const gAndroidId = socialCfg?.google?.android_client_id || gWebId || 'unconfigured';
  const gIosId = socialCfg?.google?.ios_client_id || gWebId || 'unconfigured';

  const fbEnabled = !!socialCfg?.facebook?.enabled;
  const fbAppId = socialCfg?.facebook?.app_id || '';

  const [gReq, gRes, gPrompt] = Google.useAuthRequest({
    webClientId: gWebId || 'unconfigured',
    androidClientId: gAndroidId,
    iosClientId: gIosId,
  });

  useEffect(() => {
    if (Platform.OS !== 'web' && NativeGoogleSignin && gEnabled && gWebId) {
      try {
        NativeGoogleSignin.configure({
          webClientId: gWebId,
          iosClientId: gIosId !== 'unconfigured' ? gIosId : undefined,
          offlineAccess: false,
        });
      } catch {}
    }
  }, [gEnabled, gWebId, gIosId]);

  const finishBackendLogin = async (provider, tokens) => {
    setSocialLoading(provider);
    try {
      const res = await api.socialLogin({ provider, ...tokens });
      if (res?.ok && res?.token) {
        onSuccess && onSuccess(res.user, res.token);
      } else {
        Alert.alert('Giriş Başarısız', res?.error || 'Sosyal giriş doğrulanamadı.');
      }
    } catch {
      Alert.alert('Hata', 'Sunucuya bağlanılamadı.');
    } finally {
      setSocialLoading(null);
    }
  };

  useEffect(() => {
    if (!gRes || Platform.OS !== 'web') return;
    if (gRes.type === 'success') {
      const idToken = gRes.authentication?.idToken || gRes.params?.id_token || '';
      const accessToken = gRes.authentication?.accessToken || gRes.params?.access_token || '';
      finishBackendLogin('google', { id_token: idToken, access_token: accessToken });
    } else if (gRes.type === 'error') {
      Alert.alert('Google Girişi', gRes.error?.message || 'Google oturumu açılamadı.');
    }
  }, [gRes]);

  const startGoogle = async () => {
    if (!gEnabled) {
      Alert.alert('Google ile Giriş', 'Google ile giriş şu anda aktif değil.');
      return;
    }

    if (Platform.OS !== 'web' && NativeGoogleSignin) {
      if (!gWebId) {
        Alert.alert('Google ile Giriş', 'Google Web Client ID yapılandırılmamış.');
        return;
      }
      setSocialLoading('google');
      try {
        NativeGoogleSignin.configure({
          webClientId: gWebId,
          iosClientId: gIosId !== 'unconfigured' ? gIosId : undefined,
          offlineAccess: false,
        });
        await NativeGoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
        try { await NativeGoogleSignin.signOut(); } catch {}
        const userInfo = await NativeGoogleSignin.signIn();
        if (userInfo?.type === 'cancelled') {
          setSocialLoading(null);
          return;
        }
        const idToken = userInfo?.data?.idToken || userInfo?.idToken || '';
        if (!idToken) {
          setSocialLoading(null);
          Alert.alert('Google Girişi', 'Google oturum anahtarı alınamadı.');
          return;
        }
        await finishBackendLogin('google', { id_token: idToken });
      } catch (err) {
        setSocialLoading(null);
        if (err?.code === statusCodes.SIGN_IN_CANCELLED) return;
        if (err?.code === statusCodes.IN_PROGRESS) return;
        if (err?.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          Alert.alert('Google Girişi', 'Cihazda Google Play Servisleri güncel değil.');
          return;
        }
        Alert.alert('Google Girişi', err?.message || 'Google ile giriş yapılamadı.');
      }
      return;
    }

    if (!gReq) {
      Alert.alert('Google ile Giriş', 'Google oturum isteği hazırlanıyor, lütfen tekrar deneyin.');
      return;
    }
    await gPrompt();
  };

  const startFacebook = async () => {
    if (!fbEnabled || !fbAppId) {
      Alert.alert('Facebook ile Giriş', 'Facebook ile giriş şu anda aktif değil.');
      return;
    }

    if (Platform.OS !== 'web' && FbLoginManager && FbAccessToken) {
      setSocialLoading('facebook');
      try {
        try { FbLoginManager.logOut(); } catch {}
        const result = await FbLoginManager.logInWithPermissions(['public_profile', 'email']);
        if (result?.isCancelled) {
          setSocialLoading(null);
          return;
        }
        const data = await FbAccessToken.getCurrentAccessToken();
        const accessToken = data?.accessToken ? data.accessToken.toString() : '';
        if (!accessToken) {
          setSocialLoading(null);
          Alert.alert('Facebook Girişi', 'Facebook erişim anahtarı alınamadı.');
          return;
        }
        await finishBackendLogin('facebook', { access_token: accessToken });
      } catch (err) {
        setSocialLoading(null);
        Alert.alert('Facebook Girişi', err?.message || 'Facebook ile giriş yapılamadı.');
      }
      return;
    }

    setSocialLoading('facebook');
    try {
      const authUrl = `${BASE_URL}/auth/facebook?mobile=1`;
      const result = await WebBrowser.openAuthSessionAsync(authUrl, 'duspatikasi://authorize');
      if (result.type === 'success' && result.url) {
        const tok = extractTokenFromUrl(result.url, 'token');
        if (tok) {
          const prof = await api.profile(tok);
          if (prof?.ok && prof?.user) {
            setSocialLoading(null);
            onSuccess && onSuccess(prof.user, tok);
            return;
          }
        }
      }
      setSocialLoading(null);
    } catch (err) {
      setSocialLoading(null);
      Alert.alert('Facebook Girişi', err?.message || 'Facebook penceresi açılamadı.');
    }
  };

  return { socialLoading, startGoogle, startFacebook };
}
