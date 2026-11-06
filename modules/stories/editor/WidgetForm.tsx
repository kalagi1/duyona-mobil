import { STORY_UI, STORY_BRAND_COLOR } from '../config';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { WidgetContent, WidgetTone } from './model';
import { newLayerId } from './tools';
import { emojiValue } from './stickerPresentation';
import { validWidget } from '../stickers/widgets';
export default function WidgetForm({kind,initial,onDone}:{kind:WidgetContent['kind'];initial?:WidgetContent;onDone:(content:WidgetContent)=>void}){
 const [label,setLabel]=useState(initial?.label||''),[tone,setTone]=useState<WidgetTone>(initial?.tone||'paper');
 const [options,setOptions]=useState(initial?.kind==='poll'?[...initial.options]:[{id:'option-1',label:''},{id:'option-2',label:''}]);
 const [emoji,setEmoji]=useState(initial?.kind==='slider'?initial.emoji:'❤️');
 const [date,setDate]=useState(()=>initial?.kind==='countdown'?new Date(initial.endsAt):new Date(Date.now()+3600000));
 const [picker,setPicker]=useState<'date'|'time'|null>(null),[error,setError]=useState('');
 const input={color:'white',backgroundColor:STORY_UI.control,borderRadius:16,minHeight:44,padding:12,fontSize:16} as const;
 function commit(){try{
  const base={kind,label:label.trim(),tone};
  const c=kind==='poll'?{...base,kind,options:options.map(o=>({...o,label:o.label.trim()}))}:kind==='slider'?{...base,kind,emoji:emojiValue(emoji)}:kind==='countdown'?{...base,kind,endsAt:date.toISOString()}:{...base,kind};
  if(!validWidget(c))throw Error('Başlığı ve sticker alanlarını tamamla.');
  if(c.kind==='countdown'&&date.getTime()<=Date.now())throw Error('Gelecek bir tarih ve saat seç.');
  onDone(c);
 }catch(e){setError((e as Error).message);}}
 return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:6,gap:12}}>
  <TextInput autoFocus accessibilityLabel="Sticker başlığı" placeholder={kind==='poll'?'Bir soru sor…':kind==='question'?'Bana bir soru sor':kind==='slider'?'Ne kadar sevdin?':'Geri sayım adı'} placeholderTextColor="#999" maxLength={120} value={label} onChangeText={setLabel} style={input}/>
  {kind==='poll'&&<>{options.map((o,i)=><View key={o.id} style={{flexDirection:'row',gap:8,alignItems:'center'}}><TextInput accessibilityLabel={`${i+1}. seçenek`} placeholder={`Seçenek ${i+1}`} placeholderTextColor="#999" maxLength={60} value={o.label} onChangeText={text=>setOptions(items=>items.map((item,n)=>n===i?{...item,label:text}:item))} style={[input,{flex:1}]}/>{options.length>2&&<Pressable accessibilityRole="button" accessibilityLabel={`${i+1}. seçeneği kaldır`} style={{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}} onPress={()=>setOptions(items=>items.filter((_,n)=>n!==i))}><Text style={{color:'white',fontSize:25}}>×</Text></Pressable>}</View>)}{options.length<4&&<Pressable accessibilityRole="button" onPress={()=>setOptions(items=>[...items,{id:`option-${newLayerId()}`,label:''}])}><Text style={{color:'#efb19e',padding:8}}>Seçenek ekle</Text></Pressable>}</>}
  {kind==='slider'&&<><TextInput accessibilityLabel="Kaydırıcı emojisi" value={emoji} onChangeText={setEmoji} maxLength={32} style={[input,{fontSize:30,textAlign:'center'}]}/><Text style={{color:'#aaa'}}>Telefon klavyenden bir emoji seç.</Text></>}
  {kind==='countdown'&&<>{(['date','time'] as const).map(mode=><Pressable key={mode} accessibilityRole="button" accessibilityState={{expanded:picker===mode}} accessibilityLabel={mode==='date'?'Geri sayım tarihi':'Geri sayım saati'} onPress={()=>setPicker(mode)} style={input}><Text style={{color:'white'}}>{mode==='date'?date.toLocaleDateString('tr-TR'):date.toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})}</Text></Pressable>)}{picker&&<><DateTimePicker value={date} mode={picker} minimumDate={picker==='date'?new Date():undefined} onChange={(_,value)=>{if(Platform.OS!=='ios')setPicker(null);if(value)setDate(value);}} themeVariant="dark"/>{Platform.OS==='ios'&&<Pressable onPress={()=>setPicker(null)}><Text style={{color:'white',padding:8}}>Tarihi uygula</Text></Pressable>}</>}</>}
  <View style={{flexDirection:'row',gap:10}}>{(['paper','brand','dark'] as const).map(value=><Pressable key={value} accessibilityRole="button" accessibilityLabel={`Sticker teması ${value}`} accessibilityState={{selected:tone===value}} onPress={()=>setTone(value)} style={{width:44,height:44,borderRadius:22,backgroundColor:value==='paper'?'white':value==='brand'?STORY_BRAND_COLOR:STORY_UI.surface,borderWidth:2,borderColor:tone===value?'#efb19e':'#777'}}/>)}</View>
  {!!error&&<Text accessibilityLiveRegion="polite" style={{color:'#efb19e'}}>{error}</Text>}
  <Pressable accessibilityRole="button" accessibilityLabel="Etkileşimli sticker ekle" onPress={commit} style={{padding:14,backgroundColor:STORY_BRAND_COLOR,borderRadius:24,alignItems:'center'}}><Text style={{color:'white',fontWeight:'700'}}>Bitti</Text></Pressable>
 </ScrollView>;
}
