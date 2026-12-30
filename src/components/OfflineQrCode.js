import React, { useMemo } from 'react';
import { View } from 'react-native';
import qrcode from 'qrcode-generator';

export default function OfflineQrCode({ value, size = 156, color = '#141518', bg = '#FFFFFF' }) {
  const matrix = useMemo(() => {
    try {
      const qr = qrcode(0, 'M');
      qr.addData(String(value || ''));
      qr.make();
      const count = qr.getModuleCount();
      const rows = [];
      for (let r = 0; r < count; r++) {
        const cols = [];
        for (let c = 0; c < count; c++) {
          cols.push(qr.isDark(r, c));
        }
        rows.push(cols);
      }
      return { count, rows };
    } catch {
      return { count: 0, rows: [] };
    }
  }, [value]);

  if (!matrix.count) return null;
  const cell = Math.floor(size / matrix.count);
  const actualSize = cell * matrix.count;

  return (
    <View
      style={{
        width: actualSize + 16,
        height: actualSize + 16,
        padding: 8,
        backgroundColor: bg,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E8ECF1',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={{ width: actualSize, height: actualSize }}>
        {matrix.rows.map((cols, rIdx) => (
          <View key={rIdx} style={{ flexDirection: 'row', height: cell }}>
            {cols.map((dark, cIdx) => (
              <View
                key={cIdx}
                style={{
                  width: cell,
                  height: cell,
                  backgroundColor: dark ? color : bg,
                }}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}
