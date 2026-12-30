import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';

const FILE_PATH = FileSystem.documentDirectory ? `${FileSystem.documentDirectory}dp_auth_store.json` : null;
let writeQueue = Promise.resolve();

async function readStore() {
  if (Platform.OS === 'web') return {};
  if (!FILE_PATH) return {};
  try {
    const info = await FileSystem.getInfoAsync(FILE_PATH);
    if (!info.exists) return {};
    const raw = await FileSystem.readAsStringAsync(FILE_PATH);
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function writeStore(data) {
  if (Platform.OS === 'web' || !FILE_PATH) return;
  try {
    await FileSystem.writeAsStringAsync(FILE_PATH, JSON.stringify(data));
  } catch {}
}

export async function getStoredItem(key) {
  if (Platform.OS === 'web') {
    try {
      const raw = typeof window !== 'undefined' && window.localStorage ? window.localStorage.getItem(key) : null;
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
  await writeQueue;
  const store = await readStore();
  return store[key] ?? null;
}

export function setStoredItem(key, value) {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (value === null || value === undefined) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, JSON.stringify(value));
      }
    } catch {}
    return Promise.resolve();
  }
  writeQueue = writeQueue.then(async () => {
    const store = await readStore();
    if (value === null || value === undefined) {
      delete store[key];
    } else {
      store[key] = value;
    }
    await writeStore(store);
  });
  return writeQueue;
}

export function removeStoredItems(keys = []) {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        keys.forEach((k) => window.localStorage.removeItem(k));
      }
    } catch {}
    return Promise.resolve();
  }
  writeQueue = writeQueue.then(async () => {
    const store = await readStore();
    keys.forEach((k) => {
      delete store[k];
    });
    await writeStore(store);
  });
  return writeQueue;
}
