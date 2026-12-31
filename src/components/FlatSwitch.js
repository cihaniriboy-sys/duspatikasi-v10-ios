import React, { useEffect, useRef } from 'react';
import { TouchableOpacity, Animated, StyleSheet } from 'react-native';

export default function FlatSwitch({ value, onValueChange, activeColor = '#15804E', disabled = false, compact = false }) {
  const anim = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: value ? 1 : 0,
      duration: 180,
      useNativeDriver: false,
    }).start();
  }, [value, anim]);

  const bgColor = anim.interpolate({
    inputRange: [0, 1],
    outputRange: ['#CBD5E1', activeColor],
  });

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: compact ? [2, 18] : [2, 22],
  });

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      disabled={disabled}
      onPress={() => onValueChange && onValueChange(!value)}
    >
      <Animated.View
        style={[
          styles.track,
          compact && styles.trackCompact,
          { backgroundColor: bgColor, opacity: disabled ? 0.5 : 1 },
        ]}
      >
        <Animated.View style={[styles.thumb, compact && styles.thumbCompact, { transform: [{ translateX }] }]} />
      </Animated.View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  track: {
    width: 48,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
  },
  trackCompact: {
    width: 38,
    height: 22,
    borderRadius: 11,
  },
  thumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
  thumbCompact: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
});
