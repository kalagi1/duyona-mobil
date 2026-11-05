import { STORY } from '../theme';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import StoryEditorDrawer from './StoryEditorDrawer';
import { createSticker, DUYONA_STICKER_GROUPS, VISUAL_STICKER_NOTE } from './stickers';
import { EMOJI_GROUPS, RECENT_EMOJI_KEY, normalizeRecentEmoji, rememberEmoji, searchEmoji } from './emojiCatalog';
import { searchMentionUsers, searchStoryLocations } from '../services/stickerSearch';
import { newStoryId } from '../core/document';

const CATEGORIES = [
  ['emoji','Emoji','happy-outline'], ['gif','GIF','play-outline'], ['location','Konum','location-outline'],
  ['mention','Mention','at-outline'], ['date','Tarih / saat','time-outline'], ['poll','Anket · Görsel','stats-chart-outline'],
  ['question','Soru · Görsel','chatbubble-outline'], ['quiz','Quiz · Görsel','help-circle-outline'], ['duyona','Duyona','leaf-outline'],
];
let recentWrite = Promise.resolve();
function persistRecentEmoji(emoji) {
  recentWrite = recentWrite.then(async () => {
    const raw = await AsyncStorage.getItem(RECENT_EMOJI_KEY);
    let stored = []; try { stored = raw ? JSON.parse(raw) : []; } catch { /* Recover a damaged local list. */ }
    await AsyncStorage.setItem(RECENT_EMOJI_KEY, JSON.stringify(rememberEmoji(stored, emoji)));
  }).catch(() => {});
}
function Choice({ label, active, disabled, icon, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:!!active,disabled:!!disabled}} disabled={disabled} onPress={onPress} style={[s.choice,active&&s.active,disabled&&s.disabled]}>
    {icon&&<Ionicons name={icon} size={18} color={active ? STORY.white : STORY.ink}/>}<Text style={[s.choiceText,active&&s.choiceTextActive]}>{label}{disabled?' · Yakında':''}</Text>
  </Pressable>;
}
function VisualForm({ kind, initial, onAdd }) {
  const [question,setQuestion]=useState(initial?.question||'');
  const [options,setOptions]=useState(initial?.options?.length?initial.options:kind==='poll'?['Evet','Hayır']:['','']);
  const [correctIndex,setCorrectIndex]=useState(initial?.correctIndex??0),[error,setError]=useState('');
  const add=()=>{try{onAdd({mode:'visual',question,options,correctIndex});}catch(e){setError(e.message);}};
  return <View style={s.form}>
    <Text style={s.note}>{VISUAL_STICKER_NOTE}</Text>
    <TextInput accessibilityLabel="Sticker sorusu" multiline maxLength={120} value={question} onChangeText={setQuestion} placeholder="Sorunu yaz…" placeholderTextColor="#A69B97" style={[s.input,s.question]}/>
    {kind!=='question'&&options.map((option,index)=><View key={index} style={s.optionRow}>
      {kind==='quiz'&&<Pressable accessibilityRole="radio" accessibilityLabel={`${index+1}. seçenek doğru cevap`} accessibilityState={{checked:correctIndex===index}} onPress={()=>setCorrectIndex(index)} style={s.check}><Ionicons name={correctIndex===index?'checkmark-circle':'ellipse-outline'} size={22} color={correctIndex===index?'#9BC2A5':'#A69B97'}/></Pressable>}
      <TextInput accessibilityLabel={`${index+1}. cevap seçeneği`} value={option} onChangeText={text=>setOptions(old=>old.map((value,i)=>i===index?text:value))} maxLength={48} placeholder={`${index+1}. seçenek`} placeholderTextColor="#A69B97" style={[s.input,s.option]}/>
    </View>)}
    {kind==='quiz'&&<View style={s.inline}>
      {options.length<4&&<Choice label="Seçenek ekle" icon="add" onPress={()=>setOptions(old=>[...old,''])}/>}
      {options.length>2&&<Choice label="Son seçeneği kaldır" onPress={()=>{setOptions(old=>old.slice(0,-1));setCorrectIndex(old=>Math.min(old,options.length-2));}}/>}
    </View>}
    {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel="Görsel sticker ekle" onPress={add} style={s.add}><Text style={s.addText}>Görsel olarak ekle</Text></Pressable>
  </View>;
}
export default function StoryStickerDrawer({geometry,onClose,onAdd,editingLayer}) {
  const initialKind=editingLayer?.stickerType==='time'?'date':editingLayer?.stickerType||'emoji';
  const [kind,setKind]=useState(initialKind),[query,setQuery]=useState(''),[emojiGroup,setEmojiGroup]=useState('favorites'),[recent,setRecent]=useState([]);
  const [results,setResults]=useState([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[searched,setSearched]=useState(false),[request,setRequest]=useState(null);
  const searchSequence=useRef(0);
  useEffect(()=>{let active=true;AsyncStorage.getItem(RECENT_EMOJI_KEY).then(raw=>{if(active)setRecent(old=>normalizeRecentEmoji([...old,...normalizeRecentEmoji(raw?JSON.parse(raw):[])]));}).catch(()=>{});return()=>{active=false;};},[]);
  useEffect(()=>{
    const text=kind==='mention'?query:kind==='location'?request?.query:'';
    const seq=++searchSequence.current,controller=new AbortController();
    if(!text||text.trim().length<2)return()=>controller.abort();
    let active=true,timeout;
    const timer=setTimeout(async()=>{
      setLoading(true);setError('');setSearched(true);
      timeout=setTimeout(()=>controller.abort(),12000);
      try{const items=await(kind==='mention'?searchMentionUsers(text,controller.signal):searchStoryLocations(text,controller.signal));if(active&&searchSequence.current===seq)setResults(items);}
      catch(e){if(active&&searchSequence.current===seq){setResults([]);setError(controller.signal.aborted?'Arama zaman aşımına uğradı. Tekrar dene.':e?.response?.data?.message||e.message||'Arama tamamlanamadı.');}}
      finally{clearTimeout(timeout);if(active&&searchSequence.current===seq)setLoading(false);}
    },kind==='mention'?350:0);
    return()=>{active=false;clearTimeout(timer);clearTimeout(timeout);controller.abort();};
  },[kind,query,request]);
  const changeKind=next=>{setKind(next);setQuery('');setRequest(null);setResults([]);setError('');setSearched(false);setLoading(false);};
  const updateQuery=text=>{setQuery(text);setResults([]);setError('');setSearched(false);setLoading(false);if(kind==='location')setRequest(null);};
  const add=(type,value)=>{
    const sticker=createSticker(editingLayer?.id||newStoryId(),type,value);
    if(type==='emoji'){
      const updated=rememberEmoji(recent,value);setRecent(updated);
      persistRecentEmoji(value);
    }
    onAdd(sticker);
  };
  const findPlaces=()=>{if(query.trim().length>=2&&!loading)setRequest({query:query.trim(),id:Date.now()});};
  const visual=['poll','question','quiz'].includes(kind);
  return <StoryEditorDrawer title={editingLayer?'Sticker düzenle':'Sticker'} geometry={geometry} onClose={onClose} dismissOnBackdrop>
    {!visual&&<View style={s.search}>
      <Ionicons name="search-outline" size={18} color="#C7BEB9"/>
      <TextInput accessibilityLabel={kind==='mention'?'Kullanıcı adı ara':kind==='location'?'Konum ara':'Sticker ara'} value={query} onChangeText={updateQuery} autoCapitalize="none" autoCorrect={false} maxLength={120} placeholder={kind==='mention'?'Kullanıcı adı ara':kind==='location'?'Şehir veya yer adı ara':'Sticker ara'} placeholderTextColor="#A69B97" style={s.searchInput} returnKeyType="search" onSubmitEditing={kind==='location'?findPlaces:undefined}/>
      {kind==='location'&&<Pressable accessibilityRole="button" accessibilityLabel="Konumları getir" disabled={loading||query.trim().length<2} onPress={findPlaces} style={s.check}><Ionicons name="arrow-forward" size={21} color={STORY.ink}/></Pressable>}
    </View>}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.categories}>{CATEGORIES.map(([key,label,icon])=><Choice key={key} label={label} icon={icon} active={kind===key} disabled={key==='gif'} onPress={()=>changeKind(key)}/>)}</ScrollView>
    {kind==='emoji'&&<>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.categories}><Choice label="Son kullanılanlar" active={emojiGroup==='recent'} onPress={()=>setEmojiGroup('recent')}/>{EMOJI_GROUPS.map(group=><Choice key={group.key} label={group.title} active={emojiGroup===group.key} onPress={()=>setEmojiGroup(group.key)}/>)}</ScrollView>
      <View style={s.grid}>{searchEmoji(query,query?null:emojiGroup,recent).map(emoji=><Pressable accessibilityRole="button" accessibilityLabel={emoji} key={emoji} onPress={()=>add('emoji',emoji)} style={s.emoji}><Text style={s.emojiText}>{emoji}</Text></Pressable>)}</View>
      {emojiGroup==='recent'&&!recent.length&&<Text style={s.note}>Kullandığın emojiler burada görünecek.</Text>}
    </>}
    {kind==='date'&&<View style={s.inline}><Choice label="Tarih" icon="calendar-outline" onPress={()=>add('date')}/><Choice label="Saat" icon="time-outline" onPress={()=>add('time')}/></View>}
    {kind==='duyona'&&DUYONA_STICKER_GROUPS.map(group=>{
      const labels=group.labels.filter(label=>!query||`${label} ${group.title}`.toLocaleLowerCase('tr-TR').includes(query.toLocaleLowerCase('tr-TR')));
      return labels.length?<View key={group.title} style={s.form}><Text style={s.groupTitle}>{group.title}</Text><View style={s.grid}>{labels.map(label=><Pressable accessibilityRole="button" accessibilityLabel={label} key={label} onPress={()=>add('duyona',label)} style={s.brandSticker}><Text style={s.brandText}>{label}</Text></Pressable>)}</View></View>:null;
    })}
    {(kind==='mention'||kind==='location')&&<>
      {loading&&<ActivityIndicator color="#B55239" accessibilityLabel="Sonuçlar yükleniyor"/>}
      {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      {results.map(item=><Pressable accessibilityRole="button" accessibilityLabel={kind==='mention'?`@${item.username} kullanıcısını ekle`:`${item.label} konumunu ekle`} key={item.id} onPress={()=>add(kind,item)} style={s.result}>
        {kind==='mention'&&item.avatarUri?<Image source={{uri:item.avatarUri}} style={s.avatar} contentFit="cover"/>:<Ionicons name={kind==='mention'?'person-circle-outline':'location-outline'} size={28} color="#CBB5A7"/>}
        <View style={s.resultCopy}><Text numberOfLines={1} style={s.resultTitle}>{kind==='mention'?`@${item.username}`:item.label}</Text><Text numberOfLines={1} style={s.note}>{kind==='mention'?item.name:item.subtitle}</Text></View>
      </Pressable>)}
      {!loading&&!error&&!results.length&&<Text style={s.note}>{searched?'Sonuç bulunamadı. Başka bir ad dene.':kind==='mention'?'Aramak için en az iki karakter yaz.':'Yer adını yazıp ara düğmesine dokun. Cihaz konumun kullanılmaz.'}</Text>}
      {kind==='location'&&<Text accessibilityRole="link" style={s.credit} onPress={()=>Linking.openURL('https://www.openstreetmap.org/copyright').catch(()=>setError('Kaynak bağlantısı açılamadı.'))}>Konum verisi © OpenStreetMap · Photon</Text>}
    </>}
    {visual&&<VisualForm key={kind} kind={kind} initial={editingLayer?.stickerType===kind?editingLayer.payload:null} onAdd={value=>add(kind,value)}/>}
  </StoryEditorDrawer>;
}
const s=StyleSheet.create({
  search:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8,paddingLeft:12,backgroundColor:STORY.soft,borderRadius:12},searchInput:{flex:1,minHeight:44,color:STORY.ink,fontSize:14},categories:{gap:6,paddingVertical:3},choice:{minHeight:44,paddingHorizontal:10,borderRadius:22,backgroundColor:STORY.soft,flexDirection:'row',alignItems:'center',gap:5},choiceTextActive:{color:STORY.white},choiceText:{color:STORY.ink,fontSize:12,fontWeight:'500'},active:{backgroundColor:'#B55239'},disabled:{opacity:.35},inline:{flexDirection:'row',flexWrap:'wrap',gap:8},grid:{flexDirection:'row',flexWrap:'wrap',gap:4},emoji:{width:'15%',minHeight:48,alignItems:'center',justifyContent:'center'},emojiText:{fontSize:29},form:{gap:10},input:{minHeight:44,borderWidth:1,borderRadius:12,borderColor:STORY.line,backgroundColor:STORY.paper,color:STORY.ink,fontSize:14,paddingHorizontal:8,paddingVertical:8},question:{minHeight:64},optionRow:{flexDirection:'row',alignItems:'center'},option:{flex:1},check:{width:44,height:44,alignItems:'center',justifyContent:'center'},note:{color:STORY.muted,fontSize:12,lineHeight:18},error:{color:STORY.danger,fontSize:13,lineHeight:19},add:{minHeight:46,backgroundColor:STORY.brand,borderRadius:24,justifyContent:'center',alignItems:'center',paddingHorizontal:16},addText:{fontSize:14,fontWeight:'600',color:'#FFF'},groupTitle:{color:STORY.muted,fontSize:12,fontWeight:'600',marginTop:6},brandSticker:{width:'48%',minHeight:52,paddingHorizontal:8,paddingVertical:6,justifyContent:'center'},brandText:{fontSize:14,fontWeight:'600',color:STORY.brand,textAlign:'center'},result:{flexDirection:'row',alignItems:'center',gap:10,minHeight:52,paddingVertical:6},avatar:{width:32,height:32,borderRadius:16},resultCopy:{flex:1},resultTitle:{fontSize:14,fontWeight:'600',color:STORY.ink},credit:{fontSize:11,color:STORY.muted,paddingVertical:8},
});
