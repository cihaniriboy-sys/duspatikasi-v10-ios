import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

/**
 * Fotoğraf inene kadar yumuşak parlayan (shimmer) yer tutucu gösterir,
 * görsel hazır olduğunda yumuşak fade-in ile açar.
 */
export default function ShimmerImage({ source, style, resizeMode = 'cover' }) {
  const [loaded, setLoaded] = useState(false);
  const pulse = useRef(new Animated.Value(0.45)).current;
  const imgOpacity = useRef(new Animated.Value(0)).current;
  const loopRef = useRef(null);

  useEffect(() => {
    setLoaded(false);
    imgOpacity.setValue(0);

    loopRef.current = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.95, duration: 650, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 650, useNativeDriver: true }),
      ])
    );
    loopRef.current.start();

    return () => {
      if (loopRef.current) loopRef.current.stop();
    };
  }, [source?.uri]);

  const handleLoad = () => {
    if (loaded) return;
    setLoaded(true);
    if (loopRef.current) loopRef.current.stop();
    Animated.timing(imgOpacity, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
    }).start();
  };

  return (
    <View style={[style, { overflow: 'hidden', backgroundColor: loaded ? 'transparent' : '#E8EDF3' }]}>
      {!loaded ? (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFillObject,
            { backgroundColor: '#DCE3EC', opacity: pulse },
          ]}
        />
      ) : null}
      <Animated.Image
        source={source}
        resizeMode={resizeMode}
        onLoad={handleLoad}
        onError={handleLoad}
        style={[StyleSheet.absoluteFillObject, { opacity: imgOpacity }]}
      />
    </View>
  );
}
