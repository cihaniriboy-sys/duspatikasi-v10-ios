import { Platform } from 'react-native';

const API_URLS = {
  local: 'http://192.168.0.25/duspatikasi_mvc',
  test: 'https://test.duspatikasi.com',
  prod: 'https://duspatikasi.com',
};
const ACTIVE_ENV = 'test'; // 'local' | 'test' | 'prod'

export const BASE_URL = Platform.OS === 'web'
  ? 'http://localhost/duspatikasi_mvc'
  : API_URLS[ACTIVE_ENV];

export const LOGO_URL = `${BASE_URL}/public/uploads/logo/mobil_logo.png`;
export const BRAND_LOGO_URL = `${BASE_URL}/public/uploads/logo/logo.png`;
export const DEFAULT_TOUR_IMAGE = `${BASE_URL}/public/uploads/kategori-icerik/istanbul-unesco.jpg`;

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.method && options.method !== 'GET') {
    headers['Content-Type'] = 'application/json';
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutMs = options.timeoutMs || 15000;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      ...options,
      headers,
      ...(controller ? { signal: controller.signal } : {}),
    });
    const raw = await res.text();
    try {
      return JSON.parse(raw);
    } catch {
      return { ok: false, error: `Sunucu yanıtı okunamadı (${res.status})` };
    }
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return { ok: false, error: 'Bağlantı zaman aşımına uğradı. Lütfen tekrar deneyin.' };
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const api = {
  home: () => request('/api/home'),
  categories: () => request('/api/categories'),
  tours: (params = '') => request(`/api/tours${params ? `?${params}` : ''}`),
  tourDetail: (id) => request(`/api/tours/detail?id=${id}`),
  tourComments: (turId) => request(`/api/tours/comments?tur_id=${turId}`),
  addTourComment: (payload, token = '') =>
    request('/api/tours/comment', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  login: (email, password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  logout: (token = '') =>
    request('/api/auth/logout', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  register: (payload) =>
    request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  verifySms: (email, code) =>
    request('/api/auth/verify-sms', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    }),
  forgotPassword: (email) =>
    request('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  contracts: () => request('/api/auth/contracts'),
  queryReservation: (code) => request(`/api/reservation/query?code=${encodeURIComponent(code)}`),
  guideRegister: (payload) =>
    request('/api/guide/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  guideDashboard: (token, email = '') =>
    request(`/api/guide/dashboard${email ? `?email=${encodeURIComponent(email)}` : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  guideSessions: (token, email = '') =>
    request(`/api/guide/sessions${email ? `?email=${encodeURIComponent(email)}` : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  guideParticipants: (token, email = '', turId = 0, atamaId = 0) => {
    const qs = [];
    if (email) qs.push(`email=${encodeURIComponent(email)}`);
    if (turId > 0) qs.push(`tur_id=${turId}`);
    if (atamaId > 0) qs.push(`atama_id=${atamaId}`);
    return request(`/api/guide/participants${qs.length ? `?${qs.join('&')}` : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  },
  guideSessionStart: (token, payload) =>
    request('/api/guide/session-start', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  guideSessionEnd: (token, payload) =>
    request('/api/guide/session-end', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  roomJoin: (code, token = '') =>
    request('/api/guide/room-join', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify({ code }),
    }),
  roomLeave: (oda_kodu) =>
    request('/api/guide/room-leave', {
      method: 'POST',
      body: JSON.stringify({ oda_kodu }),
    }),
  roomStatus: (code, token = '') =>
    request(`/api/guide/room-status?code=${encodeURIComponent(code)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  appVersion: () => request('/api/app-version'),
  reservationRequest: (token, payload) =>
    request('/api/member/reservation-request', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  nearbyRooms: (token = '') =>
    request('/api/guide/nearby-rooms', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  grantSpeak: (token, payload) =>
    request('/api/guide/grant-speak', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  rateGuide: (token, payload) =>
    request('/api/guide/rate-guide', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  uploadChatImage: async (token, fileOrBase64) => {
    if (fileOrBase64 && typeof fileOrBase64 === 'object' && fileOrBase64.uri) {
      const formData = new FormData();
      formData.append('image', {
        uri: fileOrBase64.uri,
        name: fileOrBase64.name || 'chat.jpg',
        type: fileOrBase64.type || 'image/jpeg',
      });
      const res = await fetch(`${BASE_URL}/api/guide/chat-image`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const raw = await res.text();
      try {
        return JSON.parse(raw);
      } catch {
        return { ok: false, error: `Sunucu yanıtı okunamadı (${res.status})` };
      }
    }
    return request('/api/guide/chat-image', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify({ image_base64: fileOrBase64 }),
    });
  },
  uploadChatAudio: (token, audio_base64) =>
    request('/api/guide/chat-audio', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify({ audio_base64 }),
    }),
  socialConfig: () => request('/api/auth/social-config'),
  socialLogin: (payload) =>
    request('/api/auth/social-login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  pushConfig: () => request('/api/push/config'),
  pushRegister: (token = '', payload) =>
    request('/api/push/register', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  pushPreferences: (token = '', expoToken = '') =>
    request(`/api/push/preferences${expoToken ? `?expo_token=${encodeURIComponent(expoToken)}` : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  updatePushPreferences: (token = '', payload = {}) =>
    request('/api/push/preferences', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  registerGuideDevice: (token = '', payload) =>
    request('/api/guide/register-device', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  updateGuideProfile: (token = '', payload) =>
    request('/api/guide/profile-update', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  guideNotifications: (token = '') =>
    request('/api/guide/notifications', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  guideNotificationsRead: (token = '') =>
    request('/api/guide/notifications-read', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  memberReservations: (token = '') =>
    request('/api/auth/reservations', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  memberProfile: (token = '') =>
    request('/api/member/profile', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  memberPoints: (token = '') =>
    request('/api/auth/points', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  memberFavorites: (token = '') =>
    request('/api/auth/favorites', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  toggleFavorite: (token = '', turId) =>
    request('/api/auth/favorite-toggle', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify({ tur_id: turId }),
    }),
  memberPayments: (token = '') =>
    request('/api/auth/payments', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  updateMemberProfile: (token = '', payload) =>
    request('/api/auth/profile-update', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  pages: () => request('/api/pages'),
  sendContact: (payload) =>
    request('/api/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  trackPushClick: (campaignId) =>
    request('/api/push/click', {
      method: 'POST',
      body: JSON.stringify({ campaign_id: campaignId }),
    }),
};
