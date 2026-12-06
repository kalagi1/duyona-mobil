import NetInfo from '@react-native-community/netinfo';
import { StoryFeedProvider } from '../viewer/useStoryFeed';
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useProfileQuery } from '../../../app/src/hooks/useAppQueries';
import { registerForcedLogoutTeardown } from '../../../app/src/services/sessionGuard';
import SnapshotRenderer, { type SnapshotControl } from '../export/SnapshotRenderer';
import { rebaseSessionComposition, completeCaptureDraft } from '../storage/captures';
import { publicationIO, publishError, storyFeedKey } from './api';
import { createPublicationQueue, type QueuedPublication } from './queue';
import { queuedJobs, saveJob, cleanupPublishedExport, cleanupCompletedJobs } from './storage';

type Context = { queue: ReturnType<typeof createPublicationQueue>; items: QueuedPublication[]; recoveryError: boolean; reload: () => void };
const PublicationContext = createContext<Context | null>(null);
export function usePublicationQueue() {
  const value = useContext(PublicationContext);
  if (!value) throw new Error('Story paylaşım kuyruğu hazır değil.');
  return value;
}
export default function PublicationProvider({ children, ready }: { children: ReactNode; ready: boolean }) {
  const renderer = useRef<SnapshotControl>(null), client = useQueryClient();
  const profile = useProfileQuery({ enabled: false, placeholderData: undefined }), id = Number((profile.data as any)?.id);
  const owner = (Platform.OS === 'ios' || Platform.OS === 'android') && Number.isSafeInteger(id) && id > 0 ? id : null;
  // The initializer stores this callback; the worker reads the ref only later.
  // eslint-disable-next-line react-hooks/refs
  const [queue] = useState(() => createPublicationQueue({
    initiallyOnline: false,
    io: signal => publicationIO(renderer, signal), save: saveJob, error: publishError, cleanup:cleanupPublishedExport,
    published: (ownerId, job) => { void completeCaptureDraft(job.composition.id, ownerId, job.composition.revision).catch(() => {}); void client.invalidateQueries({ queryKey: storyFeedKey(ownerId) }).catch(() => {}); },
  }));
  const items = useSyncExternalStore(queue.subscribe, queue.getSnapshot, queue.getSnapshot);
  const [recovery, setRecovery] = useState<{ owner: number; failed: boolean } | null>(null), [reload, setReload] = useState(0);
  const recoveryError = owner !== null && recovery?.owner === owner && recovery.failed;
  useEffect(() => {
    queue.setOwner(owner);
    let disposed = false;
    let corrupt=false;
    if (owner !== null) void queuedJobs(owner,()=>{corrupt=true;}).then(jobs => {
      if (!disposed) {
        queue.restore(jobs.map(job => ({ ...job, composition: rebaseSessionComposition(job.composition) })), owner);
        setRecovery({ owner, failed: corrupt });
        void cleanupCompletedJobs(owner).catch(()=>{});
      }
    }).catch(() => { if (!disposed) setRecovery({ owner, failed: true }); });
    return () => { disposed = true; queue.setOwner(null); };
  }, [owner, queue, reload]);
  useEffect(() => {
    queue.setForeground(ready && AppState.currentState === 'active');
    const sub = AppState.addEventListener('change', state => {
      // Navigation keeps working. OS suspension pauses safely; foreground
      // resumes using the same durable key and checks the server receipt first.
      if (state === 'background') queue.setForeground(false);
      if (state === 'active') queue.setForeground(ready);
    });
    const unregister = registerForcedLogoutTeardown(() => queue.setOwner(null));
    return () => { sub.remove(); unregister(); queue.setForeground(false); };
  }, [queue, ready]);
  useEffect(()=>NetInfo.addEventListener(state=>queue.setOnline(state.isConnected === true && state.isInternetReachable !== false)),[queue]);
  const size = items.find(item => item.phase === 'working')?.job.queue;
  return <PublicationContext.Provider value={{ queue, items, recoveryError: !!recoveryError, reload: () => setReload(n => n + 1) }}>
    <View style={styles.root}>
      {/* The existing renderer stays mounted beneath the opaque app surface.
          Its own captured view has no opacity/scale/offscreen tricks. */}
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
        <SnapshotRenderer ref={renderer} width={size?.width ?? 360} height={size?.height ?? 640} top={0} left={0} />
      </View>
      <View style={styles.root}><StoryFeedProvider ready={ready}>{children}</StoryFeedProvider></View>
    </View>
  </PublicationContext.Provider>;
}
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: '#fff' } });
