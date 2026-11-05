import { STORY } from '../theme';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Modal from '../../../app/components/AppModal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { preparePhotoFonts } from '../export/fonts';
import { constrainTextTransform } from '../core/editorModel';
import { ValueSlider } from './controls';
import { backgroundMode, estimateTextHeight, STORY_TEXT_COLORS, STORY_TEXT_FONTS, textBackground, textSurface, textTypography } from './textStyles';

function Action({ label, icon, onPress, active, disabled }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:!!active,disabled:!!disabled}} disabled={disabled} onPress={onPress} style={[s.action,active&&s.active,disabled&&s.disabled]}><Ionicons name={icon} size={22} color="#fff"/></Pressable>;
}
function Format({children,onPress,active}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={children} accessibilityState={{selected:!!active}} onPress={onPress} style={[s.format,active&&s.fontSelected]}><Text style={s.formatText}>{children}</Text></Pressable>;
}
export default function StoryTextComposer({ layer, scene, onSave, onClose }) {
  const insets=useSafeAreaInsets();
  const [draft,setDraft]=useState(()=>({text:'',fontFamily:'Roboto',fontSize:72,color:'#FFFFFF',align:'center',bold:false,italic:false,background:'transparent',shadow:false,letterSpacing:0,lineHeight:1.3,width:760,height:114,x:160,y:640,scale:1,rotation:0,...layer}));
  const [measurement,setMeasurement]=useState(null);
  const [drawer,setDrawer]=useState('font'),[ready,setReady]=useState(false),[error,setError]=useState('');
  const finished=useRef(false),inputRef=useRef(null),scroll=useRef(null),viewport=useRef(1),keyboardOpen=useRef(false),caret=useRef(0);
  const ratio=scene.width/1080,header=insets.top+48;
  const measurementKey=JSON.stringify([draft.text,draft.fontFamily,draft.fontSize,draft.bold,draft.italic,draft.letterSpacing,draft.lineHeight,draft.width]);
  const expected=estimateTextHeight(draft),height=Math.max(layer?.height||90,measurement?.key===measurementKey?measurement.height:expected),overflow=height>1800;
  const placement=constrainTextTransform({...draft,height:Math.min(height,1800)},draft);
  const top=scene.y-header+placement.y*ratio,left=scene.x+placement.x*ratio;
  const change=patch=>setDraft(previous=>{const next={...previous,...patch};return {...next,height:estimateTextHeight(next)};});
  useEffect(()=>{
    let live=true;
    preparePhotoFonts([...STORY_TEXT_FONTS.map(([fontFamily])=>({type:'text',fontFamily})),{type:'text',fontFamily:draft.fontFamily}]).then(()=>{if(live)setReady(true);}).catch(()=>{if(live)setError('Yazı tipi hazırlanamadı. Metni kaybetmeden tekrar açabilirsin.');});
    return()=>{live=false;};
    // The composer is keyed per text. Existing fonts are loaded once at entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  const scrollToCaret=()=>{
    if(!keyboardOpen.current)return;
    const prefix={...draft,text:draft.text.slice(0,caret.current)};
    const cursorY=top+Math.max(0,estimateTextHeight(prefix)-20)*ratio;
    scroll.current?.scrollTo({y:Math.max(0,cursorY-viewport.current*.6),animated:false});
  };
  useEffect(()=>{if(ready)inputRef.current?.focus();},[ready]);
  const caretCallback=useRef(scrollToCaret);
  useEffect(()=>{caretCallback.current=scrollToCaret;});
  useEffect(()=>{
    const show=Keyboard.addListener('keyboardDidShow',()=>{keyboardOpen.current=true;caretCallback.current();});
    const hide=Keyboard.addListener('keyboardDidHide',()=>{keyboardOpen.current=false;});
    return()=>{show.remove();hide.remove();};
  },[]);
  const mode=backgroundMode(draft.background);
  const cycleBackground=()=>{const next={none:'solid',solid:'translucent',translucent:'none'}[mode];change({background:textBackground(draft.color,next)});};
  const cancel=()=>{if(finished.current)return;finished.current=true;Keyboard.dismiss();onClose();};
  const save=()=>{
    if(finished.current||!ready||error||overflow||!draft.text.trim())return;
    finished.current=true;
    Keyboard.dismiss();
    const layer={...draft,height:Math.min(1800,height)};
    onSave({...layer,...constrainTextTransform(layer,layer)});
  };
  return <Modal visible transparent presentationStyle="overFullScreen" animationType="fade" onShow={()=>{if(ready)inputRef.current?.focus();}} onRequestClose={()=>{if(keyboardOpen.current){Keyboard.dismiss();keyboardOpen.current=false;}else cancel();}}>
    <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={s.root}>
      <View style={[s.header,{height:header,paddingTop:insets.top,paddingLeft:Math.max(8,insets.left||0),paddingRight:Math.max(8,insets.right||0)}]}>
        <Action label="Vazgeç" icon="close" onPress={cancel}/>
        <Action label="Yazı tipleri" icon="text-outline" active={drawer==='font'} onPress={()=>setDrawer(drawer==='font'?null:'font')}/>
        <Action label={`Hizalama: ${{left:'Sol',center:'Orta',right:'Sağ'}[draft.align]}`} icon={draft.align==='center'?'reorder-two-outline':draft.align==='left'?'return-down-back-outline':'return-down-forward-outline'} onPress={()=>change({align:{left:'center',center:'right',right:'left'}[draft.align]})}/>
        <Action label={`Metin arka planı: ${{none:'Yok',solid:'Dolu',translucent:'Yarı saydam'}[mode]}`} icon="square-outline" active={mode!=='none'} onPress={cycleBackground}/>
        <Action label="Metin rengi" icon="color-palette-outline" active={drawer==='color'} onPress={()=>setDrawer(drawer==='color'?null:'color')}/>
        <Action label="Tamam" icon="checkmark" disabled={!ready||!!error||overflow||!draft.text.trim()} onPress={save}/>
      </View>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="always" keyboardDismissMode="none" showsVerticalScrollIndicator={false} onLayout={event=>{viewport.current=event.nativeEvent.layout.height;scrollToCaret();}} contentContainerStyle={{minHeight:Math.max(1,scene.y+scene.height-header)}}>
        <View style={{height:Math.max(scene.y+scene.height-header,top+Math.min(height,1800)*ratio+32)}}>
          <View style={{position:'absolute',left,top,width:draft.width*ratio,height:Math.min(height,1800)*ratio,transform:[{scale:draft.scale},{rotate:`${draft.rotation}rad`}]}}>
            <TextInput ref={inputRef} accessibilityLabel="Hikâye metni" multiline autoFocus={ready} editable={ready} allowFontScaling={false} maxLength={600} value={draft.text} onChangeText={text=>change({text})} onSelectionChange={event=>{caret.current=event.nativeEvent.selection.end;scrollToCaret();}} onContentSizeChange={event=>{
              const measured=event.nativeEvent.contentSize.height/ratio;
              if(Number.isFinite(measured))setMeasurement(previous=>previous?.key===measurementKey&&Math.abs(previous.height-measured)<2?previous:{key:measurementKey,height:Math.max(90,measured)});
            }} placeholder="Yaz…" placeholderTextColor="#FFFFFF88" scrollEnabled={overflow} style={[s.input,textTypography(draft,ratio),textSurface(draft,ratio)]}/>
          </View>
        </View>
      </ScrollView>
      {!!(error||overflow)&&<Text accessibilityRole="alert" style={s.error}>{error||( 'Metin sahneye sığmıyor. Boyutu küçült veya satır sayısını azalt.')}</Text>}
      {!ready&&!error&&<ActivityIndicator color="#fff"/>}
      <View style={[s.drawer,{paddingBottom:Math.max(insets.bottom,8)}]}>
        {drawer==='font'&&<>
          <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>{STORY_TEXT_FONTS.map(([fontFamily,label])=><Pressable key={fontFamily} accessibilityRole="button" accessibilityLabel={`Font ${label}`} accessibilityState={{selected:draft.fontFamily===fontFamily}} onPress={()=>change({fontFamily})} style={[s.font,draft.fontFamily===fontFamily&&s.fontSelected]}><Text style={{fontFamily,color:'#fff',fontSize:16}}>{label}</Text></Pressable>)}</ScrollView>
          <ScrollView horizontal keyboardShouldPersistTaps="always" contentContainerStyle={s.row} showsHorizontalScrollIndicator={false}><Format active={draft.bold} onPress={()=>change({bold:!draft.bold})}>Kalın</Format><Format active={draft.italic} onPress={()=>change({italic:!draft.italic})}>İtalik</Format><Format active={draft.shadow} onPress={()=>change({shadow:!draft.shadow})}>Gölge</Format><Format onPress={()=>setDrawer('size')}>Boyut</Format><Format onPress={()=>setDrawer('spacing')}>Aralık</Format></ScrollView>
        </>}
        {drawer==='color'&&<ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>{STORY_TEXT_COLORS.map(color=><Pressable key={color} accessibilityRole="button" accessibilityLabel={`Metin rengi ${color}`} accessibilityState={{selected:draft.color.toUpperCase()===color}} onPress={()=>change({color,background:mode==='none'?draft.background:textBackground(color,mode)})} style={s.action}><View style={{width:26,height:26,borderRadius:13,backgroundColor:color,borderWidth:draft.color.toUpperCase()===color?3:1,borderColor:draft.color.toUpperCase()===color?'#B55239':'#FFFFFF80'}}/></Pressable>)}</ScrollView>}
        {drawer==='size'&&<View style={s.slider}><Text style={s.value}>Boyut · {Math.round(draft.fontSize)}</Text><ValueSlider dark touchHeight={44} label="Yazı boyutu" min={20} max={180} value={draft.fontSize} onChange={fontSize=>change({fontSize})}/></View>}
        {drawer==='spacing'&&<><Text style={s.value}>Harf aralığı</Text><ValueSlider dark touchHeight={44} label="Harf aralığı" min={-2} max={16} value={draft.letterSpacing} onChange={letterSpacing=>change({letterSpacing})}/><Text style={s.value}>Satır aralığı</Text><ValueSlider dark touchHeight={44} label="Satır aralığı" min={.9} max={2.2} value={draft.lineHeight} onChange={lineHeight=>change({lineHeight})}/></>}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#00000020'},header:{minHeight:48,flexDirection:'row',alignItems:'center',justifyContent:'space-between',backgroundColor:STORY.glass},action:{width:44,height:44,alignItems:'center',justifyContent:'center'},active:{backgroundColor:STORY.brand,borderRadius:22},disabled:{opacity:.35},input:{width:'100%',height:'100%',textAlignVertical:'top',margin:0},format:{minHeight:44,paddingHorizontal:12,alignItems:'center',justifyContent:'center',borderRadius:22},formatText:{color:'#fff',fontSize:12,fontWeight:'600'},drawer:{backgroundColor:STORY.glass,paddingTop:8,borderTopLeftRadius:20,borderTopRightRadius:20},row:{paddingHorizontal:8,alignItems:'center',gap:4},font:{minWidth:64,minHeight:44,paddingHorizontal:12,alignItems:'center',justifyContent:'center',borderBottomWidth:2,borderColor:'transparent',borderRadius:12},fontSelected:{borderColor:'#B55239',backgroundColor:'#FFFFFF16'},slider:{paddingHorizontal:14},value:{fontSize:11,color:'#fff',paddingHorizontal:16},error:{color:'#FFF0E9',fontSize:13,lineHeight:20,paddingHorizontal:16,paddingVertical:12,backgroundColor:'#742F24'}});
