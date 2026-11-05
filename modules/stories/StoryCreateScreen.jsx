import { CLOSE_FRIENDS } from "../../app/src/theme/closeFriends";
import StoryGallery from './components/StoryGallery';
import { STORY } from './theme';
import { saveStoryExports } from './export/saveToDevice';
import StoryCameraScreen from './camera/StoryCameraScreen';
import useStoryCameraThumbnail from './camera/useStoryCameraThumbnail';
import StoryEditorScreen from './editor/StoryEditorScreen';
import { prepareEditorComposition } from './editor/prepareComposition';
import useStoryExport from './export/useStoryExport';
import VideoOverlayHost from './export/video/VideoOverlayHost';
import VideoExportPreview from './export/video/VideoExportPreview';
import PhotoExportHost from './export/PhotoExportHost';
import PhotoExportProgress from './export/PhotoExportProgress';
import PhotoExportPreview from './export/PhotoExportPreview';
import StoryExportScene from './components/StoryExportScene';
import { Image } from 'expo-image';
import { collectDraftSequence, mergeCurrentDocument, moveStoryDocument, publishStorySequence, MAX_STORY_SEQUENCE } from './core/sequence';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Alert } from "../../app/src/lib/feedback/store";
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as FileSystem from 'expo-file-system/legacy';
import MenuBottomSheet from '../../app/components/MenuBottomSheet';
import { createEditorState, createStoryDocument, newStoryId, storyEditorReducer, validateStoryDocument } from './core/document';
import { encodeStoryCaption } from './core/publish';
import { storyDraftRepository } from './storage/drafts';
import apiClient from '../../app/src/lib/apiClient';
import { queryClient } from '../../app/src/lib/queryClient';
export default function StoryCreateScreen({ onEditorComplete } = {}) {
  const {
    draft_id, source
  } = useLocalSearchParams();
  const [state, dispatch] = useReducer(storyEditorReducer, null, () => createEditorState(createStoryDocument()));
  const doc = state.document;
  const [phase, setPhase] = useState(draft_id || source === 'gallery' ? 'gallery' : 'camera');
  const [galleryOpened, setGalleryOpened] = useState(!!draft_id || source === 'gallery');
  const [galleryMotion] = useState(() => new Animated.Value(1));
  const exiting = useRef(false);
  useEffect(() => {
    if (phase !== 'gallery') return;
    galleryMotion.stopAnimation();
    galleryMotion.setValue(0.7);
    const animation = Animated.timing(galleryMotion, { toValue: 1, duration: 160, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [phase, galleryMotion]);
  const galleryBack = useRef(null);
  const cameraGalleryThumbnail = useStoryCameraThumbnail(phase === 'camera');
  const [documents, setDocuments] = useState([]);
  const [sequenceId, setSequenceId] = useState(newStoryId);
  const [exportJob, setExportJob] = useState(null);
  const [uploadLabel, setUploadLabel] = useState('');
  const [publicationError,setPublicationError]=useState(null);
  const confirmed = useRef(new Set());
  const histories = useRef({});
  const editorOutput = useRef(null);
  const storyExporter = useStoryExport(storyDraftRepository);
  const [photoReport, setPhotoReport] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const sequence = mergeCurrentDocument(documents, doc);
  const currentIndex = sequence.findIndex(item => item.id === doc.id);
  const openDocument = (item, source = sequence) => {
    histories.current[doc.id] = state;
    setDocuments(source);
    dispatch({
      type: 'restore',
      state: histories.current[item.id] ? {
        ...histories.current[item.id],
        document: item
      } : createEditorState(item)
    });
    setPhase('editor');
  };
  const loadSequence = (items, selected) => {
    const group = collectDraftSequence(items, selected).filter(item => item.publication?.status !== 'published');
    if (!group.length) return;
    setSequenceId(selected.sequenceId || newStoryId());
    setDocuments(group);
    dispatch({
      type: 'load',
      document: group[0]
    });
    setPhase('editor');
    setSheet(null);
  };
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(null),
    [drafts, setDrafts] = useState([]),
    [progress, setProgress] = useState(0);
  const insets = useSafeAreaInsets(),
    window = useWindowDimensions();
  const frameWidth = Math.min(window.width, Math.max(180, window.height - insets.top - insets.bottom - (phase === 'editor' ? 110 : 178)) * 9 / 16);
  const fail = error => Alert.alert('Hikâye', error?.response?.data?.message || error?.message || 'İşlem tamamlanamadı. Tekrar deneyebilirsin.');
  useEffect(() => {
    if (!draft_id) return;
    let active = true;
    storyDraftRepository.list().then(items => {
      const draft = items.find(item => item.id === draft_id);
      if (active && draft) loadSequence(items, draft);
    }).catch(fail);
    return () => {
      active = false;
    };
  }, [draft_id]);
  const selectAssets = assets => {
    if (phase === 'gallery') setGalleryOpened(true);
    const additions = assets.filter(asset => asset?.uri).slice(0, MAX_STORY_SEQUENCE - sequence.length).map(createStoryDocument);
    if (!additions.length) return;
    histories.current[doc.id] = state;
    const next = [...sequence, ...additions];
    setDocuments(next);
    dispatch({
      type: 'load',
      document: additions[0]
    });
    setPhase('editor');
  };
  const selectAsset = asset => selectAssets([asset]);
  const gallery = () => {
    if (busy) return;
    if (sequence.length >= MAX_STORY_SEQUENCE) {
      Alert.alert('Seçim sınırı', 'Bir seferde en fazla 10 hikâye ekleyebilirsin.');
      return;
    }
    setDocuments(sequence);
    setGalleryOpened(true);
    setPhase('gallery');
  };
  const openDrafts = async () => {
    try {
      setDrafts(await storyDraftRepository.list());
      setSheet('drafts');
    } catch (error) {
      fail(error);
    }
  };
  const removeCurrent = () => {
    const next = sequence.filter(item => item.id !== doc.id);
    setDocuments(next);
    setSheet(null);
    if (next.length) openDocument(next[Math.min(currentIndex, next.length - 1)], next);else {
      dispatch({
        type: 'load',
        document: createStoryDocument()
      });
      setPhase('gallery');
    }
  };
  const reorder = direction => setDocuments(moveStoryDocument(sequence, doc.id, direction));
  const setAudience = value => {
    setDocuments(sequence.map(item => ({
      ...item,
      audience: value
    })));
    dispatch({
      type: 'patch',
      patch: {
        audience: value
      }
    });
  };
  const saveDraft = async () => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setUploadLabel('Taslakların kaydediliyor');
    setProgress(0);
    try {
      await storyDraftRepository.saveSequence(sequence, sequenceId);
      setSheet(null);
      Alert.alert('Taslak kaydedildi', `${sequence.length} hikâye, sıralaması ve düzenlemeleriyle bu cihazda saklandı.`);
    } catch (error) {
      fail(error);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  const completeEditor = async ({ saveToDevice = false } = {}) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);setSheet(null);setPhotoReport(null);
    const snapshot = JSON.parse(JSON.stringify(sequence));
    try {
      const report = await storyExporter.run(snapshot, { sequenceId });
      const completed = snapshot.map((item,index) => report.results[index]?.status === 'success' ? report.results[index].document : item);
      setDocuments(completed);
      for (const result of report.results) if (result.status === 'success') {
        const action = { type: result.mediaType === 'video' ? 'attach-video-export' : 'attach-photo-export', documentId: result.documentId, artifact: result.artifact, sourceUri: result.document.media.uri, coverUri: result.document.media.coverUri };
        if (histories.current[result.documentId]) histories.current[result.documentId] = storyEditorReducer(histories.current[result.documentId], action);
        if (result.documentId === doc.id) dispatch(action);
      }
      const output = { schema: 'duyona.story.sequence', revision: 1, sequenceId, items: completed.map(prepareEditorComposition), exports: report.results.map(({index,documentId,status,mediaType,artifact,error,reason}) => ({index,documentId,status,mediaType,artifact,error,reason})) };
      output.photoExports = output.exports.filter(r => snapshot[r.index].media.type === 'image');
      output.videoExports = output.exports.filter(r => snapshot[r.index].media.type === 'video');
      editorOutput.current = output;setPhotoReport(report);
      if (saveToDevice) {
        const count = await saveStoryExports(report.results);
        Alert.alert('Galerine kaydedildi', `${count} medya, düzenlemeleriyle birlikte cihazına kaydedildi.`);
      } else setSheet('editor-review');
      try { await onEditorComplete?.(output); } catch (error) { fail(error); }
    } catch (error) { fail(error); }
    finally { locked.current = false;setBusy(false); }
  };
  const close = useCallback(() => {
    if (busy || exiting.current) return;
    if ((phase === 'camera' || phase === 'gallery') && sequence.length) {
      setPhase('editor');
      return;
    }
    if (sequence.length) setSheet('exit');
    else {
      exiting.current = true;
      if (router.canGoBack()) router.back(); else router.replace('/');
    }
  }, [busy, phase, sequence.length, setSheet]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (busy) return true;
      if (sheet) {
        if(sheet==='published'){router.replace('/');return true;}
        setSheet(null);
        return true;
      }
      if (phase === 'camera') {
        close();
        return true;
      }
      if (phase === 'editor') return false;
      if (galleryBack.current?.()) return true;
      if (sequence.length) {
        setSheet('exit');
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [busy, sheet, phase, sequence.length, close]);
  const publish = async () => {
    if (locked.current || !sequence.length) return;
    locked.current = true;
    setBusy(true);
    setProgress(0);
    setPublicationError(null);
    setSheet(null);
    setUploadLabel('Hikâyelerin hazırlanıyor');
    let working = sequence;
    const exportImage = document => new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        setExportJob(null);
        reject(new Error('Fotoğraf hazırlanamadı. Tekrar deneyebilirsin.'));
      }, 25000);
      setExportJob({
        document,
        resolve: uri => {
          clearTimeout(timeout);
          setExportJob(null);
          resolve(uri);
        },
        reject: error => {
          clearTimeout(timeout);
          setExportJob(null);
          reject(error);
        }
      });
    });
    try {
      working.forEach(validateStoryDocument);
      working = await storyDraftRepository.saveSequence(working, sequenceId);
      await publishStorySequence({
        documents: working,
        confirmed: confirmed.current,
        upload: async (document, index) => {
          setUploadLabel(`${index + 1} / ${working.length} hikâye paylaşılıyor`);
          const baked = document.media.type === 'image';
          const uri = baked ? await exportImage(document) : document.media.uri;
          const info = await FileSystem.getInfoAsync(uri);
          if (info.size > 30 * 1024 * 1024) throw new Error(`${index + 1}. medya 30 MB sınırını aşıyor. Daha kısa bir video seç.`);
          const ext = baked ? 'jpg' : uri.split('?')[0].match(/\.(mov|mp4|m4v)$/i)?.[1]?.toLowerCase() || 'mp4';
          const form = new FormData();
          form.append('media', {
            uri,
            name: `${document.id}.${ext}`,
            type: baked ? 'image/jpeg' : ext === 'mov' ? 'video/quicktime' : 'video/mp4'
          });
          form.append('caption', encodeStoryCaption(document, baked));
          form.append('audience', document.audience);
          form.append('close_friends_only', document.audience === 'close_friends' ? '1' : '0');
          const result = await apiClient.post('/stories', form, {
            headers: {
              'Content-Type': 'multipart/form-data'
            },
            timeout: 120000,
            onUploadProgress: event => setProgress(Math.round((index + (event.total ? event.loaded / event.total : 0)) / working.length * 100))
          });
          return result.data;
        },
        onConfirmed: async (document, result) => {
          working = working.map(item => item.id === document.id ? {
            ...item,
            publication: {
              status: 'published',
              storyId: result?.story?.id || result?.data?.id || result?.id
            }
          } : item);
          await storyDraftRepository.saveSequence(working, sequenceId);
        }
      });
      setProgress(100);
      queryClient.invalidateQueries({
        queryKey: ['stories']
      }).catch(() => {});
      for (const item of working) await storyDraftRepository.remove(item.id).catch(() => {});
      setSheet('published');
    } catch (error) {
      const pending = working.filter(item => !confirmed.current.has(item.id) && item.publication?.status !== 'published');
      if (!pending.length) {
        queryClient.invalidateQueries({ queryKey: ['stories'] }).catch(() => {});
        for (const item of working) await storyDraftRepository.remove(item.id).catch(() => {});
        setSheet('published');
        return;
      }
      let draftsSecured = false;
      if (pending.length) {
        setDocuments(pending);
        dispatch({
          type: 'load',
          document: pending[0]
        });
        try { await storyDraftRepository.saveSequence(pending, sequenceId); draftsSecured = true; } catch {}
      }
      queryClient.invalidateQueries({
        queryKey: ['stories']
      }).catch(() => {});
      setPublicationError({message:error?.response?.data?.message||error.message||'Bağlantını kontrol edip tekrar deneyebilirsin.',published:working.length-pending.length,remaining:pending.length,draftsSecured});
      setSheet('publish-error');
    } finally {
      setExportJob(null);
      locked.current = false;
      setBusy(false);
    }
  };
  return <GestureHandlerRootView style={s.root}>
    <Stack.Screen options={{
      gestureEnabled: false,
      headerShown: false
    }} />
    <StatusBar style={busy || phase === 'gallery' ? 'dark' : 'light'} />
    {(galleryOpened || phase === 'gallery') && <Animated.View style={[phase === 'gallery' ? s.root : { display: 'none' }, { opacity: galleryMotion }]} pointerEvents={phase === 'gallery' ? 'auto' : 'none'} accessibilityElementsHidden={phase !== 'gallery'} importantForAccessibility={phase === 'gallery' ? 'auto' : 'no-hide-descendants'}>
      <StoryGallery active={phase === 'gallery'} backActionRef={galleryBack} onSelect={selectAssets} onCamera={() => { setGalleryOpened(true); setPhase('camera'); }} onClose={close} onDrafts={openDrafts} remaining={MAX_STORY_SEQUENCE - sequence.length} />
    </Animated.View>}
    {phase === 'gallery' ? null : phase === 'camera' ? <StoryCameraScreen galleryThumbnail={cameraGalleryThumbnail} onCapture={selectAsset} onClose={close} onGallery={gallery} /> : <StoryEditorScreen key={doc.id} state={state} dispatch={dispatch} sequence={sequence} onOpenDocument={openDocument} onAddMedia={gallery} onClose={close} onSaveDraft={saveDraft} onSaveMedia={() => completeEditor({saveToDevice:true})} busy={busy} blocked={Boolean(sheet)} onNext={() => completeEditor()} onShare={audience => { if (audience) setAudience(audience); setSheet('share'); }} />}

    <PhotoExportHost renderer={storyExporter.photoRenderer} />
    <VideoOverlayHost renderer={storyExporter.videoOverlayRenderer} />
    {storyExporter.running && <PhotoExportProgress progress={storyExporter.progress} onCancel={storyExporter.cancel} />}
    {photoPreview && (photoPreview.mediaType === 'video' ? <VideoExportPreview result={photoPreview} onClose={() => setPhotoPreview(null)} /> : <PhotoExportPreview result={photoPreview} onClose={() => setPhotoPreview(null)} />)}
    {exportJob && <View pointerEvents="none" style={{
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: STORY.media
    }}><StoryExportScene key={exportJob.document.id} document={exportJob.document} width={frameWidth} onComplete={exportJob.resolve} onError={exportJob.reject} /></View>}
    {busy && !storyExporter.running && phase !== 'camera' && <View style={s.uploadOverlay}><ActivityIndicator color={STORY.brand} size="large" /><Text style={s.uploadTitle}>{uploadLabel || 'Hazırlanıyor…'}</Text><View style={s.uploadTrack}><View style={[s.uploadFill, {
          width: `${progress}%`
        }]} /></View><Text style={s.counter}>%{progress}</Text></View>}
    <MenuBottomSheet surfaceStyle={s.sheetSurface} titleStyle={s.sheetHeading} handleStyle={s.sheetHandle} visible={Boolean(sheet)} onClose={() => {if(!busy){if(sheet==='published')router.replace('/');else setSheet(null);}}} title={{
      'editor-review': 'Son bir göz at.',
      text: 'Yazını ekle',
      audience: 'Kimler görebilir?',
      share: 'Hikâyelerini paylaş',
      manage: 'Bu hikâyeyi yönet',
      exit: 'Hikâyen hazır mı?',
      drafts: 'Taslakların',
      published:'Hikâyen yayında.',
      'publish-error':publicationError?.published?'Bazı hikâyeler paylaşıldı.':'Paylaşım tamamlanamadı.'
    }[sheet]}>
      {sheet==='published'&&<View style={s.resultContent}><View style={[s.resultIcon, doc.audience === "close_friends" && { backgroundColor: CLOSE_FRIENDS.soft }]}><Ionicons name="checkmark" size={32} color={doc.audience === "close_friends" ? CLOSE_FRIENDS.primary : STORY.brand}/></View><Text accessibilityLiveRegion="polite" style={s.resultCopy}>Paylaştığın an, {doc.audience==='close_friends'?'yakın arkadaşlarınla':'seçtiğin hedef kitleyle'} buluştu.</Text><Pressable accessibilityRole="button" accessibilityLabel="Ana sayfaya dön" disabled={busy} style={s.primary} onPress={()=>router.replace('/')}><Text style={s.buttonText}>Ana sayfaya dön</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} style={s.sheetRow} onPress={()=>router.replace('/story')}><Text style={[s.sheetTitle,{textAlign:'center'}]}>Yeni bir hikâye oluştur</Text></Pressable></View>}
      {sheet==='publish-error'&&<View style={{gap:16}}><Text accessibilityRole="alert" style={s.sheetHint}>{publicationError?.message}</Text>{!!publicationError?.published&&<Text style={s.sheetTitle}>{publicationError.published} hikâye yayında, {publicationError.remaining} hikâye bekliyor.</Text>}<Text style={s.sheetHint}>{publicationError?.draftsSecured?'Kalan hikâyelerin taslakta korundu.':'Taslak kaydedilemedi. Düzenlemelerini korumak için bu ekranı kapatmadan tekrar dene.'} Tamamlanan hikâyeler tekrar paylaşılmaz.</Text><Pressable accessibilityRole="button" accessibilityLabel="Paylaşımı tekrar dene" disabled={busy} onPress={publish} style={[s.primary, doc.audience === "close_friends" && { backgroundColor: CLOSE_FRIENDS.primary }]}><Text style={s.buttonText}>Tekrar paylaş</Text><Ionicons name="refresh" size={20} color="#fff"/></Pressable><Pressable accessibilityRole="button" disabled={busy} style={s.sheetRow} onPress={()=>setSheet(null)}><Text style={s.sheetTitle}>Düzenlemeye dön</Text></Pressable></View>}
      {sheet === 'editor-review' && <View style={{ gap: 12 }}>
        <Text style={s.sheetHint}>Hikâyelerin seçtiğin sırayla paylaşılacak. Büyütmek için önizlemeye dokun.</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.previewStrip}>{photoReport?.results.map(result => <View key={result.documentId} style={{width:Math.min(180,window.width-64),gap:8}}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${result.index+1}. hikâyeyi önizle`} disabled={result.status!=='success'} onPress={() => setPhotoPreview(result)} style={s.previewScene}>
            {result.status==='success' ? <Image source={{uri:result.mediaType==='video'?result.artifact.coverUri:result.artifact.uri}} style={StyleSheet.absoluteFill} contentFit="cover"/> : <Ionicons name="alert-circle-outline" size={28} color={STORY.brand}/>}
            <View style={s.previewBadge}><Text style={s.thumbNumber}>{result.index+1}</Text></View>
            {result.mediaType==='video'&&result.status==='success'&&<View style={s.previewPlay}><Ionicons name="play" size={22} color="#fff"/></View>}
          </Pressable>
          <Text style={s.sheetHint}>{result.status==='success'?'Hazır':result.status==='cancelled'?'Hazırlama iptal edildi':'Yeniden hazırlanmalı'}</Text>
          {!!result.error&&<Text accessibilityRole="alert" style={s.sheetHint}>{result.error.message}</Text>}
        </View>)}</ScrollView>
        {!!(photoReport?.failed||photoReport?.cancelled||photoReport?.skipped)&&<Pressable accessibilityRole="button" style={s.sheetRow} onPress={() => completeEditor()}><Text style={s.sheetTitle}>Hazırlamayı tekrar dene</Text></Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel="Paylaşım seçeneklerine geç" disabled={photoReport?.successful!==sequence.length} style={[s.primary,photoReport?.successful!==sequence.length&&{opacity:.4}]} onPress={() => setSheet('share')}><Text style={s.buttonText}>Devam et</Text><Ionicons name="arrow-forward" size={20} color="#fff"/></Pressable>
        <Pressable accessibilityRole="button" style={s.sheetRow} onPress={() => setSheet(null)}><Text style={s.sheetTitle}>Düzenlemeye dön</Text></Pressable>
      </View>}
      {sheet === 'share' && <View style={{
        gap: 16
      }}>
        <View style={s.audienceSummary}><Ionicons name={doc.audience==='close_friends'?'star-outline':'people-outline'} size={22} color={doc.audience === "close_friends" ? CLOSE_FRIENDS.primary : STORY.brand}/><View style={{flex:1}}><Text style={[s.sheetTitle, doc.audience === "close_friends" && { color: CLOSE_FRIENDS.primary }]}>{doc.audience==='close_friends'?'Yakın arkadaşların görebilir':'Hesabının görünürlüğü uygulanır'}</Text><Text style={s.sheetHint}>{doc.audience==='close_friends'?'Yalnızca yakın arkadaş listendeki kişiler.':'Gizli hesapta onaylı takipçilerin; açık hesapta herkes.'}</Text></View></View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{
          gap: 8,
          paddingVertical: 4
        }}>{sequence.map((item, index) => <Pressable key={item.id} style={s.reviewThumb} onPress={() => {
            openDocument(item);
            setSheet(null);
          }}>
          {item.media.type === 'image' || item.media.previewUri ? <Image source={{
              uri: item.media.previewUri || item.media.uri
            }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Ionicons name="videocam" color="#fff" size={24} />}
          <View style={s.thumbBadge}><Text style={s.thumbNumber}>{index + 1}</Text></View>
        </Pressable>)}</ScrollView>
        {[['public', 'Hikâyen', 'Hesabının görünürlük ayarları uygulanır.', 'globe-outline'], ['close_friends', 'Yakın arkadaşlar', 'Yalnızca seçtiğin kişiler görür.', 'star-outline']].map(([value, title, hint, icon]) => <Pressable key={value} style={[s.visibilityRow, value === "close_friends" && { backgroundColor: CLOSE_FRIENDS.soft }]} onPress={() => setAudience(value)}><View style={[s.visibilityIcon, value === "close_friends" && { backgroundColor: CLOSE_FRIENDS.soft }]}><Ionicons name={icon} color={value === "close_friends" ? CLOSE_FRIENDS.primary : STORY.brand} size={23} /></View><View style={{
            flex: 1
          }}><Text style={[s.sheetTitle, value === "close_friends" && { color: CLOSE_FRIENDS.primary }]}>{title}</Text><Text style={s.sheetHint}>{hint}</Text></View><Ionicons name={doc.audience === value ? 'radio-button-on' : 'radio-button-off'} color={value === "close_friends" ? CLOSE_FRIENDS.primary : STORY.brand} size={23} /></Pressable>)}
        <Pressable onPress={() => {
          setSheet(null);
          router.push('/profile/close-friends');
        }}><Text style={{
            color: CLOSE_FRIENDS.primary,
            fontSize: 13
          }}>Yakın arkadaş listesini düzenle</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Hikâyeyi paylaş" disabled={busy || !sequence.length} onPress={publish} style={s.primary}><Text style={s.buttonText}>{sequence.length > 1 ? `${sequence.length} hikâyeyi paylaş` : 'Hikâyeyi paylaş'}</Text><Ionicons name="arrow-forward" size={20} color="#fff" /></Pressable>
        <Pressable onPress={saveDraft} style={{
          alignItems: 'center',
          paddingVertical: 12
        }}><Text style={s.sheetHint}>Şimdilik taslak olarak kaydet</Text></Pressable>
      </View>}
      {sheet === 'manage' && <View>
        <Text style={s.sheetHint}>{currentIndex + 1}. hikâye · {doc.media?.type === 'video' ? 'Video' : 'Fotoğraf'}</Text>
        <View style={{
          flexDirection: 'row',
          gap: 16
        }}><Pressable disabled={currentIndex <= 0} style={[s.sheetRow, {
            opacity: currentIndex <= 0 ? 0.3 : 1
          }]} onPress={() => reorder(-1)}><Text style={s.sheetTitle}>← Önceye taşı</Text></Pressable><Pressable disabled={currentIndex >= sequence.length - 1} style={[s.sheetRow, {
            opacity: currentIndex >= sequence.length - 1 ? 0.3 : 1
          }]} onPress={() => reorder(1)}><Text style={s.sheetTitle}>Sonraya taşı →</Text></Pressable></View>
        <Pressable style={s.sheetRow} onPress={saveDraft}><Text style={s.sheetTitle}>Tümünü taslak kaydet</Text></Pressable>
        <Pressable style={s.sheetRow} onPress={() => {
          setSheet(null);
          gallery();
        }}><Text style={s.sheetTitle}>Galeriden ekle</Text></Pressable>
        <Pressable style={s.sheetRow} onPress={removeCurrent}><Text style={{
            color: '#B42318',
            fontSize: 16
          }}>Bu hikâyeyi kaldır</Text></Pressable>
      </View>}
      {sheet === 'audience' && <>{[['public', 'Hikâyen', 'Hesabının mevcut görünürlük kuralları uygulanır.'], ['close_friends', 'Yakın arkadaşlar', 'Yalnızca yakın arkadaş listendeki kişiler.']].map(([value, title, subtitle]) => <Pressable key={value} style={s.sheetRow} onPress={() => {
          setAudience(value);
          setSheet(null);
        }}><Text style={[s.sheetTitle, value === "close_friends" && { color: CLOSE_FRIENDS.primary }]}>{title}{doc.audience === value ? ' ✓' : ''}</Text><Text style={s.sheetHint}>{subtitle}</Text></Pressable>)}<Pressable style={s.sheetRow} onPress={() => {
          setSheet(null);
          router.push('/profile/close-friends');
        }}><Text style={{ color: CLOSE_FRIENDS.primary }}>Yakın arkadaşlarını düzenle</Text></Pressable></>}
      {sheet === 'exit' && <><Pressable style={s.sheetRow} disabled={busy} onPress={saveDraft}><Text style={s.sheetTitle}>Taslak olarak kaydet</Text></Pressable><Pressable style={s.sheetRow} onPress={() => {
          setSheet(null);
          if (router.canGoBack()) router.back();else router.replace('/');
        }}><Text style={{
            color: '#B42318'
          }}>Kaydetmeden çık</Text></Pressable><Pressable style={s.sheetRow} onPress={() => setSheet(null)}><Text>Düzenlemeye devam et</Text></Pressable></>}
      {sheet === 'drafts' && <ScrollView>{!drafts.length && <Text style={s.sheetHint}>Henüz taslağın yok.</Text>}{drafts.filter((item, index, all) => !item.sequenceId || all.findIndex(d => d.sequenceId === item.sequenceId) === index).map(draft => <View key={draft.id} style={s.draftRow}><Pressable style={{
            flex: 1
          }} onPress={() => {
            loadSequence(drafts, draft);
          }}><Text style={s.sheetTitle}>{draft.sequenceId ? `${collectDraftSequence(drafts, draft).length} hikâyelik taslak` : draft.caption || (draft.media.type === 'video' ? 'Video hikâye' : 'Fotoğraf hikâye')}</Text><Text style={s.sheetHint}>{new Date(draft.updatedAt).toLocaleString('tr-TR')}</Text></Pressable><Pressable accessibilityLabel="Taslağı sil" style={{width:44,height:44,alignItems:'center',justifyContent:'center'}} onPress={() => Alert.alert('Taslak silinsin mi?', 'Bu taslaktaki düzenlemeler kaldırılacak.', [{text:'Vazgeç',style:'cancel'},{text:'Sil',style:'destructive',onPress:async () => {
            try {
              if (draft.sequenceId) await storyDraftRepository.removeSequence(draft.sequenceId);else await storyDraftRepository.remove(draft.id);
              setDrafts(await storyDraftRepository.list());
            } catch (error) {
              fail(error);
            }
          }}])}><Ionicons name="trash-outline" size={22} color="#B42318" /></Pressable></View>)}</ScrollView>}
    </MenuBottomSheet>
  </GestureHandlerRootView>;
}
const s = StyleSheet.create({
  resultContent:{gap:18,paddingVertical:12},
  resultIcon:{width:72,height:72,borderRadius:36,backgroundColor:STORY.soft,alignSelf:'center',alignItems:'center',justifyContent:'center'},
  resultCopy:{fontSize:15,lineHeight:23,color:STORY.muted,textAlign:'center',paddingHorizontal:12},
  sheetSurface:{backgroundColor:STORY.panel,borderTopLeftRadius:24,borderTopRightRadius:24},
  sheetHeading:{color:STORY.ink,fontSize:22,fontWeight:'500'},
  sheetHandle:{backgroundColor:STORY.line,width:34},
  previewStrip:{gap:12,paddingVertical:8},
  previewScene:{aspectRatio:9/16,backgroundColor:STORY.soft,overflow:'hidden',alignItems:'center',justifyContent:'center'},
  previewBadge:{position:'absolute',top:8,left:8,width:24,height:24,borderRadius:12,backgroundColor:STORY.brand,alignItems:'center',justifyContent:'center'},
  previewPlay:{position:'absolute',width:44,height:44,borderRadius:22,backgroundColor:STORY.glass,alignItems:'center',justifyContent:'center'},
  audienceSummary:{flexDirection:'row',gap:12,padding:16,borderRadius:16,backgroundColor:STORY.soft,alignItems:'center'},
  counter: {
    color: STORY.muted,
    fontSize: 11,
    marginTop: 2
  },
  filmstrip: {
    gap: 8,
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingVertical: 3
  },
  thumb: {
    width: 42,
    height: 58,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: STORY.media,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center'
  },
  thumbActive: {
    borderColor: '#E8BEA6'
  },
  thumbBadge: {
    position: 'absolute',
    left: 3,
    bottom: 3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: STORY.brand,
    alignItems: 'center',
    justifyContent: 'center'
  },
  thumbNumber: {
    fontSize: 10,
    color: '#fff',
    fontWeight: '700'
  },
  addThumb: {
    width: 42,
    height: 58,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#89747D',
    alignItems: 'center',
    justifyContent: 'center'
  },
  reviewThumb: {
    width: 54,
    height: 96,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: STORY.media,
    alignItems: 'center',
    justifyContent: 'center'
  },
  visibilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10
  },
  visibilityIcon: {
    width: 44,
    height: 44,
    borderRadius: 16,
    backgroundColor: STORY.soft,
    alignItems: 'center',
    justifyContent: 'center'
  },
  uploadOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: STORY.paper,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20
  },
  uploadTitle: {
    color: STORY.ink,
    fontSize: 18,
    fontWeight: '600'
  },
  uploadTrack: {
    width: '64%',
    height: 4,
    borderRadius: 2,
    backgroundColor: STORY.line,
    overflow: 'hidden'
  },
  uploadFill: {
    height: 4,
    backgroundColor: STORY.brand
  },
  root: {
    flex: 1,
    backgroundColor: STORY.media
  },
  header: {
    height: 52,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  brand: {
    fontFamily: 'TanPearl',
    color: '#EBD3C6',
    fontSize: 17,
    lineHeight: 30,
    paddingHorizontal: 8
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF14',
    alignItems: 'center',
    justifyContent: 'center'
  },
  active: {
    backgroundColor: STORY.brand
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  editorTools: {
    position: 'absolute',
    right: 12,
    gap: 10,
    zIndex: 5
  },
  controls: {
    marginTop: 'auto',
    paddingHorizontal: 20,
    gap: 12,
    paddingTop: 10
  },
  tools: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8
  },
  shareRow: {
    flexDirection: 'row',
    gap: 10
  },
  audience: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF12',
    borderRadius: 18,
    paddingVertical: 12
  },
  primary: {
    backgroundColor: STORY.brand,
    borderRadius: 24,
    minHeight: 48,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8
  },
  buttonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600'
  },
  textInput: {
    minHeight: 100,
    borderRadius: 18,
    backgroundColor: '#F4F5F7',
    padding: 16,
    fontSize: 22,
    color: STORY.ink,
    textAlignVertical: 'top'
  },
  sheetRow: {
    paddingVertical: 16,
    gap: 6
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: STORY.ink
  },
  sheetHint: {
    fontSize: 13,
    color: STORY.muted,
    lineHeight: 20
  },
  draftRow: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 16,
    alignItems: 'center'
  }
});
