import React, { useState, useRef, useEffect , useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  FlatList,
  ScrollView,
  Modal,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Linking,
  ActivityIndicator,
  BackHandler,
  Image,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import { COLORS , useTheme } from '../theme';
import { startVoiceRecording, stopAndUploadVoiceRecording } from '../utils/chatAudioHelper';

function formatTime(ts) {
  try {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  } catch {
    return '';
  }
}

export default function RoomChatSheet({
  visible,
  onClose,
  messages = [],
  onSendMessage,
  onSendLocation,
  locationBusy = false,
  onSendPhoto,
  photoBusy = false,
  onSendVoice,
  onBeforeRecord,
  authToken = '',
  customTemplates = null,
  isGuide = false,
  myIdentity = '',
  chatLocked = false,
  onToggleChatLock,
  participantCount = 0,
  showQuickReplies = true,
}) {
  const { isDark, colors } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [draft, setDraft] = useState('');
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [previewImg, setPreviewImg] = useState(null);
  const [recordingObj, setRecordingObj] = useState(null);
  const [recordSec, setRecordSec] = useState(0);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [playingId, setPlayingId] = useState(null);
  const soundRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (!recordingObj) {
      setRecordSec(0);
      return;
    }
    const iv = setInterval(() => {
      setRecordSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(iv);
  }, [recordingObj]);

  useEffect(() => {
    return () => {
      if (soundRef.current) {
        soundRef.current.unloadAsync().catch(() => {});
      }
    };
  }, []);

  const handleTogglePlayAudio = async (item) => {
    if (!item?.audioUrl) return;
    if (playingId === item.id) {
      if (soundRef.current) {
        await soundRef.current.stopAsync().catch(() => {});
        await soundRef.current.unloadAsync().catch(() => {});
        soundRef.current = null;
      }
      setPlayingId(null);
      return;
    }
    try {
      if (soundRef.current) {
        await soundRef.current.unloadAsync().catch(() => {});
        soundRef.current = null;
      }
      setPlayingId(item.id);
      const { sound } = await Audio.Sound.createAsync(
        { uri: item.audioUrl },
        { shouldPlay: true }
      );
      soundRef.current = sound;
      sound.setOnPlaybackStatusUpdate((st) => {
        if (st?.didJustFinish) {
          setPlayingId(null);
          sound.unloadAsync().catch(() => {});
          soundRef.current = null;
        }
      });
    } catch {
      setPlayingId(null);
    }
  };

  const handleStartVoice = async () => {
    if (Platform.OS === 'web') {
      Alert.alert('Sesli Mesaj', 'Ses kaydı mobil uygulamada kullanılabilir.');
      return;
    }
    try {
      if (onBeforeRecord) await onBeforeRecord(true);
      const rec = await startVoiceRecording();
      if (!rec) {
        if (onBeforeRecord) await onBeforeRecord(false);
        Alert.alert('Mikrofon İzni', 'Sesli mesaj göndermek için mikrofon izni gereklidir.');
        return;
      }
      setRecordingObj(rec);
    } catch {
      if (onBeforeRecord) await onBeforeRecord(false);
    }
  };

  const handleStopAndSendVoice = async (cancel = false) => {
    const rec = recordingObj;
    const dur = recordSec;
    setRecordingObj(null);
    if (!rec) {
      if (onBeforeRecord) await onBeforeRecord(false);
      return;
    }
    if (cancel) {
      try { await rec.stopAndUnloadAsync(); } catch {}
      if (onBeforeRecord) await onBeforeRecord(false);
      return;
    }
    setVoiceBusy(true);
    try {
      const url = await stopAndUploadVoiceRecording(rec, authToken);
      if (url && onSendVoice) {
        await onSendVoice(url, Math.max(1, dur));
      } else {
        Alert.alert('Hata', 'Sesli mesaj gönderilemedi.');
      }
    } finally {
      setVoiceBusy(false);
      if (onBeforeRecord) await onBeforeRecord(false);
    }
  };

  const canWrite = isGuide || !chatLocked;

  const handleSend = () => {
    const clean = draft.trim();
    if (!clean || !canWrite) return;
    const now = Date.now();
    if (!isGuide && now < cooldownUntil) return;
    if (!isGuide) setCooldownUntil(now + 2000);
    setDraft('');
    onSendMessage && onSendMessage(clean);
  };

  const renderMessage = ({ item }) => {
    const isMine =
      (myIdentity && item.senderIdentity === myIdentity) ||
      (isGuide && item.isGuide);

    return (
      <View style={[styles.msgRow, isMine ? styles.msgRowMine : styles.msgRowOther]}>
        <View
          style={[
            styles.bubble,
            isMine
              ? styles.bubbleMine
              : item.isGuide
              ? styles.bubbleGuide
              : styles.bubbleOther,
          ]}
        >
          {!isMine && (
            <View style={styles.senderRow}>
              <Text style={styles.senderName} numberOfLines={1}>
                {item.senderName}
              </Text>
              {item.isGuide && (
                <View style={styles.guideBadge}>
                  <Text style={styles.guideBadgeText}>Rehber</Text>
                </View>
              )}
            </View>
          )}
          <Text style={[styles.msgText, isMine && styles.msgTextMine]}>
            {item.text}
          </Text>
          {item.audioUrl ? (
            <TouchableOpacity
              style={[styles.voicePill, isMine ? styles.voicePillMine : styles.voicePillOther]}
              activeOpacity={0.85}
              onPress={() => handleTogglePlayAudio(item)}
            >
              <Ionicons
                name={playingId === item.id ? 'stop-circle' : 'play-circle'}
                size={24}
                color={isMine ? '#FFFFFF' : COLORS.primary}
              />
              <Text style={[styles.voicePillText, isMine && { color: '#FFFFFF' }]}>
                {playingId === item.id
                  ? 'Çalıyor...'
                  : `Dinle · 0:${String(item.audioDurationSec || 5).padStart(2, '0')}`}
              </Text>
            </TouchableOpacity>
          ) : null}
          {item.imageUrl ? (
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => setPreviewImg(item.imageUrl)}
              style={{ marginTop: 6 }}
            >
              <Image source={{ uri: item.imageUrl }} style={styles.chatPhotoThumb} resizeMode="cover" />
            </TouchableOpacity>
          ) : null}
          {item.lat && item.lng ? (
            <TouchableOpacity
              style={[
                styles.mapBtn,
                isMine ? styles.mapBtnMine : styles.mapBtnOther,
              ]}
              activeOpacity={0.85}
              onPress={() => {
                const url = `https://www.google.com/maps/search/?api=1&query=${item.lat},${item.lng}`;
                Linking.openURL(url).catch(() => {});
              }}
            >
              <Ionicons name="location" size={14} color={isMine ? '#FFFFFF' : COLORS.primary} />
              <Text style={[styles.mapBtnText, isMine && { color: '#FFFFFF' }]}>
                Haritada Aç →
              </Text>
            </TouchableOpacity>
          ) : null}
          <Text style={[styles.timeText, isMine && styles.timeTextMine]}>
            {formatTime(item.ts)}
          </Text>
        </View>
      </View>
    );
  };

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (previewImg) {
        setPreviewImg(null);
      } else {
        onClose?.();
      }
      return true;
    });
    return () => sub.remove();
  }, [visible, previewImg, onClose]);

  if (!visible) return null;

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 999, backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.fullRoot}
      >
        <View style={styles.header}>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="chevron-back" size={20} color={colors.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Oda Sohbeti</Text>
            <Text style={styles.sub}>
              {participantCount > 0
                ? `${participantCount} katılımcı · Anlık mesajlaşma`
                : 'Canlı oda mesajlaşması'}
            </Text>
          </View>

          {isGuide && onToggleChatLock && (
            <TouchableOpacity
              style={[
                styles.lockPill,
                chatLocked ? styles.lockPillClosed : styles.lockPillOpen,
              ]}
              activeOpacity={0.8}
              onPress={onToggleChatLock}
            >
              <Ionicons
                name={chatLocked ? 'lock-closed-outline' : 'chatbubble-ellipses-outline'}
                size={13}
                color={chatLocked ? '#B45309' : '#15804E'}
              />
              <Text
                style={[
                  styles.lockPillText,
                  { color: chatLocked ? '#B45309' : '#15804E' },
                ]}
              >
                {chatLocked ? 'Sadece Rehber' : 'Sohbet Açık'}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="close" size={18} color={colors.text} />
          </TouchableOpacity>
        </View>

          {/* Mesaj Listesi */}
          {messages.length === 0 ? (
            <View style={styles.emptyWrap}>
              <View style={styles.emptyIcon}>
                <Ionicons name="chatbubbles-outline" size={24} color="#94A3B8" />
              </View>
              <Text style={styles.emptyTitle}>Henüz mesaj yok</Text>
              <Text style={styles.emptySub}>
                {isGuide
                  ? 'Gruba kısa bilgi veya soru yöneltebilirsiniz.'
                  : 'Yayını bölmeden rehbere kısa soru yazabilirsiniz.'}
              </Text>
            </View>
          ) : (
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(item, idx) => item.id || `${item.ts}_${idx}`}
              renderItem={renderMessage}
              style={styles.list}
              contentContainerStyle={[
                styles.listContent,
                canWrite && showQuickReplies && !recordingObj && { paddingBottom: 22 },
              ]}
              showsVerticalScrollIndicator={false}
              onContentSizeChange={() => {
                if (messages.length > 2) {
                  requestAnimationFrame(() => {
                    try {
                      listRef.current?.scrollToEnd({ animated: false });
                    } catch {}
                  });
                }
              }}
            />
          )}

          {photoBusy || voiceBusy ? (
            <View style={styles.photoLoadingBar}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.photoLoadingText}>
                {voiceBusy ? 'Sesli mesaj yükleniyor ve gönderiliyor...' : 'Fotoğraf yükleniyor ve gönderiliyor...'}
              </Text>
            </View>
          ) : null}

          {canWrite && showQuickReplies && !recordingObj && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0, marginTop: 8, marginBottom: 8 }}
              contentContainerStyle={{ gap: 6 }}
            >
              {(isGuide
                ? (Array.isArray(customTemplates)
                    ? customTemplates
                    : ['Toplanıyoruz', 'Otobüse geçiyoruz', 'Serbest zaman bitti', 'Buluşma noktasındayım'])
                : ['Tamam 👍', 'Geliyorum', '5 dk bekler misiniz?', 'Teşekkürler']
              ).map((chip, cIdx) => (
                <TouchableOpacity
                  key={`chip_${cIdx}`}
                  style={styles.quickChip}
                  activeOpacity={0.8}
                  onPress={() => onSendMessage && onSendMessage(chip)}
                >
                  <Text style={styles.quickChipText}>{chip}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          {/* Alt Mesaj Yazma Alanı */}
          {!canWrite ? (
            <View style={styles.lockedBar}>
              <Ionicons name="lock-closed-outline" size={15} color="#B45309" />
              <Text style={styles.lockedBarText}>
                Rehber sohbeti şu an yalnızca kendi mesajlarına açık tutuyor.
              </Text>
            </View>
          ) : recordingObj ? (
            <View style={styles.recordingBar}>
              <View style={styles.recDot} />
              <Text style={styles.recText}>Ses kaydediliyor · 0:{String(recordSec).padStart(2, '0')}</Text>
              <TouchableOpacity
                style={styles.recCancelBtn}
                onPress={() => handleStopAndSendVoice(true)}
              >
                <Text style={styles.recCancelText}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.recSendBtn}
                onPress={() => handleStopAndSendVoice(false)}
              >
                <Ionicons name="send" size={15} color="#FFFFFF" />
                <Text style={styles.recSendText}>Gönder</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.composerRow}>
              {onSendLocation ? (
                <TouchableOpacity
                  style={styles.locBtn}
                  activeOpacity={0.85}
                  disabled={locationBusy}
                  onPress={onSendLocation}
                >
                  {locationBusy ? (
                    <ActivityIndicator size="small" color={COLORS.primary} />
                  ) : (
                    <Ionicons name="location-outline" size={20} color={COLORS.primary} />
                  )}
                </TouchableOpacity>
              ) : null}
              {onSendPhoto ? (
                <TouchableOpacity
                  style={styles.locBtn}
                  activeOpacity={0.85}
                  disabled={photoBusy}
                  onPress={onSendPhoto}
                >
                  {photoBusy ? (
                    <ActivityIndicator size="small" color={COLORS.primary} />
                  ) : (
                    <Ionicons name="camera-outline" size={20} color={COLORS.primary} />
                  )}
                </TouchableOpacity>
              ) : null}
              {onSendVoice ? (
                <TouchableOpacity
                  style={styles.locBtn}
                  activeOpacity={0.85}
                  disabled={voiceBusy}
                  onPress={handleStartVoice}
                >
                  <Ionicons name="mic-outline" size={20} color={COLORS.primary} />
                </TouchableOpacity>
              ) : null}
              <TextInput
                style={styles.input}
                placeholder={isGuide ? 'Gruba mesaj yazın...' : 'Kısa mesaj yazın...'}
                placeholderTextColor={colors.textMuted}
                value={draft}
                onChangeText={setDraft}
                maxLength={280}
                returnKeyType="send"
                onSubmitEditing={handleSend}
              />
              <TouchableOpacity
                style={[
                  styles.sendBtn,
                  !draft.trim() && styles.sendBtnDisabled,
                ]}
                activeOpacity={0.85}
                disabled={!draft.trim()}
                onPress={handleSend}
              >
                <Ionicons name="send" size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          )}
      </KeyboardAvoidingView>
      <Modal
        visible={Boolean(previewImg)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setPreviewImg(null)}
      >
        <View style={styles.previewBackdrop}>
          <TouchableOpacity style={styles.previewCloseBtn} onPress={() => setPreviewImg(null)}>
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          {previewImg ? (
            <Image source={{ uri: previewImg }} style={styles.previewFullImg} resizeMode="contain" />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (colors, isDark) => StyleSheet.create({
  fullRoot: {
    flex: 1,
    backgroundColor: colors.card,
    paddingTop: Platform.OS === 'android' ? 12 : 50,
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  locBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#FDECEF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapBtn: {
    marginTop: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  mapBtnMine: {
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  mapBtnOther: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  mapBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  chatPhotoThumb: {
    width: 190,
    height: 145,
    borderRadius: 10,
    backgroundColor: colors.border,
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  previewCloseBtn: {
    position: 'absolute',
    top: Platform.OS === 'android' ? 42 : 54,
    right: 18,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  previewFullImg: {
    width: '100%',
    height: '80%',
  },
  photoLoadingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FDECEF',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  photoLoadingText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  quickChip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  quickChipText: { fontSize: 12, fontWeight: '700', color: colors.text },
  voicePill: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  voicePillMine: { backgroundColor: 'rgba(255,255,255,0.2)' },
  voicePillOther: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  voicePillText: { fontSize: 12.5, fontWeight: '700', color: colors.text },
  recordingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#DC2626' },
  recText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#991B1B' },
  recCancelBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  recCancelText: { fontSize: 12.5, fontWeight: '700', color: colors.textMuted },
  recSendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  recSendText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  sub: {
    fontSize: 11.5,
    color: colors.textMuted,
    marginTop: 1,
  },
  lockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 999,
    borderWidth: 1,
  },
  lockPillOpen: {
    backgroundColor: '#E8F7EF',
    borderColor: '#BBF7D0',
  },
  lockPillClosed: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  lockPillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingVertical: 12,
    gap: 8,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 12.5,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  msgRow: {
    flexDirection: 'row',
    width: '100%',
  },
  msgRowMine: {
    justifyContent: 'flex-end',
  },
  msgRowOther: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '82%',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
  },
  bubbleMine: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
    borderBottomRightRadius: 4,
  },
  bubbleGuide: {
    backgroundColor: isDark ? 'rgba(225,29,72,0.14)' : '#FFF1F2',
    borderColor: '#FECDD3',
    borderBottomLeftRadius: 4,
  },
  bubbleOther: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderBottomLeftRadius: 4,
  },
  senderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  senderName: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.text,
    flexShrink: 1,
  },
  guideBadge: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  guideBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  msgText: {
    fontSize: 13.5,
    color: colors.text,
    lineHeight: 19,
  },
  msgTextMine: {
    color: '#FFFFFF',
  },
  timeText: {
    fontSize: 10,
    color: colors.textMuted,
    alignSelf: 'flex-end',
    marginTop: 3,
  },
  timeTextMine: {
    color: 'rgba(255,255,255,0.78)',
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  input: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    fontSize: 13.5,
    color: colors.text,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: '#CBD5E1',
  },
  lockedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
  },
  lockedBarText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
  },
});
