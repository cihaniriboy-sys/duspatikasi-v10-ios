import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Dimensions,
  FlatList,
  Image,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

function ZoomableSlide({ uri, itemWidth, itemHeight }) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const zoomedRef = useRef(false);
  const lastTapRef = useRef(0);

  const handleTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      const next = !zoomedRef.current;
      zoomedRef.current = next;
      Animated.spring(scaleAnim, {
        toValue: next ? 2 : 1,
        useNativeDriver: true,
        friction: 7,
      }).start();
    }
    lastTapRef.current = now;
  };

  if (Platform.OS === 'ios') {
    return (
      <ScrollView
        style={{ width: itemWidth, height: itemHeight }}
        contentContainerStyle={{ width: itemWidth, height: itemHeight, alignItems: 'center', justifyContent: 'center' }}
        maximumZoomScale={3}
        minimumZoomScale={1}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        centerContent
      >
        <Image source={{ uri }} style={{ width: itemWidth, height: itemHeight }} resizeMode="contain" />
      </ScrollView>
    );
  }

  return (
    <TouchableWithoutFeedback onPress={handleTap}>
      <View style={{ width: itemWidth, height: itemHeight, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <Animated.Image
          source={{ uri }}
          resizeMode="contain"
          style={{
            width: itemWidth,
            height: itemHeight,
            transform: [{ scale: scaleAnim }],
          }}
        />
      </View>
    </TouchableWithoutFeedback>
  );
}

/**
 * Tam ekran modern fotoğraf galerisi (Lightbox + Thumbnail şeridi + Double-tap Zoom).
 */
export default function ImageGalleryModal({ images = [], initialIndex = 0, title = '', onClose }) {
  const safeIdx = Math.max(0, Math.min(initialIndex, Math.max(0, images.length - 1)));
  const [activeIdx, setActiveIdx] = useState(safeIdx);
  const mainListRef = useRef(null);
  const thumbListRef = useRef(null);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose?.();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const goToIndex = (idx) => {
    if (idx < 0 || idx >= images.length) return;
    setActiveIdx(idx);
    mainListRef.current?.scrollToIndex({ index: idx, animated: true });
    thumbListRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.5 });
  };

  const slideHeight = Math.max(280, SCREEN_H - 180);

  return (
    <View style={styles.overlay}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />

      {/* Üst Bar */}
      <View style={styles.topBar}>
        <View style={styles.counterPill}>
          <Text style={styles.counterText}>
            {activeIdx + 1} / {images.length}
          </Text>
        </View>
        {title ? (
          <Text style={styles.titleText} numberOfLines={1}>
            {title}
          </Text>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <TouchableOpacity style={styles.closeBtn} activeOpacity={0.75} onPress={onClose}>
          <Ionicons name="close" size={22} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Ana Kaydırılabilir Fotoğraflar */}
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <FlatList
          ref={mainListRef}
          data={images}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={safeIdx}
          windowSize={3}
          initialNumToRender={3}
          maxToRenderPerBatch={3}
          keyExtractor={(item, i) => `${i}-${item}`}
          getItemLayout={(_, index) => ({
            length: SCREEN_W,
            offset: SCREEN_W * index,
            index,
          })}
          onMomentumScrollEnd={(e) => {
            const next = Math.round(e.nativeEvent.contentOffset.x / SCREEN_W);
            if (next >= 0 && next < images.length) {
              setActiveIdx(next);
              thumbListRef.current?.scrollToIndex({ index: next, animated: true, viewPosition: 0.5 });
            }
          }}
          renderItem={({ item }) => (
            <ZoomableSlide uri={item} itemWidth={SCREEN_W} itemHeight={slideHeight} />
          )}
        />
      </View>

      {/* Alt Küçük Önizleme (Thumbnail) Şeridi */}
      {images.length > 1 ? (
        <View style={styles.thumbBar}>
          <FlatList
            ref={thumbListRef}
            data={images}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.thumbListContent}
            keyExtractor={(item, i) => `thumb-${i}-${item}`}
            getItemLayout={(_, index) => ({
              length: 62,
              offset: 62 * index,
              index,
            })}
            renderItem={({ item, index }) => {
              const active = index === activeIdx;
              return (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => goToIndex(index)}
                  style={[styles.thumbWrap, active && styles.thumbWrapActive]}
                >
                  <Image source={{ uri: item }} style={styles.thumbImg} resizeMode="cover" />
                </TouchableOpacity>
              );
            }}
          />
          <Text style={styles.zoomHint}>Yakınlaştırmak için fotoğrafa çift dokunun</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
    zIndex: 999,
    elevation: 30,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 12 : 14,
    paddingBottom: 10,
    gap: 10,
  },
  counterPill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  counterText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  titleText: {
    flex: 1,
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbBar: {
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 22 : 14,
    backgroundColor: 'rgba(0,0,0,0.85)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  thumbListContent: {
    paddingHorizontal: 14,
    gap: 8,
  },
  thumbWrap: {
    width: 54,
    height: 54,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    opacity: 0.55,
  },
  thumbWrapActive: {
    borderColor: '#FFFFFF',
    opacity: 1,
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  zoomHint: {
    textAlign: 'center',
    color: 'rgba(255,255,255,0.45)',
    fontSize: 11,
    marginTop: 6,
  },
});
