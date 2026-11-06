import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { openBrowserAsync } from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, FlatList, Keyboard, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { resolveMediaUrl } from '../../../app/src/lib/mediaUrl';
import { storyFeedKey } from '../publish/api';
import { getViewers, markSeen, mediaSource, sendStoryReply, toggleLike } from './api';
import { initialPosition, movePosition, photoProgress, PHOTO_DURATION_MS, type FeedGroup, type StoryItem } from './feed';
import { useStoryFeed } from './useStoryFeed';
import StoryVideo from './StoryVideo';
import { viewerGestures } from './gestures';
import StoryMenu from './StoryMenu';
import StickerTargets from './StickerTargets';
import { interactionTarget, type StickerInteraction } from './interactions';

export default function ViewerScreen() {
  const params = useLocalSearchParams<{ userId?: string; storyId?: string; scope?: string }>();
  const feed = useStoryFeed(), client = useQueryClient();
  const closing = useRef(false);
  useFocusEffect(useCallback(() => { closing.current = false; }, []));
  const close = useCallback(() => { if (closing.current) return; closing.current = true; if (router.canGoBack()) router.back(); else router.replace('/home'); }, []);
  const refresh = useCallback(() => client.invalidateQueries({ queryKey: storyFeedKey(feed.ownerId) }), [client, feed.ownerId]);
  if (!feed.enabled || !feed.isFetchedAfterMount || !feed.data) return <View style={styles.empty}><StatusBar hidden /><Pressable accessibilityLabel="Kapat" accessibilityRole="button" onPress={close} style={styles.emptyClose}><Ionicons name="close" size={30} color="white" /></Pressable>
    {feed.isPending || feed.isFetching ? <ActivityIndicator color="white" /> : <><Text style={styles.notice}>Hikâyeler yüklenemedi.</Text><Pressable accessibilityRole="button" onPress={() => void feed.refetch()}><Text style={styles.action}>Tekrar dene</Text></Pressable></>}
  </View>;
  return <Playlist key={feed.ownerId} groups={feed.groups} ownerId={feed.ownerId} userId={Number(params.userId)} storyId={Number(params.storyId)} suspended={feed.isError} profileOnly={params.scope === 'profile'} onClose={close} onRefresh={refresh} />;
}
function Playlist({ groups: incoming, ownerId, userId, storyId, profileOnly, suspended, onClose, onRefresh }: { groups: FeedGroup[]; ownerId: number; userId: number; storyId: number; profileOnly: boolean; suspended: boolean; onClose: () => void; onRefresh: () => Promise<unknown> }) {
  const [initial] = useState(() => {
    const groups = profileOnly ? incoming.filter(g => g.user.id === userId) : incoming;
    const position = initialPosition(groups, userId || undefined, storyId || undefined);
    return { order: groups.map(g => g.user.id), selection: position ? { userId: groups[position.group].user.id, storyId: groups[position.group].items[position.item].id, visit: 0 } : null };
  });
  const [selection, setSelection] = useState(initial.selection);
  const groups = initial.order.flatMap(id => { const group = incoming.find(g => g.user.id === id); return group ? [group] : []; });
  const groupIndex = groups.findIndex(g => g.user.id === selection?.userId), group = groups[groupIndex];
  const itemIndex = group?.items.findIndex(i => i.id === selection?.storyId) ?? -1, item = group?.items[itemIndex];
  function move(direction: -1 | 1) {
    const position = movePosition(groups, { group: groupIndex, item: itemIndex }, direction);
    if (!position) { onClose(); return; }
    const target = groups[position.group];
    setSelection(previous => ({ userId: target.user.id, storyId: target.items[position.item].id, visit: (previous?.visit || 0) + 1 }));
  }
  if (!item) return <View style={styles.empty}><StatusBar hidden /><Text style={styles.notice}>Bu hikâye artık görüntülenemiyor.</Text><Pressable accessibilityRole="button" onPress={onClose}><Text style={styles.action}>Kapat</Text></Pressable></View>;
  function removed() {
    const all = groups.flatMap(g => g.items.map(i => ({ userId: g.user.id, storyId: i.id })));
    const position = all.findIndex(i => i.storyId === item.id);
    const next = all[position+1] || all[position-1];
    if (next) setSelection(previous => ({ ...next, visit: (previous?.visit || 0)+1 })); else onClose();
  }
  return <Slide key={`${ownerId}-${item.id}-${selection?.visit}`} ownerId={ownerId} group={group} item={item} index={itemIndex} onMove={move} onClose={onClose} onRefresh={onRefresh} onDeleted={removed} suspended={suspended} />;
}

function Slide({ ownerId, group, item, index, onMove, onClose, onRefresh, onDeleted, suspended }: { ownerId: number; group: FeedGroup; item: StoryItem; index: number; onMove: (direction: -1 | 1) => void; onClose: () => void; onRefresh: () => Promise<unknown>; onDeleted: () => void; suspended: boolean }) {
  const insets = useSafeAreaInsets(), { width, height } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', event => setKeyboardHeight(event.endCoordinates.height));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const stageHeight = Math.min(width * 16 / 9, Math.max(150, height - insets.top - insets.bottom - 64 - keyboardHeight)), stageWidth = Math.min(width, stageHeight * 9 / 16);
  const [source, setSource] = useState<Awaited<ReturnType<typeof mediaSource>> | null>(null);
  const [ready, setReady] = useState(false), [error, setError] = useState(false), [attempt, setAttempt] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false), [interactionBusy, setInteractionBusy] = useState(false);
  const [held, setHeld] = useState(false), [focused, setFocused] = useState(true), [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [progress, setProgress] = useState(0), [muted, setMuted] = useState(false);
  const [text, setText] = useState(''), [inputFocused, setInputFocused] = useState(false), [viewersOpen, setViewersOpen] = useState(false);
  const [liked, setLiked] = useState(item.liked_by_me), [liking, setLiking] = useState(false), [likeUncertain, setLikeUncertain] = useState(false);
  const [sending, setSending] = useState(false), [replyUncertain, setReplyUncertain] = useState(false), [notice, setNotice] = useState('');
  const frameClock = useRef(0);
  const alive = useRef(true), seen = useRef(false), elapsed = useRef(0), advance = useRef(false), likeLock = useRef(false), sendLock = useRef(false);
  const [opacity] = useState(() => new Animated.Value(0)), [translate] = useState(() => new Animated.Value(0));
  const heldWidgets=useRef(new Set<string>());
  const [widgetHeld,setWidgetHeld]=useState(false);
  const widgetHold=useCallback((held:boolean,id='widget')=>{if(held)heldWidgets.current.add(id);else heldWidgets.current.delete(id);setWidgetHeld(heldWidgets.current.size>0);},[]);
  const own = ownerId === group.user.id;
  const paused = widgetHeld || held || !focused || !foreground || inputFocused || viewersOpen || menuOpen || interactionBusy || suspended || sending || error;
  useEffect(() => { frameClock.current = 0; }, [ready, paused]);
  const state = useRef({ ready, paused, onMove, width });
  useEffect(() => { state.current = { ready, paused, onMove, width }; }, [ready, paused, onMove, width]);
  useEffect(() => { Animated.timing(opacity, { toValue: 1, duration: 170, useNativeDriver: true }).start(); }, [opacity]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useFocusEffect(useCallback(() => { setFocused(true); return () => { setFocused(false); setHeld(false); }; }, []));
  useEffect(() => { const sub = AppState.addEventListener('change', next => { setForeground(next === 'active'); setHeld(false); }); return () => sub.remove(); }, []);
  useEffect(() => {
    let active = true;
    mediaSource(item.id).then(value => { if (active) setSource(value); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [item.id, attempt]);
  useEffect(() => {
    if (!ready || !foreground || !focused || suspended || seen.current) return;
    seen.current = true;
    if (own) return;
    markSeen(item.id).then(() => { if (alive.current) void onRefresh(); }).catch(() => { seen.current = false; });
  }, [item.id, ready, foreground, focused, suspended, own, onRefresh]);
  useEffect(() => {
    if (item.media_type !== 'image') return;
    let frame: number, lastPaint = 0;
    const tick = (time: number) => {
      const delta = frameClock.current ? time - frameClock.current : 0; frameClock.current = time;
      elapsed.current = photoProgress(elapsed.current, delta, state.current.ready && !state.current.paused);
      if (time - lastPaint > 40) { setProgress(elapsed.current / PHOTO_DURATION_MS); lastPaint = time; }
      if (elapsed.current >= PHOTO_DURATION_MS && state.current.ready && !state.current.paused && !advance.current) { advance.current = true; state.current.onMove(1); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [item.media_type]);
  useEffect(() => {
    if (item.media_type === 'video' && progress >= 1 && !paused && !advance.current) { advance.current = true; onMove(1); }
  }, [item.media_type, progress, paused, onMove]);
  async function openInteraction(interaction: Pick<StickerInteraction, 'content'>) {
    if (suspended || menuOpen) return;
    setInteractionBusy(true);
    try {
      const target = interactionTarget(interaction);
      if (target.kind === 'profile') router.push({ pathname: '/appointment/detail', params: { id: target.id } });
      else await openBrowserAsync(target.url, { toolbarColor: '#B55239', controlsColor: '#ffffff' });
    } catch { if (alive.current) setNotice('Sticker hedefi açılamadı.'); }
    finally { if (alive.current) { setInteractionBusy(false); setHeld(false); } }
  }
  const next = () => { if (advance.current || paused) return; advance.current = true; onMove(1); };
  // PanResponder retains these callbacks; ref reads happen only on gestures.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => PanResponder.create(viewerGestures({
    now: () => Date.now(), width: () => state.current.width, hold: setHeld,
    translate: value => translate.setValue(value),
    reset: () => { Animated.spring(translate, { toValue: 0, useNativeDriver: true }).start(); },
    close: onClose, move: direction => state.current.onMove(direction),
  })));
  // Capture deliberate vertical drags from sticker/header children without
  // claiming their short taps. Pressable cancels its activation on termination.
  // Stored native callbacks read the current widget holds only on move events.
  // eslint-disable-next-line react-hooks/refs
  const [dismissPan] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => heldWidgets.current.size===0 && gesture.dy > 18 && gesture.dy > Math.abs(gesture.dx)*1.2,
    onPanResponderGrant: () => setHeld(true),
    onPanResponderMove: (_, gesture) => translate.setValue(Math.max(0,gesture.dy)),
    onPanResponderRelease: (_, gesture) => {
      setHeld(false);
      if (gesture.dy > 100 || (gesture.dy > 35 && gesture.vy > .8)) onClose();
      else Animated.spring(translate,{ toValue: 0, useNativeDriver: true }).start();
    },
    onPanResponderTerminate: () => { setHeld(false); Animated.spring(translate,{ toValue: 0, useNativeDriver: true }).start(); },
  }));
  async function like() {
    if (likeLock.current || likeUncertain) return; likeLock.current = true; setLiking(true); setNotice('');
    try { const value = await toggleLike(item.id); if (alive.current) setLiked(value); await onRefresh(); }
    catch { if (alive.current) { setLikeUncertain(true); setNotice('Beğeni doğrulanamadı. Hikâyeyi yeniden açarak kontrol et.'); } void onRefresh(); }
    finally { likeLock.current = false; if (alive.current) setLiking(false); }
  }
  async function send() {
    if (sendLock.current || replyUncertain || !text.trim()) return; sendLock.current = true; setSending(true); setNotice(''); Keyboard.dismiss();
    try { await sendStoryReply(ownerId, group.user, item, text, group.serverOffsetMs); if (alive.current) { setText(''); setNotice('Yanıt gönderildi'); setInputFocused(false); } }
    catch (error: any) { if (alive.current) { setReplyUncertain(true); setNotice(error?.response?.status ? String(error.response.data?.message || 'Yanıt gönderilemedi.') : 'Gönderim doğrulanamadı. Yeniden göndermeden önce mesajlarını kontrol et.'); } }
    finally { sendLock.current = false; if (alive.current) setSending(false); }
  }
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.root}>
    <StatusBar hidden />
    <Animated.View {...dismissPan.panHandlers} style={{ opacity, transform: [{ translateY: translate }], width: stageWidth, height: stageHeight, marginTop: insets.top, alignSelf: 'center', backgroundColor: '#111', borderRadius: 12, overflow: 'hidden' }}>
      {source && !error && (item.media_type === 'video' ? <StoryVideo key={attempt} source={source} paused={paused} muted={muted} onReady={setReady} onProgress={setProgress} onEnd={() => { setProgress(1); next(); }} onError={() => setError(true)} /> : <Image key={attempt} source={source} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="none" transition={120} onLoad={() => setReady(true)} onError={() => setError(true)} />)}
      <View style={StyleSheet.absoluteFill} {...pan.panHandlers} accessible={false} />
      {ready && !error && !suspended && <StickerTargets storyId={item.id} ownerId={ownerId} own={own} active={foreground&&focused&&!suspended} onWidgetHold={widgetHold} items={item.interactions || []} width={stageWidth} height={stageHeight} onHold={setHeld} onOpen={interaction => void openInteraction(interaction)} />}
      {!ready && !error && <View pointerEvents="none" style={styles.center}><ActivityIndicator color="white" /></View>}
      {error && <View style={styles.center}><Text style={styles.notice}>Hikâye yüklenemedi.</Text><Pressable accessibilityRole="button" onPress={() => { void onRefresh().then(() => { if (alive.current) { setSource(null); setReady(false); setError(false); setAttempt(n => n + 1); } }); }}><Text style={styles.action}>Tekrar dene</Text></Pressable></View>}
      <LinearGradient pointerEvents="none" colors={['#0009','transparent']} style={styles.shade} />
      <View style={styles.header} pointerEvents="box-none">
        <View style={styles.bars}>{group.items.map((story, i) => <View key={story.id} style={styles.track}><View style={[styles.fill, { width: `${(i < index ? 1 : i === index ? progress : 0) * 100}%` }]} /></View>)}</View>
        <View style={styles.identity}>
          <Pressable accessibilityRole="button" accessibilityLabel="Profili gör" style={styles.profileLink} onPress={() => router.push({ pathname: '/appointment/detail', params: { id: String(group.user.id) } })}>
            <View style={styles.avatar}>{group.user.avatar_url || group.user.profile_image ? <Image source={{ uri: resolveMediaUrl(group.user.avatar_url || group.user.profile_image) || undefined }} style={StyleSheet.absoluteFill} /> : <Ionicons name="person" size={19} color="white" />}</View>
            <Text numberOfLines={1} style={styles.profileName}>{group.user.username || group.user.name}</Text>
            {item.close_friends_only && <Ionicons name="star" color="#63bf82" size={16} />}
          </Pressable>
          {item.media_type === 'video' && <Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Sesi aç' : 'Sesi kapat'} onPress={() => setMuted(v => !v)} style={styles.icon}><Ionicons name={muted ? 'volume-mute' : 'volume-high'} color="white" size={21} /></Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel="Hikâye seçenekleri" onPress={() => { setHeld(false); Keyboard.dismiss(); setMenuOpen(true); }} style={styles.icon}><Ionicons name="ellipsis-horizontal" size={23} color="white" /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Hikâyeyi kapat" onPress={onClose} style={styles.icon}><Ionicons name="close" size={29} color="white" /></Pressable>
        </View>
      </View>
    </Animated.View>
    <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {!!notice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
      {own ? <Pressable accessibilityRole="button" accessibilityLabel="Görüntüleyenler" onPress={() => setViewersOpen(true)} style={styles.viewers}><Ionicons name="eye-outline" color="white" size={22} /><Text style={styles.notice}>Görüntüleyenler</Text></Pressable> : <View style={styles.replyRow}>
        <TextInput accessibilityLabel="Hikâyeye DM yanıtı" placeholder="Yanıt gönder…" placeholderTextColor="#ddd" value={text} maxLength={1500} editable={!sending && !replyUncertain} onChangeText={setText} onFocus={() => setInputFocused(true)} onBlur={() => setInputFocused(false)} style={styles.input} />
        {text.trim() ? <Pressable accessibilityRole="button" accessibilityLabel="DM yanıtını gönder" disabled={sending || replyUncertain} onPress={() => void send()} style={styles.icon}>{sending ? <ActivityIndicator color="white" /> : <Ionicons name="send" size={25} color={replyUncertain ? '#777' : '#B55239'} />}</Pressable> : null}
        <Pressable accessibilityRole="button" accessibilityLabel={liked ? 'Beğeniyi kaldır' : 'Hikâyeyi beğen'} accessibilityState={{ selected: liked, disabled: liking || likeUncertain }} disabled={liking || likeUncertain} onPress={() => void like()} style={styles.icon}>{liking ? <ActivityIndicator color="white" /> : <Ionicons name={liked ? 'heart' : 'heart-outline'} color={liked ? '#B55239' : 'white'} size={29} />}</Pressable>
      </View>}
      {replyUncertain && <Pressable accessibilityRole="button" onPress={() => { onClose(); router.push('/messages'); }}><Text style={styles.action}>Mesajları kontrol et</Text></Pressable>}
    </View>
    {suspended && <View style={[styles.center,{ backgroundColor: '#000' }]}><Text style={styles.notice}>Bağlantı doğrulanamadı.</Text><Pressable onPress={() => void onRefresh()}><Text style={styles.action}>Tekrar dene</Text></Pressable><Pressable onPress={onClose}><Text style={styles.action}>Kapat</Text></Pressable></View>}
    {menuOpen && <StoryMenu ownerId={ownerId} user={group.user} item={item} onClose={() => setMenuOpen(false)} onDeleted={onDeleted} onNotice={setNotice} />}
    <Viewers storyId={item.id} ownerId={ownerId} open={viewersOpen} onClose={() => setViewersOpen(false)} />
  </KeyboardAvoidingView>;
}
function Viewers({ storyId, ownerId, open, onClose }: { storyId: number; ownerId: number; open: boolean; onClose: () => void }) {
  const query = useQuery({ queryKey: ['stories-v1', 'viewers', ownerId, storyId], queryFn: ({ signal }) => getViewers(storyId, signal), enabled: open, retry: false, staleTime: 0 });
  return <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}><View style={styles.modal}><Pressable accessibilityRole="button" accessibilityLabel="Görüntüleyenleri kapat" style={{ flex: 1 }} onPress={onClose} /><View style={styles.sheet}><View style={styles.identity}><Text style={styles.username}>Görüntüleyenler {query.data ? `· ${query.data.length}` : ''}</Text><Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={onClose}><Ionicons name="close" color="white" size={27} /></Pressable></View>
    {query.isPending ? <ActivityIndicator color="white" /> : query.isError ? <Pressable onPress={() => void query.refetch()}><Text style={styles.action}>Yüklenemedi · Tekrar dene</Text></Pressable> : <FlatList data={query.data} keyExtractor={row => String(row.id)} ListEmptyComponent={<Text style={styles.notice}>Henüz görüntüleyen yok</Text>} renderItem={({ item: row }) => <View style={styles.viewerRow}><View style={styles.avatar}>{row.user && (row.user.avatar_url || row.user.profile_image) ? <Image source={{ uri: resolveMediaUrl(row.user.avatar_url || row.user.profile_image) || undefined }} style={StyleSheet.absoluteFill} /> : <Ionicons name="person" size={19} color="white" />}</View><Text style={styles.username}>{row.user?.username || row.user?.name || 'Kullanıcı'}</Text>{row.liked && <Ionicons name="heart" color="#B55239" size={20} />}</View>} />}
  </View></View></Modal>;
}
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: '#000' }, empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, backgroundColor: '#000' }, emptyClose: { position: 'absolute', top: 55, right: 16, padding: 10 }, center: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', gap: 16 }, shade: { position: 'absolute', top: 0, left: 0, right: 0, height: 140 }, header: { position: 'absolute', top: 8, left: 10, right: 10 }, bars: { flexDirection: 'row', gap: 4 }, track: { height: 2.5, borderRadius: 2, backgroundColor: '#ffffff55', flex: 1, overflow: 'hidden' }, fill: { backgroundColor: '#fff', height: '100%' }, identity: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 54 }, avatar: { width: 32, height: 32, borderRadius: 16, overflow: 'hidden', backgroundColor: '#555', alignItems: 'center', justifyContent: 'center' }, profileLink: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }, profileName: { flexShrink: 1, color: 'white', fontSize: 13, lineHeight: 18, fontWeight: '600', includeFontPadding: false, textAlignVertical: 'center' }, username: { flex: 1, color: 'white', fontSize: 13, fontWeight: '600' }, icon: { padding: 8, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, footer: { flex: 1, justifyContent: 'center', paddingHorizontal: 14, paddingTop: 6 }, replyRow: { flexDirection: 'row', alignItems: 'center', gap: 5 }, input: { flex: 1, minHeight: 43, borderWidth: 1, borderColor: '#ffffff80', borderRadius: 24, color: 'white', paddingHorizontal: 17, fontSize: 14 }, viewers: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 9, padding: 10 }, notice: { color: '#eee', fontSize: 13, textAlign: 'center', paddingVertical: 5 }, action: { color: '#efb19e', fontSize: 14, textAlign: 'center', padding: 12 }, modal: { flex: 1, backgroundColor: '#0005' }, sheet: { height: '48%', backgroundColor: '#181818', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 38 }, viewerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 } });
