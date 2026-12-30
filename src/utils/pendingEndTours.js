import { api } from '../api';
import { getStoredItem, setStoredItem } from '../storage';

const PENDING_KEY = 'dp_pending_end_tours';

export async function getPendingEndTours() {
  try {
    const list = await getStoredItem(PENDING_KEY);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function addPendingEndTour(entry) {
  if (!entry?.atama_id) return;
  const list = await getPendingEndTours();
  const filtered = list.filter((x) => Number(x.atama_id) !== Number(entry.atama_id));
  filtered.push({
    atama_id: Number(entry.atama_id),
    session_id: Number(entry.session_id || 0),
    dinleyici_sayisi: Number(entry.dinleyici_sayisi || 0),
  });
  await setStoredItem(PENDING_KEY, filtered);
}

export async function flushPendingEndTours(token) {
  const list = await getPendingEndTours();
  if (!list.length) return [];
  if (!token) return list.map((x) => Number(x.atama_id));

  const remaining = [];
  for (const item of list) {
    try {
      const res = await api.guideSessionEnd(token, {
        session_id: item.session_id || 0,
        atama_id: item.atama_id,
        dinleyici_sayisi: item.dinleyici_sayisi || 0,
        complete_tour: true,
      });
      if (!res?.ok) {
        remaining.push(item);
      }
    } catch {
      remaining.push(item);
    }
  }
  await setStoredItem(PENDING_KEY, remaining);
  return remaining.map((x) => Number(x.atama_id));
}
