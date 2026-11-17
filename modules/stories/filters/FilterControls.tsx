import StoryIcon from '../ui/StoryIcon';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import * as ImageManipulator from 'expo-image-manipulator';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { storyHaptic } from '../feedback/haptics';
import { FILTERS, type FilterName, type FilterSettings } from './model';
import FilteredPhoto from './FilteredPhoto';

const looks: Record<FilterName, { label: string; colors: readonly [string, string] }> = {
  Natural: { label: 'Orijinal', colors: ['#DFCFB9', '#739D85'] },
  Warm: { label: 'Sıcak', colors: ['#FFD39D', '#A75336'] },
  Cool: { label: 'Soğuk', colors: ['#C5E5FF', '#485F9B'] },
  Vintage: { label: 'Nostalji', colors: ['#E4D1A3', '#83765C'] },
  Cinematic: { label: 'Sinema', colors: ['#6CA6A3', '#252E40'] },
  'B&W': { label: 'Siyah beyaz', colors: ['#EEEEEE', '#333333'] },
};
export default function FilterControls({ value, onChange, onClose, uri }: {
  value: FilterSettings; onChange: (value: FilterSettings) => void; onClose: () => void;
  uri?: string; videoUri?: string;
}) {
  const strip = useRef<ScrollView>(null), dragging = useRef(false);
  const selectedPreset = useRef(value.preset);
  const [width,setWidth] = useState(0);
  const [thumbnail,setThumbnail] = useState<{source:string;uri:string}>();
  useEffect(()=>{
    if(!uri)return;
    let alive=true;
    void ImageManipulator.manipulateAsync(uri,[{resize:{width:96}}],{compress:.8,format:ImageManipulator.SaveFormat.JPEG})
      .then(result=>{if(alive)setThumbnail({source:uri,uri:result.uri});}).catch(()=>{});
    return()=>{alive=false;};
  },[uri]);
  const itemWidth = 74;
  useEffect(()=>{
    selectedPreset.current=value.preset;
    if(!dragging.current)strip.current?.scrollTo({x:FILTERS.indexOf(value.preset)*itemWidth,animated:true});
  },[value.preset,width]);
  function choose(preset: FilterName, fromScroll=false) {
    if(!fromScroll){dragging.current=false;strip.current?.scrollTo({x:FILTERS.indexOf(preset)*itemWidth,animated:true});}
    if (preset === selectedPreset.current) return;
    selectedPreset.current=preset;
    storyHaptic();
    onChange({ ...value, preset });
  }
  function scroll(offset:number){
    if(!dragging.current)return;
    choose(FILTERS[Math.max(0,Math.min(FILTERS.length-1,Math.round(offset/itemWidth)))],true);
  }
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
    <ScrollView ref={strip} testID="story-filter-strip" onLayout={event=>setWidth(event.nativeEvent.layout.width)} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" decelerationRate="fast" snapToInterval={itemWidth} snapToAlignment="start" disableIntervalMomentum scrollEventThrottle={16}
      onScrollBeginDrag={()=>{dragging.current=true;}}
      onScroll={event=>scroll(event.nativeEvent.contentOffset.x)}
      onScrollEndDrag={event=>scroll(event.nativeEvent.contentOffset.x)}
      onMomentumScrollEnd={event=>{scroll(event.nativeEvent.contentOffset.x);dragging.current=false;}}
      contentContainerStyle={{ paddingHorizontal:Math.max(0,(width-itemWidth)/2),paddingVertical:4 }}>
      {FILTERS.map(preset => {
        const selected = preset === value.preset, look = looks[preset];
        return <Pressable key={preset} accessibilityRole="button" accessibilityLabel={`${look.label} filtresi`} accessibilityState={{ selected }} onPress={() => choose(preset)} style={{ width:itemWidth, alignItems: 'center', gap: 5 }}>
          <View style={{ width: 60, height: 60, borderRadius: 30, borderWidth: selected ? 3 : 1, borderColor: selected ? '#FFFFFF' : '#ffffff66', padding: 3 }}>
            <View style={{ flex: 1, borderRadius: 26, overflow: 'hidden' }}>
              {thumbnail && thumbnail.source===uri ? <FilteredPhoto uri={thumbnail.uri} filter={{ ...value, preset }} contentFit="cover" style={{ width: '100%', height: '100%' }} /> : <LinearGradient colors={look.colors} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><StoryIcon name="image-outline" size={22} color="white" /></LinearGradient>}
              {selected && <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0004' }}><StoryIcon name="checkmark" size={22} color="white" /></View>}
            </View>
          </View>
          <Text numberOfLines={1} style={{ color: 'white', fontSize: 10, fontWeight: selected ? '700' : '400', textShadowColor: '#000', textShadowRadius: 3 }}>{look.label}</Text>
        </Pressable>;
      })}
    </ScrollView>
    <Pressable accessibilityRole="button" accessibilityLabel="Filtre seçimini bitir" onPress={() => { storyHaptic(); onClose(); }} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#0006', alignItems: 'center', justifyContent: 'center' }}><StoryIcon name="checkmark" size={22}/></Pressable>
  </View>;
}
