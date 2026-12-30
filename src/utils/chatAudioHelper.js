import { Platform } from 'react-native';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import { api } from '../api';

export async function startVoiceRecording() {
  if (Platform.OS === 'web') return null;
  const perm = await Audio.requestPermissionsAsync();
  if (!perm?.granted) return null;
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: true,
    playsInSilentModeIOS: true,
  });
  const { recording } = await Audio.Recording.createAsync(
    Audio.RecordingOptionsPresets.HIGH_QUALITY
  );
  return recording;
}

export async function stopAndUploadVoiceRecording(recording, token) {
  if (!recording) return null;
  try {
    await recording.stopAndUnloadAsync();
    const uri = recording.getURI();
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
    });
    if (!uri) return null;
    const b64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    if (!b64) return null;
    const up = await api.uploadChatAudio(token, b64);
    if (up?.ok && up.url) return up.url;
    return null;
  } catch {
    return null;
  }
}
