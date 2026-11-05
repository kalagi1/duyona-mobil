import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import CameraScreen from '../camera/CameraScreen';
import CapturePreview from '../camera/CapturePreview';
import { createNativeCaptureRuntime } from '../media/nativeCapture';
import StoryIconButton from '../components/StoryIconButton';
import { STORY_NEXT as T } from '../theme/tokens';
import { createStoryExit } from '../navigation/exit';
import type { StoryDocument } from '../core/types';
import useStoryComposer from './useStoryComposer';
import { traceCamera } from '../camera/diagnostics';

export default function StoryComposerScreen({ source = 'camera' }: { source?: 'camera' | 'gallery' }) {
  const { state, send } = useStoryComposer(source);
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [entryPath] = useState(pathname);
  const screenActive = pathname === entryPath && state.foreground && !state.finished;
  const [runtime] = useState(createNativeCaptureRuntime);
  const [exit] = useState(() => createStoryExit(router));
  useEffect(() => runtime.retain(), [runtime]);
  useEffect(() => { if (state.finished) exit(); }, [state.finished, exit]);
  const captured = useCallback((document: StoryDocument) => send({ type: 'MEDIA_READY', document }), [send]);
  const preview = state.preview || state.documents[state.documents.length - 1];
  useEffect(() => { if (state.phase === 'PREVIEW' && state.preview) traceCamera('preview.opened', { kind: state.preview.media.kind, status: state.phase }); }, [state.phase, state.preview]);
  const retake = useCallback(() => {
    if (state.preview) void runtime.store.remove(state.preview.media.uri).catch(() => {});
    send({ type: 'RETAKE' });
  }, [state.preview, runtime, send]);
  useEffect(() => {
    if (!screenActive) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (state.exitRequested) send({ type: 'KEEP_EDITING' });
      else if (state.phase === 'PREVIEW') retake();
      else if (state.phase === 'EDITOR') send({ type: 'RETURN_TO_PREVIEW' });
      else send({ type: 'BACK' });
      return true;
    });
    return () => subscription.remove();
  }, [send, state.phase, state.exitRequested, retake, screenActive]);
  return <View testID="stories-next-composer" style={styles.root}>
    <Stack.Screen options={{ headerShown: false, gestureEnabled: false, contentStyle: { backgroundColor: T.background } }} />
    <StatusBar style="light" />
    {state.phase === 'GALLERY' ? <View testID="stories-next-gallery-shell" style={[styles.gallery, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <StoryIconButton label="Hikâyeyi kapat" icon="close" onPress={() => send({ type: 'CANCEL' })} />
        <Text accessibilityRole="header" style={styles.title}>Hikâyene ekle</Text>
        <StoryIconButton label="Kameraya dön" icon="camera-outline" onPress={() => send({ type: 'OPEN_CAMERA' })} />
      </View>
      <View style={styles.empty}><Ionicons name="images-outline" size={30} color={T.muted} /><Text style={styles.copy}>Galeri henüz kullanıma hazır değil.</Text></View>
    </View> : (state.phase === 'PREVIEW' || state.phase === 'EDITOR') && preview ? <CapturePreview key={preview.id} document={preview}
      active={screenActive && !state.exitRequested} editorPending={state.phase === 'EDITOR'}
      onRetake={retake} onClose={() => send({ type: 'CANCEL' })} onNext={() => send({ type: 'EDIT_PREVIEW' })}
      onReturn={() => send({ type: 'RETURN_TO_PREVIEW' })} verifyMedia={runtime.store.exists} /> : <CameraScreen runtime={runtime}
      active={screenActive && !state.exitRequested} onCapture={captured}
      onClose={() => send({ type: 'CANCEL' })} onGallery={() => send({ type: 'OPEN_GALLERY' })} />}
    {state.phase === 'EDITOR' && <View testID="stories-next-development-status" pointerEvents="none" style={[styles.developmentStatus, { top: insets.top + 60, left: insets.left + 16, right: insets.right + 16 }]}>
      <Text style={styles.developmentTitle}>Yeni Hikâye · Geliştirme</Text>
      <Text style={styles.developmentCopy}>Fotoğraf/video çekimi ve önizleme test edilebilir.</Text>
      <Text style={styles.developmentCopy}>Henüz hazır değil: galeri, editör, taslak kaydetme, dışa aktarma ve paylaşım.</Text>
    </View>}
    <Modal transparent visible={state.exitRequested} animationType="fade" onRequestClose={() => send({ type: 'KEEP_EDITING' })}>
      <View style={styles.confirm}><Text style={styles.title}>Çekimden çıkılsın mı?</Text><Text style={styles.copy}>Kaydedilmemiş çekim bu oturumla birlikte kapanacak.</Text>
        <Pressable accessibilityRole="button" onPress={() => send({ type: 'KEEP_EDITING' })} style={styles.confirmAction}><Text style={styles.title}>Devam et</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => send({ type: 'CONFIRM_EXIT' })} style={styles.confirmAction}><Text style={styles.danger}>Çık</Text></Pressable>
      </View>
    </Modal>
  </View>;
}
const styles = StyleSheet.create({
  developmentStatus: { position: 'absolute', borderRadius: 14, padding: 12, gap: 4, backgroundColor: '#111111CC' },
  developmentTitle: { color: T.foreground, fontSize: 12, fontWeight: '700' },
  developmentCopy: { color: T.muted, fontSize: 11, lineHeight: 16 },
  root: { flex: 1, backgroundColor: T.background }, gallery: { flex: 1 },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  title: { color: T.foreground, fontSize: 16, fontWeight: '600' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
  copy: { color: T.muted, fontSize: 14, textAlign: 'center', lineHeight: 21 },
  confirm: { flex: 1, backgroundColor: '#000000EE', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  confirmAction: { minHeight: 44, justifyContent: 'center' }, danger: { color: T.brand, fontSize: 16 },
});
