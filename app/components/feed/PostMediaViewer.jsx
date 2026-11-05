import { LinearGradient } from 'expo-linear-gradient';
import { router, usePathname } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, AppState, FlatList, Image, Platform, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View, findNodeHandle, useWindowDimensions } from "react-native";
import Modal from "../AppModal";
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import { prefetchMediaImages } from '../../src/lib/prefetchMediaImages';
import { mediaUrl } from '../../src/lib/feedMediaUrl';
import { parseTextPostCaption } from '../../src/lib/textPostLayout';
import { getMediaViewerEntries, getPostMediaEntries, isFullScreenPortrait, mediaPageIndex, mediaStartIndex, visibleMediaPageIndex } from '../../src/lib/postMediaFeed';
import { suspendPostVideos } from '../../src/lib/visiblePostVideo';
import ZoomableMedia from './ZoomableMedia';
import MediaVideoPlayer, { MediaVideoControls } from './MediaVideoPlayer';
import SheetOverlayHost, { dismissSheetOverlay } from '../SheetOverlayHost';
import MediaActionRail from './MediaActionRail';
import { MediaButton } from './MediaControls';
import CommentsSheet from '../comments/CommentsSheet';
import AvatarQuickActionsModal from '../AvatarQuickActionsModal';
import AvatarWithFallback from '../AvatarWithFallback';

function MediaPhoto({ uri, onRetry, onLoadingChange }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  return <View style={styles.fill}>
    <Image source={{ uri }} style={styles.fill} resizeMode="contain" accessibilityLabel="Gönderi görseli"
      onLoad={() => { setLoading(false); onLoadingChange?.(false); }} onError={() => { setLoading(false); setError(true); onLoadingChange?.(false); }} />
    {loading && <View pointerEvents="none" style={styles.center}><ActivityIndicator size="large" color="#FFFFFF" accessibilityLabel="Görsel yükleniyor" /></View>}
    {error && <View style={styles.center}><Text accessibilityRole="alert" style={styles.message}>Görsel yüklenemedi.</Text><MediaButton icon="refresh" label="Görseli yeniden yükle" onPress={onRetry} /></View>}
  </View>;
}

function MediaDetails({ post, onProfile, onFollow, onNavigate, expanded, onExpandChange, maxCaptionHeight }) {
  const { fontScale } = useWindowDimensions();
  const parsed = parseTextPostCaption(post.caption || post.content);
  const spoiler = [true, 1, '1'].includes(parsed.layout?.book?.isSpoiler);
  const [revealed, setRevealed] = useState(false);
  const anonymous = [true, 1, '1'].includes(post.is_anonymous) || post.anonymous === true;
  const caption = String(parsed.text || '');
  return <View>
    <TouchableOpacity accessibilityRole="button" disabled={anonymous} onPress={onProfile} onLongPress={onFollow} style={[styles.authorButton, { height: Math.max(38, 36 * fontScale) }]}>
      <AvatarWithFallback
        uri={anonymous ? null : mediaUrl(post.user?.profile_image || post.user?.avatar_url || post.user?.avatar || post.user?.profile_photo_url || post.user?.profile_photo)}
        label={anonymous ? 'D' : post.user?.name || post.user?.username || 'D'}
        style={styles.avatar}
        fallbackStyle={{ backgroundColor: '#242424' }}
        textStyle={styles.avatarInitial}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={styles.author}>{anonymous ? 'Rumuz' : post.user?.name || post.user?.username || 'Kullanıcı'}</Text>
        {!anonymous && post.user?.username && <Text numberOfLines={1} style={styles.metadata}>@{post.user.username}</Text>}
      </View>
      {!!post.created_at && <Text style={styles.metadata}>{new Date(post.created_at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}</Text>}
    </TouchableOpacity>
    <View style={{ height: expanded ? undefined : 40 * fontScale, marginTop: 4 }}>
      {spoiler && !revealed ? <TouchableOpacity accessibilityRole="button" onPress={() => setRevealed(true)}><Text numberOfLines={2} style={styles.caption}>Spoiler içeriyor · Görüntüle</Text></TouchableOpacity> : !!caption && (
        expanded ? <>
          <ScrollView style={{ maxHeight: maxCaptionHeight, flexGrow: 0 }} nestedScrollEnabled showsVerticalScrollIndicator>
            <Text style={styles.caption}>{caption.split(/(#[\p{L}\p{N}_]+)/u).map((part, index) => part.startsWith('#')
              ? <Text key={index} accessibilityRole="link" onPress={() => onNavigate({ pathname: '/discover', params: { hashtag: part.slice(1) } })} style={styles.hashtag}>{part}</Text> : part)}</Text>
          </ScrollView>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Açıklamayı daralt" accessibilityState={{ expanded: true }} onPress={() => onExpandChange(false)} style={styles.expandButton}>
            <Text style={styles.expandText}>Daha az göster</Text>
          </TouchableOpacity>
        </> : <TouchableOpacity accessibilityRole="button" accessibilityLabel="Açıklamanın tamamını göster" accessibilityState={{ expanded: false }} onPress={() => onExpandChange(true)} activeOpacity={0.8}>
          <Text style={styles.caption} numberOfLines={2} ellipsizeMode="tail">{caption}</Text>
        </TouchableOpacity>
      )}
    </View>
  </View>;
}

export default function PostMediaViewer({ posts, selection, onClose, onLoadMore, hasMore, onLike, onSave, onMore, onCommentCountChange, currentUserId }) {
  const window = useWindowDimensions();
  const pathname = usePathname();
  const [openedPath] = useState(pathname);
  useEffect(() => { if (pathname !== openedPath) onClose(); }, [pathname, openedPath, onClose]);
  const insets = useSafeAreaInsets();
  const { entries } = useMemo(() => getMediaViewerEntries(posts, selection), [posts, selection]);
  const [activeIndex, setActiveIndex] = useState(() => mediaStartIndex(entries, selection.postId, selection.path, selection.kind));
  const [viewport, setViewport] = useState({ width: window.width, height: window.height });
  const desktop = viewport.width >= 900;
  const stageWidth = Math.max(1, viewport.width - (desktop ? 340 : 0));
  const pageHeight = Math.max(1, viewport.height);
  const pageSize = pageHeight;
  const [appActive, setAppActive] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const [presented, setPresented] = useState(false);
  const [muted, setMuted] = useState(true);
  const footerSafeBottom = Math.max(insets.bottom, 8);
  const detailsHeight = Math.max(38, 36 * window.fontScale) + 4 + 40 * window.fontScale;
  const [revision, setRevision] = useState(0);
  const [commentsOpen, setCommentsOpen] = useState(window.width >= 900);
  const [followOpen, setFollowOpen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const loadingRef = useRef(false), mountedRef = useRef(true), listRef = useRef(null), closeRef = useRef(null);
  const index = Math.max(0, Math.min(activeIndex, entries.length - 1));
  const current = entries[index];
  const post = current?.post;
  const footerHeight = 12 + detailsHeight + 46 + (current?.kind === 'video' ? 76 : 0) + footerSafeBottom;
  const [sheetOpen, setSheetOpen] = useState(false);
  const [playback, setPlayback] = useState(null);
  const commentsBlocked = (!desktop && commentsOpen) || followOpen || sheetOpen;
  const [dimensions, setDimensions] = useState({});
  const [heldKey, setHeldKey] = useState(null);
  const [zoomKey, setZoomKey] = useState(null);
  const [zoomReset, setZoomReset] = useState(0);
  const currentKey = current?.key;
  const [expandedCaptionKey, setExpandedCaptionKey] = useState(null);
  const captionExpanded = !!currentKey && expandedCaptionKey === currentKey;
  const [mediaLoadingState, setMediaLoadingState] = useState(null);
  const mediaLoading = !!currentKey && (mediaLoadingState?.key !== currentKey || mediaLoadingState.loading);
  const onMediaLoadingChange = useCallback(loading => setMediaLoadingState(previous => previous?.key === currentKey && previous.loading === loading ? previous : { key: currentKey, loading }), [currentKey]);
  const onPlayerReady = useCallback(value => setPlayback(value ? { ...value, key: currentKey } : null), [currentKey]);
  const zoomed = zoomKey === currentKey && !!currentKey;
  const controlsHidden = (heldKey === currentKey || zoomed) && !!currentKey && appActive && !commentsBlocked;
  const onZoomChange = useCallback(value => setZoomKey(previous => value ? currentKey : previous === currentKey ? null : previous), [currentKey]);
  const onMediaTap = useCallback(() => {
    if (playback?.key === currentKey && !commentsBlocked) playback.setPaused(playback.player.playing);
  }, [playback, currentKey, commentsBlocked]);
  const onHoldChange = useCallback(holding => setHeldKey(holding ? currentKey : null), [currentKey]);
  const onDimensions = useCallback((width, height) => {
    if (!currentKey || !(width > 0 && height > 0)) return;
    setDimensions(previous => previous[currentKey]?.width === width && previous[currentKey]?.height === height
      ? previous : { ...previous, [currentKey]: { width, height } });
  }, [currentKey]);
  const mediaSize = dimensions[currentKey] || current;
  const immersive = !desktop && pageHeight > stageWidth && isFullScreenPortrait(mediaSize?.width, mediaSize?.height);
  const mediaTop = immersive ? 0 : Math.max(insets.top, 12) + 52;
  const mediaBottom = immersive ? 0 : desktop ? Math.max(insets.bottom, 16) : footerHeight + 8;
  const mediaHeight = Math.max(1, pageHeight - mediaTop - mediaBottom);
  useEffect(() => {
    if (current?.kind !== 'image') return;
    let cancelled = false;
    Image.getSize(mediaUrl(current.path), (width, height) => { if (!cancelled) onDimensions(width, height); }, () => {});
    return () => { cancelled = true; };
  }, [current?.kind, current?.path, onDimensions]);
  const navigate = useCallback(destination => { onClose(); setTimeout(() => router.push(destination), 350); }, [onClose]);
  const openProfile = () => {
    if (!post || [true, 1, '1'].includes(post.is_anonymous) || post.anonymous === true) return;
    const id = post.user?.id || post.user_id;
    if (id) navigate({ pathname: '/appointment/detail', params: { id: String(id) } });
  };
  const move = useCallback(delta => {
    if (commentsBlocked) return;
    const next = Math.max(0, Math.min(entries.length - 1, index + delta));
    listRef.current?.scrollToOffset({ offset: pageSize * next, animated: !reducedMotion });
  }, [commentsBlocked, entries.length, index, pageSize, reducedMotion]);

  useEffect(() => {
    mountedRef.current = true;
    const resume = suspendPostVideos();
    const subscription = AppState.addEventListener('change', state => setAppActive(state === 'active'));
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mountedRef.current) setReducedMotion(value); });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    return () => { mountedRef.current = false; subscription.remove(); motion.remove(); resume(); };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const visibility = () => setAppActive(!document.hidden);
    document.addEventListener('visibilitychange', visibility);
    return () => { document.body.style.overflow = before; document.removeEventListener('visibilitychange', visibility); };
  }, []);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const keydown = event => {
      if (event.key === 'Escape') { event.preventDefault(); if (sheetOpen) dismissSheetOverlay(); else if (followOpen) setFollowOpen(false); else if (commentsOpen) setCommentsOpen(false); else onClose(); return; }
      if (commentsBlocked || event.target?.matches?.('input,textarea,[contenteditable="true"]')) return;
      if (['ArrowUp', 'ArrowDown'].includes(event.key)) { event.preventDefault(); move(['ArrowUp', 'ArrowLeft'].includes(event.key) ? -1 : 1); }
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [commentsBlocked, commentsOpen, followOpen, sheetOpen, move, onClose]);

  // Only adjacent photos are prefetched; no background video decoders or full-file downloads.
  useEffect(() => {
    let cancelled = false;
    let cancelPrefetch;
    NetInfo.fetch().then(network => {
      if (cancelled || !network.isConnected || network.details?.isConnectionExpensive || network.type === 'cellular') return;
      cancelPrefetch = prefetchMediaImages([entries[index - 1], entries[index + 1]].filter(item => item?.kind === 'image').map(item => mediaUrl(item.path)));
    }).catch(() => {});
    return () => { cancelled = true; cancelPrefetch?.(); };
  }, [entries, index]);

  const loadMore = useCallback(async () => {
    if (!hasMore || !onLoadMore || loadingRef.current) return;
    loadingRef.current = true; setLoadingMore(true); setLoadFailed(false);
    try { await onLoadMore(); } catch { if (mountedRef.current) setLoadFailed(true); }
    finally { loadingRef.current = false; if (mountedRef.current) setLoadingMore(false); }
  }, [hasMore, onLoadMore]);
  const onViewableItemsChanged = useCallback(({ viewableItems }) => setActiveIndex(previous => visibleMediaPageIndex(viewableItems, previous)), []);
  const [viewabilityConfig] = useState({ itemVisiblePercentThreshold: 51 });
  const focusClose = () => {
    setPresented(true);
    if (Platform.OS === 'web') closeRef.current?.focus?.();
    else { const node = findNodeHandle(closeRef.current); if (node) AccessibilityInfo.setAccessibilityFocus(node); }
  };
  const rail = post && <MediaActionRail key={post.id} post={post} currentUserId={currentUserId} onLike={onLike} onSave={onSave}
    onNavigate={navigate} onComments={() => setCommentsOpen(value => desktop ? !value : true)} onProfile={openProfile} onFollow={() => setFollowOpen(true)}
    media={{ kind: current.kind, index: getPostMediaEntries([post]).findIndex(item => item.key === current.key) }} horizontal />;
  const details = post && <MediaDetails key={currentKey} expanded={captionExpanded} onExpandChange={value => setExpandedCaptionKey(value ? currentKey : null)} maxCaptionHeight={Math.max(40 * window.fontScale, Math.min(pageHeight * 0.45, pageHeight - footerHeight - Math.max(insets.top, 12) - 64))} post={post} onProfile={openProfile} onFollow={() => setFollowOpen(true)} onNavigate={navigate} />;
  const commentProps = { visible: true, postId: post?.id, commentsClosed: [true, 1, '1'].includes(post?.comments_closed),
    onClose: () => setCommentsOpen(false), onCommentCountChange: delta => onCommentCountChange?.(post.id, delta),
    onOpenUserProfile: user => navigate({ pathname: '/appointment/detail', params: { id: String(user.id) } }) };

  return <Modal visible animationType="none" presentationStyle="fullScreen" statusBarTranslucent navigationBarTranslucent onRequestClose={() => { if (sheetOpen) dismissSheetOverlay(); else if (followOpen) setFollowOpen(false); else if (commentsOpen && !desktop) setCommentsOpen(false); else onClose(); }} onShow={focusClose}>
    <StatusBar hidden />
    <GestureHandlerRootView style={styles.screen}>
      <View accessibilityViewIsModal style={styles.shell} onLayout={({ nativeEvent: { layout } }) => {
        if (layout.width > 0 && layout.height > 0) setViewport(previous => previous.width === layout.width && previous.height === layout.height ? previous : { width: layout.width, height: layout.height });
      }}>
        <View style={{ width: stageWidth, height: pageHeight }}>
          <FlatList ref={listRef} style={styles.screen} key={`${stageWidth}:${pageHeight}`} data={entries} keyExtractor={item => item.key}
            extraData={`${index}:${presented}:${appActive}:${muted}:${revision}:${commentsBlocked}:${mediaHeight}:${controlsHidden}:${immersive}:${mediaLoading}`}
            horizontal={false} initialScrollIndex={entries.length ? index : undefined}
            getItemLayout={(_, i) => ({ length: pageSize, offset: pageSize * i, index: i })}
            pagingEnabled snapToInterval={pageSize} decelerationRate="fast" disableIntervalMomentum
            showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} scrollEnabled={!commentsBlocked && !controlsHidden}
            removeClippedSubviews={false} initialNumToRender={1} maxToRenderPerBatch={2} windowSize={3}
            onViewableItemsChanged={onViewableItemsChanged} viewabilityConfig={viewabilityConfig}
            onScrollBeginDrag={() => setExpandedCaptionKey(null)}
            onMomentumScrollEnd={event => setActiveIndex(mediaPageIndex(event.nativeEvent.contentOffset.y, pageSize, entries.length))}
            onEndReached={loadMore} onEndReachedThreshold={1}
            renderItem={({ item }) => {
              const active = current?.key === item.key;
              return <View style={{ width: stageWidth, height: pageHeight, backgroundColor: '#000000' }}>
                <View style={[styles.mediaFrame, { top: mediaTop, bottom: mediaBottom }]}>
                {active && <ZoomableMedia key={item.key} width={stageWidth} height={mediaHeight}
                  mediaWidth={mediaSize?.width} mediaHeight={mediaSize?.height}
                  enabled={appActive && !commentsBlocked} onZoomChange={onZoomChange} onTap={onMediaTap}
                  onHoldChange={onHoldChange} resetToken={zoomReset} reducedMotion={reducedMotion}>
                {item.kind === 'video' ? active && presented && appActive
                  ? <MediaVideoPlayer externalGestures key={item.key} uri={mediaUrl(item.path)} poster={mediaUrl(item.post.video_thumbnail || item.post.thumbnail_path)} muted={muted} onPlayerReady={onPlayerReady} onLoadingChange={onMediaLoadingChange} blocked={commentsBlocked} onDimensions={onDimensions} onHoldChange={onHoldChange} controlsHidden={controlsHidden} />
                  : active && <View style={styles.center}><ActivityIndicator color="#FFFFFF" accessibilityLabel="Video hazırlanıyor" /></View>
                  : active && <MediaPhoto key={`${item.key}:${revision}`} uri={mediaUrl(item.path)} onLoadingChange={onMediaLoadingChange} onRetry={() => { onMediaLoadingChange(true); setRevision(value => value + 1); }} />}
                </ZoomableMedia>}
                </View>
                {active && mediaLoading && !controlsHidden && <View pointerEvents="none" style={styles.loadingCover}><ActivityIndicator size="large" color="#FFFFFF" accessibilityLabel="Medya yükleniyor" /></View>}
              </View>;
            }}
            ListEmptyComponent={<View style={[styles.center, { height: pageHeight }]}><Text style={[styles.message, styles.surfaceMessage]}>Gönderi silinmiş veya bu bağlamda erişilebilir medya kalmamış.</Text></View>} />
          {immersive && !controlsHidden && <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.55)', 'transparent']} style={[styles.topShade, { height: Math.max(insets.top, 12) + 100 }]} />}
          <View pointerEvents={controlsHidden ? "none" : "box-none"} accessibilityElementsHidden={controlsHidden} importantForAccessibility={controlsHidden ? "no-hide-descendants" : "auto"} style={[styles.header, controlsHidden && styles.hidden, { top: Math.max(insets.top, 12) }]}>
            <MediaButton buttonRef={closeRef} icon="close" label="Medya akışını kapat" onPress={onClose} />
            <Text accessibilityLiveRegion="polite" style={styles.counter}>{entries.length > 1 ? `${index + 1} / ${entries.length}` : ''}</Text>
            <View style={styles.headerActions}>
              {post && onMore && <MediaButton icon="ellipsis-horizontal" label="Gönderi seçenekleri" onPress={() => onMore(post)} />}
            </View>
          </View>
          {zoomed && !commentsBlocked && <View style={[styles.zoomReset, { top: Math.max(insets.top, 12) }]}>
            <MediaButton icon="contract-outline" label="Yakınlaştırmayı sıfırla" onPress={() => setZoomReset(value => value + 1)} />
          </View>}
          {!controlsHidden && entries.length > 1 && (desktop || Platform.OS === 'web') && <View pointerEvents="box-none" style={[styles.navigation, { top: mediaTop + mediaHeight / 2 - 22 }]}>
            <MediaButton icon="chevron-up" label="Önceki medya" disabled={index === 0 || commentsBlocked} onPress={() => move(-1)} />
            <MediaButton icon="chevron-down" label="Sonraki medya" disabled={index === entries.length - 1 || commentsBlocked} onPress={() => move(1)} />
          </View>}
          {!desktop && post && <>
            <LinearGradient colors={immersive ? ['transparent', 'rgba(0,0,0,0.65)', 'rgba(0,0,0,0.9)'] : ['#000000', '#000000']} pointerEvents={controlsHidden ? "none" : "auto"} accessibilityElementsHidden={controlsHidden} importantForAccessibility={controlsHidden ? "no-hide-descendants" : "auto"} style={[styles.footer, immersive && styles.overlayFooter, controlsHidden && styles.hidden, { paddingBottom: footerSafeBottom, height: captionExpanded ? undefined : footerHeight }]}>
              <View style={{ height: captionExpanded ? undefined : detailsHeight }}>{details}</View>
              <View style={styles.actions}>{rail}</View>
              {current?.kind === 'video' && <View style={styles.controlSlot}>
                {appActive && playback?.key === currentKey && <MediaVideoControls key={currentKey} playback={playback} muted={muted} onMute={() => setMuted(value => !value)} blocked={commentsBlocked} />}
              </View>}
              {loadingMore && <ActivityIndicator style={styles.paginationStatus} size="small" color="#FFFFFF" />}
              {loadFailed && hasMore && index === entries.length - 1 && <TouchableOpacity accessibilityRole="button" style={styles.paginationStatus} onPress={loadMore}><Text style={styles.linkText}>Tekrar dene</Text></TouchableOpacity>}
            </LinearGradient>
          </>}
          {desktop && current?.kind === 'video' && appActive && playback?.key === currentKey && <View pointerEvents={controlsHidden ? "none" : "auto"} style={[styles.desktopControls, { bottom: Math.max(insets.bottom, 8) }, controlsHidden && styles.hidden]}><MediaVideoControls key={currentKey} playback={playback} muted={muted} onMute={() => setMuted(value => !value)} blocked={commentsBlocked} /></View>}
        </View>
        {desktop && post && <View pointerEvents={controlsHidden ? "none" : "auto"} accessibilityElementsHidden={controlsHidden} style={[styles.sidePanel, controlsHidden && styles.hidden]}>
          <View style={styles.sideDetails}>{details}{rail}
            {loadingMore ? <ActivityIndicator color="#FFFFFF" /> : loadFailed && hasMore && index === entries.length - 1 && <TouchableOpacity accessibilityRole="button" onPress={loadMore} style={styles.link}><Text style={styles.linkText}>Tekrar dene</Text></TouchableOpacity>}
          </View>
          {[true, 1, '1'].includes(post.comments_closed) && <Text style={[styles.message, styles.surfaceMessage]}>Bu gönderi yorumlara kapalı.</Text>}
          {![true, 1, '1'].includes(post.comments_closed) && commentsOpen && <CommentsSheet key={post.id} {...commentProps} inline />}
        </View>}
        {!desktop && commentsOpen && post && <CommentsSheet key={post.id} {...commentProps} resizable />}
        <SheetOverlayHost onOpenChange={setSheetOpen} />
        {followOpen && post && <AvatarQuickActionsModal visible profile={post.user || { id: post.user_id }} currentUserId={currentUserId} onClose={() => setFollowOpen(false)} onOpenProfile={openProfile} />}
      </View>
    </GestureHandlerRootView>
  </Modal>;
}
const styles = StyleSheet.create({
  zoomReset: { position: "absolute", right: 16, zIndex: 20 },
  loadingCover: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center' },
  controlSlot: { height: 76 },
  paginationStatus: { position: 'absolute', right: 16, top: -24 },
  hidden: { opacity: 0 },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0 },
  overlayFooter: { backgroundColor: 'transparent' },
  screen: { flex: 1, backgroundColor: '#000000' }, shell: { flex: 1, flexDirection: 'row', backgroundColor: '#000000' },
  fill: { ...StyleSheet.absoluteFill }, center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 12 },
  message: { color: '#FFFFFF', padding: 24, textAlign: 'center' },
  surfaceMessage: { color: '#A6A6A6' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 44 },
  desktopControls: { position: 'absolute', left: 16, right: 16 },
  header: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counter: { color: '#B3B3B3', fontSize: 12, fontWeight: '500', fontVariant: ['tabular-nums'] },
  navigation: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' },
  mediaFrame: { position: 'absolute', left: 0, right: 0, overflow: 'hidden', backgroundColor: '#000000' },
  actions: { height: 46, paddingTop: 2 },
  avatar: { width: 38, height: 38, flexShrink: 0, borderRadius: 19, backgroundColor: '#242424', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarInitial: { color: '#F0B6A4', fontWeight: '700', fontSize: 16 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: '#000000' },
  authorButton: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 10 },
  author: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' }, metadata: { color: '#A6A6A6', fontSize: 11, lineHeight: 17 },
  caption: { color: '#F2F2F2', fontSize: 14, lineHeight: 20 }, hashtag: { color: '#F0B6A4' },
  expandButton: { minHeight: 30, justifyContent: 'center' }, expandText: { color: '#A6A6A6', fontSize: 12 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, link: { minHeight: 36, justifyContent: 'center' }, linkText: { color: '#F0B6A4', fontSize: 12, fontWeight: '600' },
  sidePanel: { width: 340, backgroundColor: '#000000' }, sideDetails: { padding: 16, paddingTop: 30, backgroundColor: '#000000' },
});
