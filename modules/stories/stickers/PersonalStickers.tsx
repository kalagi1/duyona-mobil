import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PhotoAsset } from '../core/media';
import { canCreatePersonalSticker, personalStickers, savePersonalSticker } from './personal';
import { STICKER_STUDIO as S } from '../editor/stickerStudio';
import StoryIcon from '../ui/StoryIcon';
import { storyHaptic } from '../feedback/haptics';

export default function PersonalStickers({ ownerId, onUse }: { ownerId: number; onUse: (asset: PhotoAsset) => Promise<void> }) {
  const [items, setItems] = useState<PhotoAsset[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false), alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    void personalStickers(ownerId).then(value => { if (alive.current) setItems(value); })
      .catch(() => { if (alive.current) setError('Çıkartma koleksiyonu açılamadı.'); });
    return () => { alive.current = false; };
  }, [ownerId]);

  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    storyHaptic();
    setBusy(true); setError('');
    try { await action(); }
    catch (error) { if (alive.current) setError(error instanceof Error ? error.message : 'Çıkartma hazırlanamadı.'); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  }

  async function create() {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (picked.canceled || !alive.current) return;
    const item = await savePersonalSticker(ownerId, picked.assets[0].uri);
    if (alive.current) setItems(current => [item, ...current.filter(entry => entry.id !== item.id)]);
  }

  const supported = canCreatePersonalSticker();
  if (!supported && !items.length && !error) return null;
  return <View style={s.collection}>
    <View style={s.header}><Text style={s.title}>SADECE SANA AİT</Text>{busy && <ActivityIndicator color={S.accent} size="small" />}</View>
    <Text style={s.hint}>Fotoğrafların, kendi çıkartmaların.</Text>
    {!!error && <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.rail}>
      {supported && <Pressable accessibilityRole="button" accessibilityLabel="Fotoğraftan çıkartma oluştur" accessibilityState={{disabled:busy}} disabled={busy} onPress={() => void run(create)} style={[s.create,busy&&s.disabled]}><StoryIcon name="add" size={25} color={S.accent}/><Text style={s.createText}>Yeni oluştur</Text></Pressable>}
      {items.map((item, index) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Kişisel çıkartma ${index + 1} ekle`} accessibilityState={{disabled:busy}} disabled={busy} onPress={() => void run(() => onUse(item))} style={[s.item,busy&&s.disabled]}>
        <Image source={{ uri: item.uri }} resizeMode="contain" style={s.image} />
      </Pressable>)}
    </ScrollView>
  </View>;
}
const s = StyleSheet.create({
  collection:{width:'100%',gap:8,marginTop:6},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},title:{color:S.muted,fontSize:10,fontWeight:'700',letterSpacing:1.6},hint:{color:S.muted,fontSize:12},error:{color:S.accent,fontSize:12},
  rail:{gap:10,paddingVertical:5},create:{width:100,height:94,borderRadius:19,borderWidth:1,borderStyle:'dashed',borderColor:'#F0B59F55',backgroundColor:'#F0B59F08',alignItems:'center',justifyContent:'center',gap:9},createText:{color:S.accent,fontSize:11,fontWeight:'600'},item:{width:94,height:94,borderRadius:19,backgroundColor:S.card,alignItems:'center',justifyContent:'center'},image:{width:72,height:72},disabled:{opacity:.45},
});
