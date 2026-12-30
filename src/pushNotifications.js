import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { api } from './api';
import { setStoredItem } from './storage';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function registerForPushNotificationsAsync(userToken = '') {
  if (Platform.OS === 'web' || !Device.isDevice) return null;

  try {
    const cfg = await api.pushConfig().catch(() => null);
    if (!cfg?.ok || !cfg?.enabled) {
      return null;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Düş Patikası Bildirimleri',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#C81E32',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ||
      Constants?.easConfig?.projectId;

    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const expoToken = tokenRes?.data;
    if (expoToken) {
      await setStoredItem('dp_expo_push_token', expoToken).catch(() => {});
      await api.pushRegister(userToken, {
        expo_token: expoToken,
        platform: Platform.OS,
      }).catch(() => {});
    }
    return expoToken || null;
  } catch {
    return null;
  }
}

export async function isPushPermissionGranted() {
  if (Platform.OS === 'web') return true;
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted';
  } catch {
    return true;
  }
}

export function subscribeNotificationResponses(onTap) {
  if (Platform.OS === 'web' || typeof onTap !== 'function') return () => {};
  let sub = null;
  try {
    Notifications.getLastNotificationResponseAsync?.()
      .then((last) => {
        const data = last?.notification?.request?.content?.data;
        if (data && typeof data === 'object') onTap(data);
      })
      .catch(() => {});
    sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const data = resp?.notification?.request?.content?.data;
      if (data && typeof data === 'object') onTap(data);
    });
  } catch {}
  return () => {
    try {
      sub?.remove?.();
    } catch {}
  };
}
