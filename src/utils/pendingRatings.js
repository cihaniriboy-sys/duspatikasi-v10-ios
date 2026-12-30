import { getStoredItem, setStoredItem } from '../storage';

const KEY = 'dp_pending_ratings';

export async function addPendingRating(entry) {
  try {
    const existing = await getStoredItem(KEY);
    const list = Array.isArray(existing) ? existing : [];
    list.push({
      atama_id: Number(entry?.atama_id || 0),
      oda_kodu: String(entry?.oda_kodu || 'HOTSPOT'),
      rehber_adi: String(entry?.rehber_adi || ''),
      tur_adi: String(entry?.tur_adi || ''),
      puan: Number(entry?.puan || 5),
      yorum: String(entry?.yorum || ''),
      token: String(entry?.token || ''),
      created_at: Date.now(),
    });
    await setStoredItem(KEY, list);
  } catch {}
}

export async function flushPendingRatings(rateFn, fallbackToken = '') {
  if (typeof rateFn !== 'function') return 0;
  try {
    const existing = await getStoredItem(KEY);
    if (!Array.isArray(existing) || existing.length === 0) return 0;
    const remaining = [];
    let flushed = 0;
    for (const item of existing) {
      try {
        const res = await rateFn(item.token || fallbackToken || '', {
          atama_id: item.atama_id,
          oda_kodu: item.oda_kodu,
          rehber_adi: item.rehber_adi,
          tur_adi: item.tur_adi,
          puan: item.puan,
          yorum: item.yorum,
        });
        if (res?.ok) {
          flushed += 1;
        } else {
          remaining.push(item);
        }
      } catch {
        remaining.push(item);
      }
    }
    await setStoredItem(KEY, remaining);
    return flushed;
  } catch {
    return 0;
  }
}
