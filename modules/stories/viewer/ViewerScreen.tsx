import { STORY_UI, storyFrame } from '../config';
import { storyHaptic } from '../feedback/haptics';
import StoryUserAvatar from '../ui/StoryUserAvatar';
import Ionicons from '../ui/StoryIcon';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { openBrowserAsync } from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, Keyboard, KeyboardAvoidingView, PanResponder, Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { storyFeedKey } from '../publish/api';
import { markSeen, mediaSource, sendStoryReply, toggleLike } from './api';
import { initialPosition, movePosition, updateStory, photoProgress, PHOTO_DURATION_MS, type FeedGroup, type StoryItem } from './feed';
import { useStoryFeed } from './useStoryFeed';
import StoryVideo, { StoryPlayback } from './StoryVideo';
import { authorizeWarmMedia, preloadMedia, type WarmMedia } from './preload';
import { viewerGestures } from './gestures';
import { getReshareTarget } from './safety';
import StoryMenu from './StoryMenu';
import StickerTargets from './StickerTargets';
import CaptionOverlay from '../captions/CaptionOverlay';
import ChainSheet from './ChainSheet';
import Statistics from './Statistics';
import { createStoryVisit } from './analytics';
import { interactionTarget, type StickerInteraction } from './interactions';

export default function ViewerScreen() {
  const params = useLocalSearchParams<{ userId?: string; storyId?: string; scope?: string; unavailable?: string }>();
  const feed = useStoryFeed(), client = useQueryClient();
  const closing = useRef(false);
  useFocusEffect(useCallback(() => { closing.current = false; }, []));
  const close = useCallback(() => { if (closing.current) return; closing.current = true; if (router.canGoBack()) router.back(); else router.replace('/home'); }, []);
  const onSeen = useCallback((id: number) => client.setQueryData<FeedGroup[]>(storyFeedKey(feed.ownerId), groups => updateStory(groups, id, { seen: true })), [client, feed.ownerId]);
  const refresh = useCallback(() => client.invalidateQueries({ queryKey: storyFeedKey(feed.ownerId) }), [client, feed.ownerId]);
  if (params.unavailable === '1') return <View style={styles.empty}><StatusBar style="light" /><Text style={styles.notice}>Bu hikâye silinmiş, süresi dolmuş veya erişimin değişmiş olabilir.</Text><Pressable accessibilityRole="button" onPress={close}><Text style={styles.action}>Kapat</Text></Pressable></View>;
  if (!feed.enabled || !feed.isFetchedAfterMount || !feed.data) return <View style={styles.empty}><StatusBar style="light" /><Pressable accessibilityLabel="Kapat" accessibilityRole="button" onPress={close} style={styles.emptyClose}><Ionicons name="close" size={30} color="white" /></Pressable>
    {feed.isPending || feed.isFetching ? <ActivityIndicator color="white" /> : <><Text style={styles.notice}>Hikâyeler yüklenemedi.</Text><Pressable accessibilityRole="button" onPress={() => void feed.refetch()}><Text style={styles.action}>Tekrar dene</Text></Pressable></>}
  </View>;
  return <Playlist key={feed.ownerId} groups={(params.scope === 'profile' || !!params.storyId) ? feed.groups : feed.automaticGroups} ownerId={feed.ownerId} userId={Number(params.userId)} storyId={Number(params.storyId)} suspended={feed.isError} profileOnly={(params.scope === 'profile' || !!params.storyId)} onClose={close} onRefresh={refresh} onSeen={onSeen} />;
}
function Playlist({ groups: incoming, ownerId, userId, storyId, profileOnly, suspended, onClose, onRefresh, onSeen }: { groups: FeedGroup[]; ownerId: number; userId: number; storyId: number; profileOnly: boolean; suspended: boolean; onClose: () => void; onSeen: (id: number) => void; onRefresh: () => Promise<unknown> }) {
  const [initial] = useState(() => {
    const groups = profileOnly ? incoming.filter(g => g.user.id === userId) : incoming;
    const position = initialPosition(groups, userId || undefined, storyId || undefined);
    return { order: groups.map(g => g.user.id), selection: position ? { userId: groups[position.group].user.id, storyId: groups[position.group].items[position.item].id, visit: 0 } : null };
  });
  const [selection, setSelection] = useState(initial.selection);
  const groups = initial.order.flatMap(id => { const group = incoming.find(g => g.user.id === id); return group ? [group] : []; });
  const groupIndex = groups.findIndex(g => g.user.id === selection?.userId), group = groups[groupIndex];
  const itemIndex = group?.items.findIndex(i => i.id === selection?.storyId) ?? -1, item = group?.items[itemIndex];
  const nextPosition = movePosition(groups, { group: groupIndex, item: itemIndex }, 1);
  const nextItem = nextPosition ? groups[nextPosition.group]?.items[nextPosition.item] : undefined;
  const nextId = nextItem?.id, nextKind = nextItem?.media_type;
  const [focused, setFocused] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const warm = useRef<{ id: number; media: WarmMedia } | null>(null);
  const takeWarm = useCallback((id: number) => {
    if (warm.current?.id !== id) return;
    const { media } = warm.current;
    warm.current = null;
    return media;
  }, []);
  const discardWarm = useCallback(() => {
    warm.current?.media.player?.release();
    warm.current = null;
  }, []);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => { setFocused(false); discardWarm(); };
  }, [discardWarm]));
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      setForeground(state === 'active');
      if (state !== 'active') discardWarm();
    });
    return () => sub.remove();
  }, [discardWarm]);
  useEffect(() => {
    if (!nextId || !nextKind || suspended || !focused || !foreground) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      if (AppState.currentState !== 'active') return;
      void preloadMedia(nextId, nextKind, abort.signal).then(media => {
        if (!media) return;
        void media.image?.catch(() => {});
        if (abort.signal.aborted || AppState.currentState !== 'active') { media.player?.release(); return; }
        discardWarm();
        warm.current = { id: nextId, media };
      }).catch(() => {});
    }, 350);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [nextId, nextKind, suspended, focused, foreground, discardWarm]);
  useEffect(() => {
    if (suspended || !item || (warm.current?.id !== item.id && warm.current?.id !== nextId)) discardWarm();
  }, [item, nextId, suspended, discardWarm]);
  function move(direction: -1 | 1) {
    const position = movePosition(groups, { group: groupIndex, item: itemIndex }, direction);
    if (!position) { onClose(); return; }
    const target = groups[position.group];
    setSelection(previous => ({ userId: target.user.id, storyId: target.items[position.item].id, visit: (previous?.visit || 0) + 1 }));
  }
  if (!item) return <View style={styles.empty}><StatusBar style="light" /><Text style={styles.notice}>Bu hikâye artık görüntülenemiyor.</Text><Pressable accessibilityRole="button" onPress={onClose}><Text style={styles.action}>Kapat</Text></Pressable></View>;
  function removed() {
    const all = groups.flatMap(g => g.items.map(i => ({ userId: g.user.id, storyId: i.id })));
    const position = all.findIndex(i => i.storyId === item.id);
    const next = all[position+1] || all[position-1];
    if (next) setSelection(previous => ({ ...next, visit: (previous?.visit || 0)+1 })); else onClose();
  }
  return <Slide key={`${ownerId}-${item.id}-${selection?.visit}`} ownerId={ownerId} group={group} item={item} index={itemIndex} onMove={move} onClose={onClose} onRefresh={onRefresh} onSeen={onSeen} onDeleted={removed} takeWarm={takeWarm} suspended={suspended} />;
}

function Slide({ ownerId, group, item, index, onMove, onClose, onRefresh, onSeen, onDeleted, takeWarm, suspended }: { ownerId: number; group: FeedGroup; item: StoryItem; index: number; onMove: (direction: -1 | 1) => void; onClose: () => void; onSeen: (id: number) => void; onRefresh: () => Promise<unknown>; onDeleted: () => void; takeWarm: (id: number) => WarmMedia | undefined; suspended: boolean }) {
  const insets = useSafeAreaInsets(), { width, height } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', event => setKeyboardHeight(event.endCoordinates.height));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const { width: stageWidth, height: stageHeight, top: stageTop } = storyFrame(width, height, insets, keyboardHeight);
  const [source, setSource] = useState<Awaited<ReturnType<typeof mediaSource>> | null>(null);
  const [prepared, setPrepared] = useState<WarmMedia>();
  const [ready, setReady] = useState(false), [error, setError] = useState(false), [attempt, setAttempt] = useState(0);
  const [chainOpen, setChainOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false), [interactionBusy, setInteractionBusy] = useState(false);
  const [held, setHeld] = useState(false), [focused, setFocused] = useState(true), [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [captionTime, setCaptionTime] = useState(0), [showCaptions, setShowCaptions] = useState(true);
  const softCaptions = item.captions && !item.captions.burnIn && item.captions.cues.length ? item.captions : null;
  const [progress] = useState(() => new Animated.Value(0));
  const videoEnded = useRef(false);
  const profileOpening = useRef(false);
  const [muted, setMuted] = useState(false);
  const [text, setText] = useState(''), [inputFocused, setInputFocused] = useState(false), [viewersOpen, setViewersOpen] = useState(false);
  const [liked, setLiked] = useState(item.liked_by_me), [liking, setLiking] = useState(false), [likeUncertain, setLikeUncertain] = useState(false);
  const [sending, setSending] = useState(false), [replyUncertain, setReplyUncertain] = useState(false), [notice, setNotice] = useState('');
  const [visit] = useState(() => createStoryVisit(item.id));
  const frameClock = useRef(0);
  const alive = useRef(true), seen = useRef(false), elapsed = useRef(0), advance = useRef(false), likeLock = useRef(false), sendLock = useRef(false);
  const replyAttempt = useRef<{ text: string; id: string } | null>(null);
  const [opacity] = useState(() => new Animated.Value(0)), [translate] = useState(() => new Animated.Value(0));
  const heldWidgets=useRef(new Set<string>());
  const [widgetHeld,setWidgetHeld]=useState(false);
  const widgetHold=useCallback((held:boolean,id='widget')=>{if(held)heldWidgets.current.add(id);else heldWidgets.current.delete(id);setWidgetHeld(heldWidgets.current.size>0);},[]);
  const own = ownerId === group.user.id;
  const chromeVisible = !held || menuOpen || viewersOpen || inputFocused;
  const paused = widgetHeld || held || !focused || !foreground || inputFocused || viewersOpen || chainOpen || menuOpen || interactionBusy || suspended || sending || error;
  const state = useRef({ ready, paused, onMove, stageWidth, left: (width - stageWidth) / 2 });
  useEffect(() => { state.current = { ready, paused, onMove, stageWidth, left: (width - stageWidth) / 2 }; }, [ready, paused, onMove, width, stageWidth]);
  useEffect(() => { Animated.timing(opacity, { toValue: 1, duration: 170, useNativeDriver: true }).start(); }, [opacity]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useFocusEffect(useCallback(() => { setFocused(true);if(profileOpening.current){profileOpening.current=false;advance.current=false;videoEnded.current=false;elapsed.current=0;frameClock.current=0;progress.setValue(0);setInteractionBusy(false);} return () => { setFocused(false); setHeld(false); }; }, [progress]));
  useEffect(() => { const sub = AppState.addEventListener('change', next => { setForeground(next === 'active'); setHeld(false); }); return () => sub.remove(); }, []);
  useEffect(() => {
    const abort = new AbortController();
    const warmed = attempt === 0 ? takeWarm(item.id) : undefined;
    let player = warmed?.player;
    void (async () => {
      const value = await mediaSource(item.id);
      if (warmed && value.headers.Authorization === warmed.source.headers.Authorization &&
          (await authorizeWarmMedia(warmed.source, abort.signal)) &&
          (!warmed.image || await warmed.image.catch(() => false))) {
        if (!abort.signal.aborted) setPrepared(warmed);
        return;
      }
      if (!abort.signal.aborted) {
        player?.release(); player = undefined;
        setSource(value);
      }
    })().catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => { abort.abort(); player?.release(); };
  }, [item.id, attempt, takeWarm]);
  useEffect(() => {
    if (!ready || paused || seen.current || own) return;
    const timer=setTimeout(()=>{
      seen.current=true;void visit.event('view');
      if (!item.seen) void markSeen(item.id).then(() => onSeen(item.id)).catch(() => { seen.current = false; });
    },300);
    return()=>clearTimeout(timer);
  }, [item.id,item.seen,ready,paused,own,onSeen,visit]);
  useEffect(() => {
    if (item.media_type !== 'image' || !ready || paused) return;
    frameClock.current = 0;
    let frame: number;
    const tick = (time: number) => {
      const delta = frameClock.current ? time - frameClock.current : 0; frameClock.current = time;
      elapsed.current = photoProgress(elapsed.current, delta, state.current.ready && !state.current.paused);
      progress.setValue(elapsed.current / PHOTO_DURATION_MS);
      if (!profileOpening.current && elapsed.current >= PHOTO_DURATION_MS && state.current.ready && !state.current.paused && !advance.current) { advance.current = true; void visit.event('forward'); state.current.onMove(1); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [item.media_type, ready, paused, progress, visit]);
  useEffect(() => {
    if (!profileOpening.current && item.media_type === 'video' && videoEnded.current && !paused && !advance.current) { advance.current = true; void visit.event('forward'); onMove(1); }
  }, [item.media_type, paused, onMove, visit]);
  function openProfile(userId:string) {
    if(profileOpening.current||suspended)return;
    if(!/^[1-9]\d{0,14}$/.test(userId)){setNotice('Profil açılamadı.');return;}
    // Lock synchronously: releasing a mention touch can also finish the story timer.
    profileOpening.current=true;advance.current=true;state.current.paused=true;
    setInteractionBusy(true);setHeld(false);
    try {router.push({pathname:'/appointment/detail',params:{id:userId}});}
    catch {profileOpening.current=false;advance.current=false;setInteractionBusy(false);setNotice('Profil açılamadı.');}
  }
  async function openInteraction(interaction: Pick<StickerInteraction, 'content'> & {id?:string}) {
    if (suspended || menuOpen || profileOpening.current) return;
    storyHaptic();
    setInteractionBusy(true);
    try {
      if(interaction.id)void visit.event(interaction.content.kind==='link'?'link':interaction.content.kind==='mention'?'mention':'sticker',interaction.id);
      if (interaction.content.kind === 'chain') { setChainOpen(true); return; }
      const target = interactionTarget(interaction);
      if (target.kind === 'profile') openProfile(String(target.id));
      else await openBrowserAsync(target.url, { toolbarColor: '#B55239', controlsColor: '#ffffff' });
    } catch { if (alive.current) setNotice('Sticker hedefi açılamadı.'); }
    finally { if (alive.current && !profileOpening.current) { setInteractionBusy(false); setHeld(false); } }
  }
  const trackedMove = (direction: -1 | 1) => { if(profileOpening.current)return;void visit.event(direction===1?'forward':'back'); onMove(direction); };
  const trackedClose = () => { if(profileOpening.current)return;storyHaptic(); void visit.event('exit'); onClose(); };
  const next = () => { if (profileOpening.current || advance.current || paused) return; advance.current = true; trackedMove(1); };
  // PanResponder retains these callbacks; ref reads happen only on gestures.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => PanResponder.create(viewerGestures({
    now: () => Date.now(), width: () => state.current.stageWidth, left: () => state.current.left, hold: setHeld,
    translate: value => translate.setValue(value),
    reset: () => { Animated.spring(translate, { toValue: 0, useNativeDriver: true }).start(); },
    close: trackedClose, move: direction => { if(profileOpening.current)return;storyHaptic(); void visit.event(direction===1?'forward':'back'); state.current.onMove(direction); },
  })));
  // Capture deliberate vertical drags from sticker/header children without
  // claiming their short taps. Pressable cancels its activation on termination.
  // Stored native callbacks read the current widget holds only on move events.
  // eslint-disable-next-line react-hooks/refs
  const [dismissPan] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => heldWidgets.current.size===0 && (gesture.dy > 18 || own && gesture.dy < -24) && Math.abs(gesture.dy) > Math.abs(gesture.dx)*1.2,
    onPanResponderGrant: () => setHeld(true),
    onPanResponderMove: (_, gesture) => translate.setValue(Math.max(0,gesture.dy)),
    onPanResponderRelease: (_, gesture) => { if (own && gesture.dy < -40) { storyHaptic(); setHeld(false); setViewersOpen(true); return; }
      setHeld(false);
      if (gesture.dy > 100 || (gesture.dy > 35 && gesture.vy > .8)) trackedClose();
      else Animated.spring(translate,{ toValue: 0, useNativeDriver: true }).start();
    },
    onPanResponderTerminate: () => { setHeld(false); Animated.spring(translate,{ toValue: 0, useNativeDriver: true }).start(); },
  }));
  async function like() {
    if (likeLock.current || likeUncertain) return; likeLock.current = true; setLiking(true); setNotice('');
    try { const value = await toggleLike(item.id); if (alive.current) { setLiked(value); storyHaptic(); } await onRefresh(); }
    catch { if (alive.current) { setLikeUncertain(true); setNotice('Beğeni doğrulanamadı. Hikâyeyi yeniden açarak kontrol et.'); } void onRefresh(); }
    finally { likeLock.current = false; if (alive.current) setLiking(false); }
  }
  async function send() {
    if (sendLock.current || item.replies_allowed === false || !text.trim() && !replyAttempt.current) return;
    replyAttempt.current ||= { text: text.trim(), id: `story-${item.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}` };
    sendLock.current = true; setSending(true); setNotice(''); Keyboard.dismiss();
    try { await sendStoryReply(ownerId, group.user, item, replyAttempt.current.text, group.serverOffsetMs, replyAttempt.current.id); if (alive.current) { replyAttempt.current = null; setReplyUncertain(false); storyHaptic('success'); setText(''); setNotice('Yanıt gönderildi'); setInputFocused(false); } }
    catch (error: any) { if (alive.current) { const status = error?.response?.status; const uncertain = replyUncertain || ![400,401,403,404,410,422,429].includes(status); setReplyUncertain(uncertain); if (!uncertain) replyAttempt.current = null; storyHaptic('error'); setNotice(status ? String(error.response.data?.message || 'Yanıt gönderilemedi.') : 'Gönderim doğrulanamadı. Aynı yanıtı güvenle tekrar deneyebilir veya mesajlarını kontrol edebilirsin.'); } }
    finally { sendLock.current = false; if (alive.current) setSending(false); }
  }
  const playback = { paused, muted, onReady: setReady, onProgress: (value: number) => progress.setValue(value), onTime: softCaptions || item.interactions?.some(interaction => interaction.animation) ? setCaptionTime : undefined, onEnd: () => { videoEnded.current = true; progress.setValue(1); next(); }, onError: () => setError(true) };
  // collapsable={false}: Android'de basili tutunca gizlenen katmanlar tasinmasin (son hikayede cokme).
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.root}>
    <StatusBar style="light" />
    <Animated.View {...dismissPan.panHandlers} style={{ opacity, transform: [{ translateY: translate }], width: stageWidth, height: stageHeight, marginTop: stageTop, alignSelf: 'center', backgroundColor: '#121212', borderRadius: STORY_UI.frameRadius, overflow: 'hidden' }}>
      {!error && (source || prepared) && (item.media_type === 'video' ?
        (prepared?.player ? <StoryPlayback key={attempt} player={prepared.player} {...playback} /> : <StoryVideo key={attempt} source={source!} {...playback} />) :
        <Image key={attempt} source={prepared?.source ?? source} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy={prepared ? 'memory' : 'none'} transition={120} onLoad={() => setReady(true)} onError={() => setError(true)} />)}
      {softCaptions && showCaptions && ready && !error && <CaptionOverlay captions={softCaptions} timeMs={captionTime} width={stageWidth} height={stageHeight} />}
      <View style={StyleSheet.absoluteFill} {...pan.panHandlers} accessible={false} />
      {ready && !error && !suspended && <StickerTargets timeMs={captionTime} storyId={item.id} ownerId={ownerId} own={own} active={foreground&&focused&&!suspended} onWidgetHold={widgetHold} items={item.interactions || []} width={stageWidth} height={stageHeight} onHold={setHeld} onOpen={interaction => void openInteraction(interaction)} />}
      {!ready && !error && <View pointerEvents="none" style={styles.center}><ActivityIndicator color="white" /></View>}
      {error && <View style={styles.center}><Text style={styles.notice}>Hikâye yüklenemedi.</Text><Pressable accessibilityRole="button" onPress={() => { void onRefresh().then(() => { if (alive.current) { setSource(null); setPrepared(undefined); progress.setValue(0); videoEnded.current = false; setReady(false); setError(false); setAttempt(n => n + 1); } }); }}><Text style={styles.action}>Tekrar dene</Text></Pressable></View>}
      <LinearGradient pointerEvents="none" colors={['#0009','transparent']} style={[styles.shade, { opacity: chromeVisible ? 1 : 0 }]} />
      <View collapsable={false} style={[styles.header, { opacity: chromeVisible ? 1 : 0 }]} pointerEvents={chromeVisible ? 'box-none' : 'none'} accessibilityElementsHidden={!chromeVisible} importantForAccessibility={chromeVisible ? 'auto' : 'no-hide-descendants'}>
        <View collapsable={false} style={styles.bars}>{group.items.map((story, i) => <View key={story.id} style={styles.track}>{i <= index && <Animated.View style={[styles.fill, { width: '100%', transformOrigin: 'left center', transform: [{ scaleX: i < index ? 1 : progress }] }]} />}</View>)}</View>
        <View collapsable={false} style={styles.identity}>
          <Pressable accessibilityRole="button" accessibilityLabel="Profili gör" style={styles.profileLink} onPress={() => openProfile(String(group.user.id))}>
            <StoryUserAvatar user={group.user} size={32}/>
            <Text numberOfLines={1} style={styles.profileName}>{group.user.username || group.user.name}</Text>
            {item.close_friends_only && <Ionicons name="star" color="#63bf82" size={16} />}
          </Pressable>
          {softCaptions && <Pressable accessibilityRole="button" accessibilityLabel="Altyazılar" accessibilityState={{ selected: showCaptions }} onPress={() => { storyHaptic(); setShowCaptions(v => !v); }} style={styles.icon}><Text style={{ color: showCaptions ? 'white' : '#aaa', fontWeight: '700' }}>CC</Text></Pressable>}
          {item.media_type === 'video' && <Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Sesi aç' : 'Sesi kapat'} onPress={() => { storyHaptic(); setMuted(v => !v); }} style={styles.icon}><Ionicons name={muted ? 'volume-mute' : 'volume-high'} color="white" size={21} /></Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel="Hikâye seçenekleri" onPress={() => { storyHaptic(); setHeld(false); Keyboard.dismiss(); setMenuOpen(true); }} style={styles.icon}><Ionicons name="ellipsis-horizontal" size={23} color="white" /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Hikâyeyi kapat" onPress={trackedClose} style={styles.icon}><Ionicons name="close" size={29} color="white" /></Pressable>
        </View>
      </View>
    </Animated.View>
    <View collapsable={false} pointerEvents={chromeVisible ? 'auto' : 'none'} accessibilityElementsHidden={!chromeVisible} importantForAccessibility={chromeVisible ? 'auto' : 'no-hide-descendants'} style={[styles.footer, { width: stageWidth, alignSelf: 'center', opacity: chromeVisible ? 1 : 0, paddingBottom: Math.max(insets.bottom, 10) }]}>
      {!!notice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
      {own ? <Pressable accessibilityRole="button" accessibilityLabel="Görüntüleyenler" onPress={() => setViewersOpen(true)} style={styles.viewers}><Ionicons name="eye-outline" color="white" size={22} /><Text style={styles.notice}>Görüntüleyenler</Text></Pressable> : <View style={styles.replyRow}>
        {item.replies_allowed !== false && <TextInput accessibilityLabel="Hikâyeye DM yanıtı" placeholder="Yanıt gönder…" placeholderTextColor="#ddd" value={text} maxLength={1500} editable={!sending && !replyUncertain} onChangeText={setText} onFocus={() => setInputFocused(true)} onBlur={() => setInputFocused(false)} style={styles.input} />}
        {item.replies_allowed !== false && text.trim() ? <Pressable accessibilityRole="button" accessibilityLabel="DM yanıtını gönder" disabled={sending || replyUncertain} onPress={() => void send()} style={styles.icon}>{sending ? <ActivityIndicator color="white" /> : <Ionicons name="send" size={25} color={replyUncertain ? '#777' : '#B55239'} />}</Pressable> : null}
        <Pressable accessibilityRole="button" accessibilityLabel={liked ? 'Beğeniyi kaldır' : 'Hikâyeyi beğen'} accessibilityState={{ selected: liked, disabled: liking || likeUncertain }} disabled={liking || likeUncertain} onPress={() => void like()} style={styles.icon}>{liking ? <ActivityIndicator color="white" /> : <Ionicons name={liked ? 'heart' : 'heart-outline'} color={liked ? '#B55239' : 'white'} size={29} />}</Pressable>
      </View>}
      {replyUncertain && <View style={{flexDirection:'row',alignItems:'center',justifyContent:'center'}}><Pressable accessibilityRole="button" accessibilityLabel="Aynı DM yanıtını tekrar gönder" disabled={sending} onPress={() => void send()}><Text style={styles.action}>{sending ? 'Kontrol ediliyor…' : 'Aynı yanıtla tekrar dene'}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => { onClose(); router.push('/messages'); }}><Text style={styles.action}>Mesajları kontrol et</Text></Pressable></View>}
    </View>
    {suspended && <View style={[styles.center,{ backgroundColor: '#000' }]}><Text style={styles.notice}>Bağlantı doğrulanamadı.</Text><Pressable onPress={() => void onRefresh()}><Text style={styles.action}>Tekrar dene</Text></Pressable><Pressable onPress={onClose}><Text style={styles.action}>Kapat</Text></Pressable></View>}
    {menuOpen && <StoryMenu ownerId={ownerId} user={group.user} item={item} onClose={() => setMenuOpen(false)} onDeleted={onDeleted} onNotice={setNotice} onOpenSource={async () => {
      const target = await getReshareTarget(item.id);
      if (!alive.current) return;
      setMenuOpen(false);
      if (target.kind === 'post') router.push({ pathname: '/post/detail', params: { id: String(target.id) } });
      else router.push({ pathname: '/story/viewer', params: { storyId: String(target.id), userId: String(target.userId) } });
    }} />}
    {chainOpen && !suspended && <ChainSheet storyId={item.id} ownerId={ownerId} onClose={() => setChainOpen(false)} />}
    {own && viewersOpen && <Statistics storyId={item.id} open onClose={() => setViewersOpen(false)} />}
  </KeyboardAvoidingView>;
}
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: STORY_UI.background }, empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, backgroundColor: '#000' }, emptyClose: { position: 'absolute', top: 55, right: 16, padding: 10 }, center: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', gap: 16 }, shade: { position: 'absolute', top: 0, left: 0, right: 0, height: 140 }, header: { position: 'absolute', top: 8, left: 10, right: 10 }, bars: { flexDirection: 'row', gap: 4 }, track: { height: 2.5, borderRadius: 2, backgroundColor: '#ffffff55', flex: 1, overflow: 'hidden' }, fill: { backgroundColor: '#fff', height: '100%' }, identity: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 54 }, avatar: { width: 32, height: 32, borderRadius: 16, overflow: 'hidden', backgroundColor: '#555', alignItems: 'center', justifyContent: 'center' }, profileLink: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }, profileName: { flexShrink: 1, color: 'white', fontSize: 13, lineHeight: 18, fontWeight: '600', includeFontPadding: false, textAlignVertical: 'center' }, username: { flex: 1, color: 'white', fontSize: 13, fontWeight: '600' }, icon: { padding: 8, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, footer: { flex: 1, justifyContent: 'center', paddingHorizontal: 14, paddingTop: 6 }, replyRow: { flexDirection: 'row', alignItems: 'center', gap: 5 }, input: { flex: 1, minHeight: 43, borderWidth: 1, borderColor: '#ffffff80', borderRadius: 24, color: 'white', paddingHorizontal: 17, fontSize: 14 }, viewers: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 9, padding: 10 }, notice: { color: '#eee', fontSize: 13, textAlign: 'center', paddingVertical: 5 }, action: { color: '#efb19e', fontSize: 14, textAlign: 'center', padding: 12 }, modal: { flex: 1, backgroundColor: '#0005' }, sheet: { height: '48%', backgroundColor: '#181818', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 38 }, viewerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 } });
