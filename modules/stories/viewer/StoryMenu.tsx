import { blockStoryAuthor, getStoryControls, setStoryControls, setResharePermission, type StoryControls } from './safety';
import Ionicons from '../ui/StoryIcon';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STORY_SHEET, STORY_UI } from '../config';
import { getCapabilities, publishError, storyFeedKey } from '../publish/api';
import { deleteStory, reportStory, setStoryAudience, withoutStory } from './management';
import { saveOwnStory } from './saveStory';
import type { FeedGroup, StoryItem, StoryUser } from './feed';
const reasons = ['Spam veya yanıltıcı içerik','Taciz veya zorbalık','Nefret söylemi','Uygunsuz içerik','Diğer'];
export default function StoryMenu({ ownerId, user, item, onClose, onDeleted, onNotice, onOpenSource }: { ownerId: number; user: StoryUser; item: StoryItem; onClose: () => void; onDeleted: () => void; onNotice: (message: string) => void; onOpenSource?: () => Promise<void> }) {
  const own = ownerId === user.id, client = useQueryClient();
  const insets = useSafeAreaInsets();
  const caps = useQuery({ queryKey: ['stories-v1','capabilities',ownerId], queryFn: ({ signal }) => getCapabilities(signal), enabled: own, retry: false, staleTime: 0 });
  const safety = useQuery({ queryKey: ['stories-v1','controls',ownerId,user.id], queryFn: ({ signal }) => getStoryControls(user.id,signal), retry: false, staleTime: 0 });
  const [mode, setMode] = useState<'main'|'delete'|'report'|'settings'|'block'>('main'), [busy, setBusy] = useState(false), [error, setError] = useState(''), [progress, setProgress] = useState<number | null>(null);
  const lock = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  async function run(action: () => Promise<void>) {
    if (lock.current) return; lock.current = true; setBusy(true); setError('');
    try { await action(); } catch (error) { if (alive.current) setError(publishError(error)); }
    finally { lock.current = false; if (alive.current) { setBusy(false); setProgress(null); } }
  }
  async function remove() {
    await deleteStory(ownerId, user.id, item.id);
    await client.cancelQueries({ queryKey: storyFeedKey(ownerId) });
    client.setQueryData<FeedGroup[]>(storyFeedKey(ownerId), groups => withoutStory(groups, item.id));
    client.removeQueries({ queryKey: ['stories-v1','viewers',ownerId,item.id] });
    void client.invalidateQueries({ queryKey: storyFeedKey(ownerId) });
    onDeleted();
  }
  function navigate(pathname: '/profile/close-friends' | '/profile/privacy' | '/appointment/detail') {
    onClose(); router.push(pathname === '/appointment/detail' ? { pathname, params: { id: String(user.id) } } : pathname);
  }
  async function block() {
    await blockStoryAuthor(user.id);
    await client.cancelQueries({ queryKey: storyFeedKey(ownerId) });
    client.setQueryData<FeedGroup[]>(storyFeedKey(ownerId), groups => groups?.filter(group => group.user.id !== user.id));
    void client.invalidateQueries({ queryKey: ['user-blocks'] });
    void client.invalidateQueries({ queryKey: storyFeedKey(ownerId) });
    if (alive.current) { onNotice('Kullanıcı engellendi'); onClose(); }
  }
  async function save() {
    setProgress(0);
    await saveOwnStory(ownerId,user.id,item,value => { if (alive.current) setProgress(value); });
    if (alive.current) { onNotice('Fotoğraflar’a kaydedildi'); onClose(); }
  }
  async function report(reason: string) {
    await reportStory(item.id,reason);
    if (alive.current) { onNotice('Şikâyetin alındı'); onClose(); }
  }
  async function preference(key: keyof Omit<StoryControls,'user_id'>) {
    if(!safety.data) return;
    const result=await setStoryControls(user.id,{[key]:!safety.data[key]});
    client.setQueryData(['stories-v1','controls',ownerId,user.id],result);
    if(key==='hidden' && result.hidden) client.setQueryData<FeedGroup[]>(storyFeedKey(ownerId),groups=>groups?.filter(group=>group.user.id!==user.id));
    if(key==='muted') client.setQueryData<FeedGroup[]>(storyFeedKey(ownerId),groups=>groups?.map(group=>group.user.id===user.id?{...group,muted:result.muted}:group));
    await client.invalidateQueries({queryKey:storyFeedKey(ownerId)});
    if(alive.current){onNotice('Hikâye tercihin kaydedildi');onClose();}
  }
  async function audience(value: 'public' | 'close_friends') {
    await setStoryAudience(item.id,value);
    await client.invalidateQueries({ queryKey: storyFeedKey(ownerId) });
    if (alive.current) { onNotice('Paylaşım ayarı güncellendi'); onClose(); }
  }
  return <Modal transparent animationType="slide" onRequestClose={() => { if (!busy) onClose(); }}><View style={s.backdrop}>
    <Pressable accessibilityRole="button" accessibilityLabel="Menüyü kapat" disabled={busy} style={{ flex: 1 }} onPress={onClose} />
    <View accessibilityViewIsModal style={[s.sheet,{paddingBottom:Math.max(18,insets.bottom)}]}><View style={s.handle} /><ScrollView style={{flexShrink:1}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {mode === 'main' && (own ? <>
        <MenuRow busy={busy} label="Sil" icon="trash-outline" onPress={() => setMode('delete')} danger />
        {Platform.OS === 'ios' && <MenuRow busy={busy} label="Kaydet" icon="download-outline" onPress={() => void run(save)} />}
        <MenuRow busy={busy} label="Paylaşım Ayarları" icon="options-outline" onPress={() => setMode('settings')} />
      </> : <>
        <MenuRow busy={busy} label="Kullanıcıyı engelle" icon="ban-outline" onPress={() => setMode('block')} danger />
        <MenuRow busy={busy} label="Şikâyet Et" icon="flag-outline" onPress={() => setMode('report')} danger />
        <MenuRow busy={busy} label="Profili gör" icon="person-outline" onPress={() => navigate('/appointment/detail')} />
      </>)}
      {mode === 'main' && item.can_reshare && Platform.OS === 'ios' && <MenuRow busy={busy} label="Hikâyende paylaş" icon="repeat-outline" onPress={() => {
        onClose(); router.push({ pathname: '/story/gallery', params: { reshareKind: 'story', reshareId: String(item.id) } });
      }} />}
      {mode === 'main' && item.has_reshare_source && onOpenSource && <MenuRow busy={busy} label="Kaynağı aç" icon="link-outline" onPress={() => void run(onOpenSource)} />}
      {mode === 'main' && safety.data && (own ? <MenuRow busy={busy} label={safety.data.replies_disabled ? 'Hikâye yanıtlarını aç' : 'Hikâye yanıtlarını kapat'} icon="chatbubble-outline" onPress={()=>void run(()=>preference('replies_disabled'))} /> : <>
        <MenuRow busy={busy} label={safety.data.muted ? 'Sessizden çıkar' : 'Hikâyelerini sessize al'} icon="volume-mute-outline" onPress={()=>void run(()=>preference('muted'))} />
        <MenuRow busy={busy} label={safety.data.hidden ? 'Hikâyelerini yeniden göster' : 'Bu kişinin hikâyelerini görme'} icon="eye-off-outline" onPress={()=>void run(()=>preference('hidden'))} />
        <MenuRow busy={busy} label={safety.data.hide_from ? 'Hikâyemi bu kişiye göster' : 'Hikâyemi bu kişiden gizle'} icon="lock-closed-outline" onPress={()=>void run(()=>preference('hide_from'))} />
      </>)}
      {mode === 'block' && <>
        <Text style={s.title}>Bu kullanıcı engellensin mi?</Text>
        <MenuRow busy={busy} label="Engelle" icon="ban-outline" onPress={() => void run(block)} danger />
        <MenuRow busy={busy} label="Vazgeç" icon="arrow-back" onPress={() => setMode('main')} />
      </>}
      {mode === 'delete'  && <><Text style={s.title}>Hikâye silinsin mi?</Text><MenuRow busy={busy} label="Sil" icon="trash-outline" onPress={() => void run(remove)} danger /><MenuRow busy={busy} label="Vazgeç" icon="arrow-back" onPress={() => setMode('main')} /></>}
      {mode === 'report' && <><Text style={s.title}>Şikâyet Et</Text>{reasons.map(reason => <MenuRow key={reason} busy={busy} label={reason} icon="flag-outline" onPress={() => void run(() => report(reason))} />)}</>}
      {mode === 'settings' && <><Text style={s.title}>Paylaşım Ayarları</Text>
        {caps.data?.ownerId === ownerId && caps.data.audienceUpdate && <>
          <MenuRow busy={busy} label={`Hikâyen · ${caps.data.publicLabel}`} icon={!item.close_friends_only ? 'radio-button-on' : 'radio-button-off'} onPress={() => void run(() => audience('public'))} />
          <MenuRow busy={busy} label="Yakın Arkadaşlar" icon={item.close_friends_only ? 'radio-button-on' : 'radio-button-off'} onPress={() => void run(() => audience('close_friends'))} />
        </>}
        {typeof item.resharing_allowed === 'boolean' && <MenuRow busy={busy} label={item.resharing_allowed ? 'Yeniden paylaşım iznini kaldır' : 'Yeniden paylaşıma izin ver'} icon="repeat-outline" onPress={() => void run(async () => {
          await setResharePermission(item.id, !item.resharing_allowed);
          await client.invalidateQueries({ queryKey: storyFeedKey(ownerId) });
          if (alive.current) onClose();
        })} />}
        <MenuRow busy={busy} label="Yakın arkadaşlarını düzenle" icon="star-outline" onPress={() => navigate('/profile/close-friends')} />
        <MenuRow busy={busy} label="Hesap gizliliği" icon="lock-closed-outline" onPress={() => navigate('/profile/privacy')} />
      </>}
      {busy && <View style={s.loading}><ActivityIndicator color="#B55239" />{progress !== null && <Text style={s.label}>%{Math.round(progress*100)}</Text>}</View>}
      {!!error && <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
      {!busy && <Pressable accessibilityRole="button" onPress={onClose} style={s.row}><Text style={[s.label,{ textAlign: 'center' }]}>Kapat</Text></Pressable>}
    </ScrollView></View>
  </View></Modal>;
}
function MenuRow({ busy, label, icon, onPress, danger }: { busy: boolean; label: string; icon: React.ComponentProps<typeof Ionicons>['name']; onPress: () => void; danger?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={s.row}><Ionicons name={icon} size={22} color={danger ? '#ef8774' : 'white'} /><Text style={[s.label,danger && { color: '#ef8774' }]}>{label}</Text></Pressable>;
}

const s = StyleSheet.create({ backdrop: { flex: 1, backgroundColor: '#0006' }, sheet: { ...STORY_SHEET, maxHeight: '85%', paddingHorizontal: 20 }, handle: { alignSelf: 'center', width: 34, height: 4, borderRadius: 3, backgroundColor: STORY_UI.border, marginTop: 9, marginBottom: 10 }, row: { minHeight: 52, flexDirection: 'row', gap: 16, alignItems: 'center', paddingVertical: 12 }, label: { flex: 1, color: 'white', fontSize: 15 }, title: { color: 'white', fontSize: 16, fontWeight: '600', textAlign: 'center', paddingVertical: 14 }, error: { color: '#efb19e', textAlign: 'center', paddingVertical: 12 }, loading: { flexDirection: 'row', gap: 12, paddingVertical: 12 } });
