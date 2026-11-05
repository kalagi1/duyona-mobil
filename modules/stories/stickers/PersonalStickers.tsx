import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from 'react-native';
import type { PhotoAsset } from '../core/media';
import { canCreatePersonalSticker, personalStickers, savePersonalSticker } from './personal';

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
  return <View style={{ width: '100%', padding: 8, gap: 8 }}>
    <Text style={{ color: '#fff', fontWeight: '600' }}>Kişisel çıkartmalar</Text>
    {supported && <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run(create)} style={{ paddingVertical: 10 }}>
      <Text style={{ color: '#efb19e' }}>Fotoğraftan çıkartma oluştur</Text>
    </Pressable>}
    {busy && <ActivityIndicator color="#B55239" />}
    {!!error && <Text accessibilityLiveRegion="polite" style={{ color: '#efb19e' }}>{error}</Text>}
    <ScrollView horizontal keyboardShouldPersistTaps="handled">
      {items.map((item, index) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Kişisel çıkartma ${index + 1} ekle`} disabled={busy} onPress={() => void run(() => onUse(item))} style={{ padding: 8 }}>
        <Image source={{ uri: item.uri }} resizeMode="contain" style={{ width: 64, height: 64 }} />
      </Pressable>)}
    </ScrollView>
  </View>;
}
