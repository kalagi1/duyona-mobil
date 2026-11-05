import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '../../../app/src/lib/safeNavigation';
import { useStoryFeed } from './useStoryFeed';
import { mediaSource } from './api';
import { activeItem } from './feed';

type Props = { storyId: number; storyOwnerId: number; viewerId: number; mine: boolean };
export default function StoryReplyCard({ storyId, storyOwnerId, viewerId, mine }: Props) {
  const query = useStoryFeed();
  const enabled = query.enabled && viewerId === query.ownerId && [storyId, storyOwnerId].every(id => Number.isSafeInteger(id) && id > 0);
  const { refresh: refreshFeed, refetch } = query;
  useFocusEffect(useCallback(() => { if (enabled) void refreshFeed().catch(() => {}); }, [enabled, refreshFeed]));
  const group = query.groups.find(value => value.user.id === storyOwnerId);
  const item = group?.items.find(value => value.id === storyId);
  const available = enabled && !query.isError && !!item;
  const [attempt, setAttempt] = useState(0);
  const key = `${viewerId}:${storyOwnerId}:${storyId}:${item?.media_type}:${attempt}`;
  const [preview, setPreview] = useState<{ key: string; source?: Awaited<ReturnType<typeof mediaSource>>; failed?: boolean } | null>(null);
  useEffect(() => {
    let disposed = false;
    if (available) void mediaSource(storyId, item?.media_type === 'video' ? 'cover' : 'media')
      .then(source => { if (!disposed) setPreview({ key, source }); })
      .catch(() => { if (!disposed) setPreview({ key, failed: true }); });
    return () => { disposed = true; };
  }, [available, key, storyId, item?.media_type]);
  const source = available && preview?.key === key && !preview.failed ? preview.source : undefined;
  const failed = query.isError || (available && preview?.key === key && preview.failed);
  const loading = enabled && (query.isPending || (available && !source && !failed));
  const title = mine ? 'Hikâyesine yanıt verdin' : 'Hikâyene yanıt verdi';
  const subtitle = failed ? 'Önizleme yüklenemedi · Tekrar dene' : loading ? 'Hikâye yükleniyor…' : !available ? 'Hikâye artık kullanılamıyor' : item?.media_type === 'video' ? 'Videoya bak' : 'Hikâyeye bak';
  function open() {
    if (query.isError) { void refetch(); return; }
    if (failed) { setAttempt(value => value + 1); return; }
    if (!available || !item || !activeItem(item, Date.now() + (group?.serverOffsetMs || 0))) return;
    Keyboard.dismiss();
    router.push({ pathname: '/story/viewer', params: { userId: String(storyOwnerId), storyId: String(storyId), scope: 'profile' } });
  }
  return <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${subtitle}`} accessibilityState={{ disabled: !available && !failed }} disabled={!available && !failed} onPress={open} style={[styles.card, mine && styles.cardMine]}>
    <View style={[styles.thumbnail, mine && styles.thumbnailMine]}>
      {source ? <Image source={source} cachePolicy="none" recyclingKey={key} contentFit="cover" style={StyleSheet.absoluteFill} onError={() => setPreview(current => current?.key === key ? { key, failed: true } : current)} /> : loading ? <ActivityIndicator size="small" color={mine ? '#fff' : '#B55239'} /> : <Ionicons name="image-outline" size={23} color={mine ? '#fff' : '#9A8F8B'} />}
      {source && item?.media_type === 'video' && <Ionicons name="play" color="white" size={17} style={styles.play} />}
    </View>
    <View style={styles.copy}>
      <Text style={[styles.title, mine && styles.light]}>{title}</Text>
      <Text style={[styles.subtitle, mine && styles.lightSecondary]}>{subtitle}</Text>
    </View>
  </Pressable>;
}
const styles = StyleSheet.create({ card: { width: 220, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, borderLeftWidth: 2, borderLeftColor: '#B55239', paddingLeft: 10, paddingVertical: 5, marginBottom: 10 }, cardMine: { borderLeftColor: '#ffffff99' }, thumbnail: { width: 45, height: 80, borderRadius: 7, overflow: 'hidden', backgroundColor: '#F1E9E5', alignItems: 'center', justifyContent: 'center' }, thumbnailMine: { backgroundColor: '#ffffff22' }, copy: { flex: 1, minWidth: 0, gap: 5 }, title: { color: '#B55239', fontSize: 12, fontWeight: '600', lineHeight: 17 }, subtitle: { color: '#756A65', fontSize: 11, lineHeight: 16 }, light: { color: '#fff' }, lightSecondary: { color: '#ffffffc9' }, play: { position: 'absolute', bottom: 5, right: 5 } });
