import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme';

function formatCompactDates(dates) {
  const list = (Array.isArray(dates) ? dates : [])
    .slice(0, 3)
    .map((d) => String(d || '').trim())
    .filter(Boolean);
  if (list.length === 0) return '';
  if (list.length === 1) return list[0];

  // Tüm tarihler aynı yıldaysa yılı sadece en sonda göster: "25 Ocak · 06 Mart · 14 Mayıs 2027"
  const years = list.map((s) => (s.match(/\b(20\d{2})\b/) || [])[1] || '');
  const allSameYear = years[0] && years.every((y) => y === years[0]);
  if (allSameYear) {
    const noYear = list.map((s) => s.replace(/\s*\b20\d{2}\b/, '').trim());
    return `${noYear.join(' · ')} ${years[0]}`;
  }
  return list.join(' · ');
}

export default function TourDatePills({ dates }) {
  const text = formatCompactDates(dates);
  if (!text) return null;
  return (
    <View style={styles.row}>
      <Ionicons name="calendar-outline" size={11.5} color={COLORS.primary} />
      <Text style={styles.text} numberOfLines={1} ellipsizeMode="tail">
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 5,
  },
  text: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
});
