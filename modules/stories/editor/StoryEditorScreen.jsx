import { STORY } from '../theme';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused } from '../../../app/src/lib/safeNavigation';
import { newStoryId } from '../core/document';
import { cropToAspect, drawingPointCount, EDITOR_LAYER_LIMIT, MAX_DRAWING_POINTS } from '../core/editorModel';
import { storyEditorLayout } from './editorLayout';
import StoryEditorDrawer from './StoryEditorDrawer';
import StoryScene from './StoryScene';
import StoryTransformFrame from './StoryTransformFrame';
import StoryDrawTool from './StoryDrawTool';
import StoryTextComposer from './StoryTextComposer';
import StoryEditorVideo from './StoryEditorVideo';
import { ColorPalette, Pill, Stepper, ValueSlider } from './controls';
import StoryStickerDrawer from './StoryStickerDrawer';
import { DEFAULT_DRAWING_TOOL, DRAWING_TOOLS } from './drawingBrushes';
import { prepareEditorComposition } from './prepareComposition';
const clock=ms=>`${Math.floor(ms/60000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`;
function Tool({label,icon,onPress,disabled=false,active=false}){
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:!!disabled,selected:!!active}} disabled={disabled} onPress={()=>{if(!disabled)onPress?.();}} style={[s.tool,active&&s.active,disabled&&s.disabled]}><Ionicons name={icon} size={22} color="#fff"/></Pressable>;
}
export default function StoryEditorScreen({state,dispatch:onDispatch,sequence,onOpenDocument,onAddMedia,onClose,onSaveDraft,onNext,onSaveMedia,busy=false,blocked=false}){
  const doc=state.document;
  const dispatch=useCallback(action=>onDispatch({...action,documentId:doc.id}),[onDispatch,doc.id]);
  const insets=useSafeAreaInsets(),window=useWindowDimensions(),focused=useIsFocused();
  const tray=useRef(null);
  const [layout,setLayout]=useState({width:window.width,height:window.height});
  const [tool,setTool]=useState(null),[composer,setComposer]=useState(null),[editingSticker,setEditingSticker]=useState(null),[erasePreview,setErasePreview]=useState(null),[draggingSticker,setDraggingSticker]=useState(null);
  const drawingTool=doc.drawingTool||DEFAULT_DRAWING_TOOL,color=drawingTool.color,brush=drawingTool.width,eraser=drawingTool.kind==='eraser';
  const [paused,setPaused]=useState(false),[foreground,setForeground]=useState(AppState.currentState==='active'),[position,setPosition]=useState(0),[seek,setSeek]=useState(null),[thumbnails,setThumbnails]=useState([]);
  const timelineExpanded=tool==='timeline';
  const [frameRequest,setFrameRequest]=useState(null),[frameBusy,setFrameBusy]=useState(false);
  const [error,setError]=useState(''),[coverBusy,setCoverBusy]=useState(false),[loaded,setLoaded]=useState(false);
  useEffect(()=>{const sub=AppState.addEventListener('change',value=>setForeground(value==='active'));return()=>sub.remove();},[]);
  const geometry=storyEditorLayout({...layout,insets,count:sequence.length,canvas:doc.canvas}),width=geometry.scene.width,ratio=geometry.ratio;
  const disabled=busy||blocked||!focused||!foreground;
  const currentIndex=sequence.findIndex(item=>item.id===doc.id),trayWidth=layout.width-geometry.tray.left-geometry.tray.right;
  useEffect(()=>{tray.current?.scrollTo({x:Math.max(0,currentIndex*52-trayWidth/2+22),animated:false});},[currentIndex,trayWidth]);
  useEffect(()=>{const back=BackHandler.addEventListener('hardwareBackPress',()=>{if(blocked)return false;if(busy)return true;if(composer)setComposer(null);else if(tool)setTool(null);else if(state.selectedId)dispatch({type:'select',id:null});else onClose();return true;});return()=>back.remove();},[blocked,busy,composer,tool,state.selectedId,dispatch,onClose]);
  const selected=doc.media.id===state.selectedId?doc.media:doc.layers.find(layer=>layer.id===state.selectedId);
  const video=doc.media.type==='video',drawing=tool==='draw';
  const select=useCallback(id=>dispatch({type:'select',id}),[dispatch]);
  const commit=useCallback((id,patch)=>dispatch(id===doc.media.id?{type:'media',patch:{transform:patch}}:{type:'update-layer',id,patch}),[dispatch,doc.media.id]);
  const textScene={x:geometry.scene.left,y:geometry.scene.top,width,height:geometry.scene.height};
  const edit=useCallback(id=>{const layer=doc.layers.find(item=>item.id===id);if(layer?.type==='sticker'){setEditingSticker(layer);setTool('stickers');return;}if(layer?.type==='text')setComposer({layer,scene:{x:geometry.scene.left,y:geometry.scene.top,width,height:geometry.scene.height}});},[doc.layers,geometry.scene.left,geometry.scene.top,geometry.scene.height,width]);
  const addLayer=layer=>{if(doc.layers.length>=EDITOR_LAYER_LIMIT){setError('Öğe sınırına ulaştın. Yeni bir öğe eklemek için birini sil.');return;}dispatch({type:'add-layer',layer});select(layer.id);setTool(null);};
  const commitText=style=>{
    if(composer.layer)dispatch({type:'update-layer',id:composer.layer.id,patch:style});
    else addLayer({...style,id:newStoryId(),type:'text'});
    setComposer(null);
  };
  const stroke=useCallback((points,color,strokeWidth,brushKind)=>{
    if(drawingPointCount(doc.layers)+points.length>MAX_DRAWING_POINTS||doc.layers.length>=EDITOR_LAYER_LIMIT){setError('Çizim sınırına ulaştın. Devam etmek için bazı çizimleri temizle.');return;}
    dispatch({type:'add-layer',layer:{id:newStoryId(),type:'drawing',points,color,brushKind,width:strokeWidth,strokeWidth,x:0,y:0,height:1920}});
  },[doc.layers,dispatch]);
  const erase=useCallback((points,radius)=>dispatch({type:'erase-precise',points,radius}),[dispatch]);
  const removeSticker=useCallback(id=>{dispatch({type:'delete-layer',id});setDraggingSticker(null);},[dispatch]);
  const saveSticker=layer=>{if(editingSticker){const {id,x,y,scale,rotation,zIndex,visible}=editingSticker;dispatch({type:'update-layer',id,patch:{...layer,id,x,y,scale,rotation,zIndex,visible}});setTool(null);}else addLayer(layer);setEditingSticker(null);};
  const setDrawingTool=patch=>dispatch({type:'drawing-settings',patch});
  const mediaReady=useCallback(()=>setLoaded(true),[]);
  const videoError=useCallback(message=>{setError(message);setLoaded(false);},[]);
  const metadata=useCallback(patch=>dispatch({type:'hydrate-media',patch}),[dispatch]);
  const requestSeek=at=>{setPosition(at);setSeek({at,requestId:newStoryId()});};
  const requestCover=timeMs=>{if(coverBusy||frameBusy)return;setFrameBusy(true);setFrameRequest({timeMs:Math.max(doc.media.trimStartMs,Math.min(doc.media.trimEndMs,timeMs)),requestId:newStoryId()});};
  const setMedia=patch=>dispatch({type:'media',patch});
  const selectCover=async thumbnail=>{
    if(coverBusy)return;setCoverBusy(true);setError('');let context,image;
    try{context=ImageManipulator.manipulate(thumbnail.image);image=await context.renderAsync();const result=await image.saveAsync({format:SaveFormat.JPEG,compress:.85});setMedia({coverTimeMs:thumbnail.timeMs,coverUri:result.uri});}
    catch{setError('Kapak görseli hazırlanamadı. Tekrar deneyebilirsin.');}
    finally{image?.release?.();context?.release?.();setCoverBusy(false);}
  };
  const renderFrame=(layer,children)=><StoryTransformFrame key={layer.id} layer={layer} ratio={ratio} enabled={!blocked&&focused&&foreground&&!busy&&!composer&&!drawing&&tool!=='stickers'&&(layer.type!=='drawing'||state.selectedId===layer.id)} selected={!composer&&state.selectedId===layer.id} onSelect={select} onEdit={layer.type==='text'||layer.type==='sticker'?edit:undefined} onCommit={commit} onDelete={layer.type==='sticker'?removeSticker:undefined} onDragState={layer.type==='sticker'?setDraggingSticker:undefined}>{children}</StoryTransformFrame>;
  const toggleTool=name=>{setError('');setEditingSticker(null);setErasePreview(null);setTool(previous=>previous===name?null:name);};
  const canContinue=!disabled&&!tool&&!composer&&!coverBusy&&!frameBusy&&(loaded||doc.media.visible===false);
  const continueEditing=()=>{if(canContinue)onNext(prepareEditorComposition(doc));};
  const changeTool=name=>{if(disabled)return;toggleTool(name);};
  const showText=()=>{if(disabled)return;if(doc.layers.length>=EDITOR_LAYER_LIMIT){setError('Öğe sınırına ulaştın. Metin eklemek için bir öğeyi sil.');return;}setTool(null);setComposer({layer:null,scene:textScene});};
  const panelTitles={draw:'Çizim',media:'Medya',stickers:'Sticker',timeline:'Video',more:'Diğer seçenekler'};
  const changeVisibility=()=>dispatch(selected===doc.media?{type:'media',patch:{visible:selected.visible===false}}:{type:'update-layer',id:selected.id,patch:{visible:selected.visible===false}});
  return <KeyboardAvoidingView enabled={!composer} behavior={Platform.OS==='ios'?'padding':undefined} style={s.root}>
    <View style={s.surface} testID="story-editor-surface" onLayout={event=>{const {width,height}=event.nativeEvent.layout;setLayout(previous=>previous.width===width&&previous.height===height?previous:{width,height});}}>
      <View style={[s.scene,geometry.scene]} testID="story-editor-scene">
        <StoryScene eraserPreview={erasePreview} document={composer?.layer?{...doc,layers:doc.layers.filter(layer=>layer.id!==composer.layer.id)}:doc} width={width} renderFrame={renderFrame} videoPoster={thumbnails[0]?.image} onMediaLoad={mediaReady} onMediaError={()=>setError('Fotoğraf açılamadı. Galeriden yeniden seçebilirsin.')} videoContent={video?<StoryEditorVideo media={doc.media} paused={paused||!foreground||!focused||busy||blocked||!!composer} seek={seek} frameRequest={frameRequest} onFrame={selectCover} onFrameSettled={()=>setFrameBusy(false)} onReady={mediaReady} onTime={setPosition} onMetadata={metadata} onThumbnails={setThumbnails} onError={videoError}/>:null}/>
        {!loaded&&doc.media.visible!==false&&!error&&<View pointerEvents="none" style={s.loading}><ActivityIndicator color="#B55239"/></View>}
        {drawing&&<View pointerEvents="box-none" style={s.loading}><StoryDrawTool enabled={!disabled} ratio={ratio} color={color} width={brush} erasing={eraser} brushKind={drawingTool.kind} onStroke={stroke} onErase={erase} onErasePreview={setErasePreview}/></View>}
        {video&&!selected&&!drawing&&!tool&&<Text pointerEvents="none" style={s.clock}>{clock(position)} / {clock(doc.media.trimEndMs-doc.media.trimStartMs)}</Text>}
        {selected&&!tool&&!composer&&!draggingSticker&&<ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.selection} contentContainerStyle={s.selectionContent} testID="story-editor-selection">
          {selected.type==='sticker'&&<Tool label="Sticker düzenle" icon="create-outline" disabled={disabled} onPress={()=>edit(selected.id)}/>}
          {selected.type==='text'&&<Tool label="Metni düzenle" icon="text-outline" disabled={disabled} onPress={()=>edit(selected.id)}/>}
          {selected!==doc.media&&<Tool label="Seçili öğeyi sil" icon="trash-outline" disabled={disabled} onPress={()=>dispatch({type:'delete-layer',id:selected.id})}/>}
          <Tool label="Öğeyi arkaya taşı" icon="chevron-down" disabled={disabled} onPress={()=>dispatch({type:'reorder-scene',id:selected.id,offset:-1})}/>
          <Tool label="Öğeyi öne taşı" icon="chevron-up" disabled={disabled} onPress={()=>dispatch({type:'reorder-scene',id:selected.id,offset:1})}/>
          <Tool label={selected.visible===false?'Seçili öğeyi göster':'Seçili öğeyi gizle'} icon={selected.visible===false?'eye-off-outline':'eye-outline'} disabled={disabled} onPress={changeVisibility}/>
          <Tool label="Seçimi kaldır" icon="close" disabled={disabled} onPress={()=>select(null)}/>
        </ScrollView>}
      </View>
      <LinearGradient pointerEvents="none" colors={['#0009','#0000']} style={[s.topShade,{height:geometry.header.top+64}]}/>
      <View pointerEvents={composer?'none':'box-none'} style={[s.header,geometry.header,composer&&s.hiddenChrome]} testID="story-editor-header">
        <Tool label="Editörü kapat" icon="close" onPress={onClose} disabled={disabled}/><View style={s.spacer}/>
        <Tool label="Geri al" icon="arrow-undo-outline" disabled={disabled||!state.past.length} onPress={()=>dispatch({type:'undo'})}/>
        <Tool label="İleri al" icon="arrow-redo-outline" disabled={disabled||!state.future.length} onPress={()=>dispatch({type:'redo'})}/>
        <Tool label="Düzenlenmiş medyayı kaydet" icon="download-outline" disabled={!canContinue} onPress={()=>{if(canContinue)(onSaveMedia||continueEditing)();}}/>
        <Tool label="Diğer seçenekler" icon="ellipsis-horizontal" active={tool==='more'} disabled={disabled} onPress={()=>changeTool('more')}/>
      </View>
      <ScrollView style={[s.toolbar,geometry.rail,composer&&s.hiddenChrome]} showsVerticalScrollIndicator={false} contentContainerStyle={s.railContent} testID="story-editor-tools">
        <Tool label="Metin ekle" icon="text-outline" disabled={disabled} onPress={showText}/>
        <Tool label="Sticker ekle" icon="happy-outline" active={tool==='stickers'} disabled={disabled} onPress={()=>changeTool('stickers')}/>
        <Tool label="Çizim araçları" icon="brush-outline" active={drawing} disabled={disabled} onPress={()=>changeTool('draw')}/>
        <Tool label="Medya düzenle" icon="crop-outline" active={tool==='media'} disabled={disabled} onPress={()=>{select(doc.media.id);changeTool('media');}}/>
        {video&&<><Tool label="Video kırpma ve kapak" icon="cut-outline" active={timelineExpanded} disabled={disabled} onPress={()=>changeTool('timeline')}/>
          <Tool label={doc.media.muted?'Video sesini aç':'Video sesini kapat'} icon={doc.media.muted?'volume-mute-outline':'volume-high-outline'} disabled={disabled} onPress={()=>setMedia({muted:!doc.media.muted})}/>
          <Tool label={paused?'Videoyu oynat':'Videoyu duraklat'} icon={paused?'play':'pause'} active={paused} disabled={disabled} onPress={()=>setPaused(!paused)}/></>}
      </ScrollView>
      {!!(error||state.notice)&&<Pressable accessibilityRole="button" accessibilityLabel="Mesajı kapat" style={[s.errorBanner,{top:geometry.body.top,left:insets.left+8,right:insets.right+60}]} onPress={()=>{setError('');dispatch({type:'clear-notice'});}}><Text accessibilityRole="alert" style={s.error}>{error||state.notice}</Text></Pressable>}
      {sequence.length>1&&<ScrollView ref={tray} horizontal showsHorizontalScrollIndicator={false} style={[s.sequence,geometry.tray,composer&&s.hiddenChrome]} contentContainerStyle={s.trayContent} testID="story-editor-sequence">{sequence.map((item,index)=><Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${index+1}. medyayı düzenle`} accessibilityState={{selected:item.id===doc.id,disabled}} disabled={disabled} onPress={()=>{if(!disabled)onOpenDocument(item);}} style={[s.thumb,item.id===doc.id&&s.thumbSelected]}>{item.media.coverUri||item.media.previewUri||item.media.type==='image'?<Image source={{uri:item.media.coverUri||(item.media.type==='image'?item.media.uri:item.media.previewUri)}} style={StyleSheet.absoluteFill} contentFit="cover"/>:<Ionicons name="videocam" size={17} color="#fff"/>}<Text style={s.number}>{index+1}</Text></Pressable>)}{sequence.length<10&&<Tool label="Galeriden medya ekle" icon="add" onPress={onAddMedia} disabled={disabled}/>}</ScrollView>}
      <View style={[s.footer,geometry.footer,composer&&s.hiddenChrome]} testID="story-editor-footer">
        <LinearGradient pointerEvents="none" colors={['#0000','#000B']} style={StyleSheet.absoluteFill}/>
        <Pressable accessibilityRole="button" accessibilityLabel="Taslağı kaydet" accessibilityState={{disabled:disabled||coverBusy||frameBusy}} disabled={disabled||coverBusy||frameBusy} onPress={()=>{if(!disabled&&!coverBusy&&!frameBusy)onSaveDraft();}} style={[s.draft,(disabled||coverBusy||frameBusy)&&s.disabled]}><Ionicons name="bookmark-outline" size={20} color="#fff"/><Text style={s.actionText}>Taslak</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Düzenlemeyi tamamla" accessibilityState={{disabled:!canContinue}} disabled={!canContinue} onPress={continueEditing} style={[s.next,!canContinue&&s.disabled]}><Text style={s.actionText}>İleri</Text><Ionicons name="arrow-forward" size={21} color="#fff"/></Pressable>
      </View>
      {draggingSticker&&<View pointerEvents="none" style={[s.trash,{bottom:geometry.footer.bottom+geometry.footer.height+8},draggingSticker==='delete'&&s.trashActive]}><Ionicons name="trash-outline" size={22} color="#FFF"/><Text style={s.actionText}>{draggingSticker==='delete'?'Silmek için bırak':'Silmek için sahnenin dışına sürükle'}</Text></View>}
      {tool==='stickers'&&<StoryStickerDrawer key={editingSticker?.id||'new'} editingLayer={editingSticker} geometry={{...geometry.drawer,maxHeight:Math.min(380,geometry.body.height*.58)}} onClose={()=>{setTool(null);setEditingSticker(null);}} onAdd={saveSticker}/>}
      {tool&&tool!=='stickers'&&<StoryEditorDrawer key={tool} title={panelTitles[tool]} geometry={geometry.drawer} onClose={()=>setTool(null)}>
        {tool==='draw'&&<><View style={s.row}>{DRAWING_TOOLS.map(item=><Tool key={item.key} label={item.label} icon={item.icon} active={drawingTool.kind===item.key} onPress={()=>setDrawingTool({kind:item.key})}/>)}<Pill onPress={()=>dispatch({type:'clear-drawing'})}>Temizle</Pill></View><Text style={s.small}>Kalınlık · {Math.round(brush)}</Text><ValueSlider label="Fırça kalınlığı" value={brush} min={2} max={80} onCommit={width=>setDrawingTool({width})}/><ColorPalette value={color} onChange={color=>setDrawingTool({color})}/></>}
        {tool==='media'&&<><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}><Pill onPress={()=>setMedia({fit:'contain',crop:{x:0,y:0,width:1,height:1},transform:{x:0,y:0,scale:1,rotation:0}})}>Orijinal</Pill><Pill onPress={()=>setMedia({fit:'cover',crop:{x:0,y:0,width:1,height:1}})}>Doldur</Pill><Pill onPress={()=>setMedia({crop:cropToAspect(doc.media.width,doc.media.height),fit:'contain'})}>9:16 kırp</Pill><Pill onPress={()=>setMedia({crop:cropToAspect(doc.media.width,doc.media.height,1),fit:'contain'})}>Kare kırp</Pill><Pill onPress={()=>setMedia({transform:{...doc.media.transform,rotation:doc.media.transform.rotation+Math.PI/2}})}>90° döndür</Pill><Pill active={doc.backgroundBlur} onPress={()=>dispatch({type:'patch',patch:{backgroundBlur:!doc.backgroundBlur}})}>Bulanık arka plan</Pill></ScrollView><Stepper label="Yakınlaştırma" value={doc.media.transform.scale} min={.15} max={8} step={.15} onChange={scale=>setMedia({transform:{...doc.media.transform,scale}})}/>
          {doc.media.crop.width<1&&<ValueSlider label="Kırpma yatay konumu" value={doc.media.crop.x} min={0} max={1-doc.media.crop.width} onCommit={x=>setMedia({crop:{...doc.media.crop,x}})}/>}{doc.media.crop.height<1&&<ValueSlider label="Kırpma dikey konumu" value={doc.media.crop.y} min={0} max={1-doc.media.crop.height} onCommit={y=>setMedia({crop:{...doc.media.crop,y}})}/>}</>}
        {tool==='more'&&<><TextInput accessibilityLabel="Hikâye açıklaması" value={doc.caption||''} editable={!disabled} onChangeText={caption=>dispatch({type:'patch',patch:{caption}})} placeholder="Bir açıklama ekle…" placeholderTextColor={STORY.muted} style={s.input}/><Pill label="Galeriden medya ekle" disabled={disabled||sequence.length>=10} onPress={()=>{setTool(null);onAddMedia();}}>Medya ekle</Pill></>}
        {timelineExpanded&&<><View style={s.row}><Text style={s.small}>{clock(position)} · {clock(doc.media.trimStartMs)}–{clock(doc.media.trimEndMs)}</Text><Pill label="Bu kareyi kapak yap" disabled={coverBusy||frameBusy||doc.media.visible===false} onPress={()=>requestCover(position)}>Kapak</Pill>{(coverBusy||frameBusy)&&<ActivityIndicator color="#B55239"/>}</View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:4}}>{thumbnails.map((thumbnail,index)=><Pressable key={index} accessibilityRole="button" accessibilityLabel={`Video kapağı ${index+1}`} disabled={coverBusy||frameBusy||doc.media.visible===false||thumbnail.timeMs<doc.media.trimStartMs||thumbnail.timeMs>doc.media.trimEndMs} onPress={()=>requestCover(thumbnail.timeMs)} style={[s.videoThumb,Math.abs((doc.media.coverTimeMs||0)-thumbnail.timeMs)<100&&s.thumbSelected]}><Image source={thumbnail.image} style={StyleSheet.absoluteFill} contentFit="cover"/></Pressable>)}</ScrollView>
          <ValueSlider label="Video zaman çizgisi" value={position} min={doc.media.trimStartMs} max={doc.media.trimEndMs} onChange={requestSeek}/>
          <View style={s.trimRow}><View style={s.spacer}><Text style={s.small}>Başlangıç · {clock(doc.media.trimStartMs)}</Text><ValueSlider label="Video başlangıç noktası" value={doc.media.trimStartMs} min={0} max={Math.max(0,doc.media.trimEndMs-100)} onChange={requestSeek} onCommit={start=>dispatch({type:'trim',start,end:doc.media.trimEndMs})}/></View><View style={s.spacer}><Text style={s.small}>Bitiş · {clock(doc.media.trimEndMs)}</Text><ValueSlider label="Video bitiş noktası" value={doc.media.trimEndMs} min={doc.media.trimStartMs+Math.min(100,doc.media.durationMs)} max={doc.media.durationMs} onChange={requestSeek} onCommit={end=>dispatch({type:'trim',start:doc.media.trimStartMs,end})}/></View></View></>}
      </StoryEditorDrawer>}
      {composer&&<StoryTextComposer key={composer.layer?.id||'new'} layer={composer.layer} scene={composer.scene} onSave={commitText} onClose={()=>setComposer(null)}/>}
    </View>
  </KeyboardAvoidingView>;
}
const s=StyleSheet.create({trash:{position:'absolute',zIndex:15,alignSelf:'center',backgroundColor:'#211B19E8',borderRadius:24,paddingHorizontal:14,minHeight:48,flexDirection:'row',alignItems:'center',gap:8},trashActive:{backgroundColor:'#B55239'},hiddenChrome:{opacity:0},root:{flex:1,backgroundColor:'#000'},surface:{flex:1,backgroundColor:'#000'},topShade:{position:'absolute',top:0,left:0,right:0},scene:{position:'absolute',overflow:'hidden',borderRadius:0},loading:{...StyleSheet.absoluteFill,justifyContent:'center',alignItems:'center'},header:{position:'absolute',zIndex:5,flexDirection:'row',alignItems:'center',gap:2},spacer:{flex:1},tool:{width:44,height:44,borderRadius:22,backgroundColor:'#0007',justifyContent:'center',alignItems:'center'},active:{backgroundColor:'#B55239'},disabled:{opacity:.35},toolbar:{position:'absolute',zIndex:5},railContent:{gap:4,paddingVertical:2},selection:{position:'absolute',left:8,right:8,bottom:8,maxHeight:44,backgroundColor:STORY.glass,borderRadius:22},selectionContent:{alignItems:'center'},clock:{position:'absolute',bottom:10,alignSelf:'center',color:'#fff',fontSize:11,fontVariant:['tabular-nums'],backgroundColor:'#0008',paddingHorizontal:9,paddingVertical:5,borderRadius:12},footer:{position:'absolute',paddingHorizontal:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},draft:{minHeight:44,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:7},next:{minHeight:44,paddingHorizontal:20,borderRadius:24,backgroundColor:'#B55239',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8},actionText:{fontSize:13,fontWeight:'600',color:'#fff'},sequence:{position:'absolute'},trayContent:{gap:8,alignItems:'center'},thumb:{width:44,height:48,borderRadius:4,overflow:'hidden',backgroundColor:'#2A2422',justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:'transparent'},thumbSelected:{borderWidth:2,borderColor:'#B55239'},number:{position:'absolute',bottom:1,left:3,color:'#fff',fontSize:10,fontWeight:'700'},row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8,paddingVertical:3},small:{fontSize:12,color:STORY.muted},input:{minWidth:100,minHeight:44,color:STORY.ink,fontSize:14,paddingHorizontal:12,borderWidth:1,borderRadius:12,borderColor:STORY.line,backgroundColor:STORY.paper,flexGrow:1},videoThumb:{width:44,height:44,borderRadius:3,overflow:'hidden'},trimRow:{flexDirection:'row',gap:14},errorBanner:{position:'absolute',zIndex:10,backgroundColor:STORY.panel,borderRadius:12},error:{color:STORY.danger,fontSize:12,lineHeight:18,paddingHorizontal:12,paddingVertical:8}});
