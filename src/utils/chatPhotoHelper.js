import { Alert, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../api';

export async function pickAndUploadChatPhoto(token, onDone, setBusy) {
  if (Platform.OS === 'web') {
    Alert.alert('Fotoğraf Paylaşımı', 'Kamera/galeri fotoğraf paylaşımı mobil uygulamada kullanılabilir.');
    return;
  }

  const runPicker = async (useCamera) => {
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm?.granted) {
        Alert.alert('İzin Gerekli', 'Fotoğraf göndermek için kamera/galeri izni vermelisiniz.');
        return;
      }
      const res = useCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 1,
            base64: false,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 1,
            base64: false,
          });
      if (res?.canceled || !res?.assets?.[0]?.uri) return;
      if (setBusy) setBusy(true);
      const asset = res.assets[0];
      const up = await api.uploadChatImage(token, {
        uri: asset.uri,
        name: asset.fileName || 'chat.jpg',
        type: asset.mimeType || 'image/jpeg',
      });
      if (up?.ok && up.url) {
        await onDone(up.url);
      } else {
        Alert.alert('Hata', up?.error || 'Fotoğraf yüklenemedi.');
      }
    } catch (err) {
      Alert.alert('Hata', err?.message ? `Fotoğraf gönderilemedi: ${err.message}` : 'Fotoğraf gönderilirken bir sorun oluştu.');
    } finally {
      if (setBusy) setBusy(false);
    }
  };

  Alert.alert('Fotoğraf Gönder', 'Fotoğrafı nasıl seçmek istersiniz?', [
    { text: 'Kamera ile Çek', onPress: () => runPicker(true) },
    { text: 'Galeriden Seç', onPress: () => runPicker(false) },
    { text: 'Vazgeç', style: 'cancel' },
  ]);
}
