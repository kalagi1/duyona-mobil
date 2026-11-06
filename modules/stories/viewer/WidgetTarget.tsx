import {useCallback,useEffect,useRef,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {ActivityIndicator,FlatList,Keyboard,KeyboardAvoidingView,Modal,Platform,Pressable,Text,TextInput,View} from 'react-native';
import ObjectFrame from '../editor/ObjectFrame';
import type {Layer,WidgetContent} from '../editor/model';
import WidgetCard,{SliderInput} from '../stickers/WidgetCard';
import {answerWidget,getWidget} from './widgetsApi';
import type {WidgetAnswer,WidgetState} from './widgetState';
type WidgetLayer=Extract<Layer,{kind:'sticker'}>&{content:WidgetContent};
export default function WidgetTarget({layer,storyId,ownerId,own,width,height,active,onHold}:{layer:WidgetLayer;storyId:number;ownerId:number;own:boolean;width:number;height:number;active:boolean;onHold:(held:boolean,id?:string)=>void}){
 const hold=useCallback((held:boolean)=>onHold(held,layer.id),[onHold,layer.id]);
 const touchHold=useCallback((held:boolean)=>onHold(held,layer.id+'-touch'),[onHold,layer.id]);
 const key=['stories-v1','widget',ownerId,storyId,layer.id],client=useQueryClient();
 const query=useQuery({queryKey:key,queryFn:({signal})=>getWidget(storyId,layer.id,signal),enabled:active,retry:false,staleTime:0});
 const [busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState(''),[modal,setModal]=useState<'question'|'results'|null>(null),[text,setText]=useState('');
 const [results,setResults]=useState<WidgetState|null>(null),[resultLoading,setResultLoading]=useState(false),[now,setNow]=useState(()=>Date.now());
 const pending=useRef<WidgetAnswer|null>(null),lock=useRef(false),alive=useRef(true),request=useRef<AbortController|null>(null),resultsLock=useRef(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;request.current?.abort();hold(false);touchHold(false);};},[hold,touchHold]);
 useEffect(()=>{if(!active||layer.content.kind!=='countdown')return;const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[active,layer.content.kind]);
 const close=useCallback(()=>{if(lock.current)return;Keyboard.dismiss();setModal(null);hold(false);},[hold]);
 async function send(value:WidgetAnswer){
  if(lock.current||own)return;lock.current=true;setBusy(true);setError('');hold(true);
  // Freeze the first attempted payload until its outcome is known. A timeout
  // retry cannot silently send text/a slider value the user edited afterward.
  pending.current ||= value;setUncertain(true);let completed=false;request.current=new AbortController();
  try{const next=await answerWidget(storyId,layer.id,pending.current,request.current.signal);client.setQueryData(key,next);pending.current=null;completed=true;if(alive.current){setUncertain(false);}if(alive.current){Keyboard.dismiss();setModal(null);}}
  catch(e:any){if(alive.current){if(e?.response?.status===409){try{const next=await getWidget(storyId,layer.id);client.setQueryData(key,next);if(next.mine){pending.current=null;setUncertain(false);completed=true;Keyboard.dismiss();setModal(null);}}catch{ /* Keep the original attempt for a safe retry. */ }}if([403,410,422].includes(e?.response?.status)){pending.current=null;setUncertain(false);if([403,410].includes(e?.response?.status))client.setQueryData(key,(old:WidgetState|undefined)=>old?{...old,active:false,can_respond:false}:old);}if(!completed)setError(e?.response?.data?.message||'Yanıt doğrulanamadı. Aynı yanıtla tekrar dene.');}}
  finally{lock.current=false;if(alive.current){setBusy(false);if(completed||!modal)hold(false);}}
 }
 async function loadResults(cursor?:number){
  if(resultsLock.current||!own)return;resultsLock.current=true;setResultLoading(true);setError('');hold(true);setModal('results');
  try{const page=await getWidget(storyId,layer.id,undefined,true,cursor);if(alive.current)setResults(previous=>cursor&&previous?{...page,responses:[...(previous.responses||[]),...(page.responses||[])]}:page);}
  catch(e:any){if(alive.current)setError(e?.response?.data?.message||'Sonuçlar alınamadı.');}finally{resultsLock.current=false;if(alive.current)setResultLoading(false);}
 }
 const data=query.data,canRespond=active&&data?.can_respond&&!busy&&!uncertain;
 const offset=data?Date.parse(data.server_now)-query.dataUpdatedAt:0;
 const footer=<View>{busy?<ActivityIndicator color="#B55239"/>:error?<Pressable accessibilityLabel="Sticker yanıtını tekrar dene" onPress={()=>{if(pending.current)void send(pending.current);else if(modal==='results')void loadResults();else void query.refetch();}}><Text style={{fontSize:11,color:'#efb19e',textAlign:'center'}}>{error} · Tekrar dene</Text></Pressable>:query.isError?<Pressable onPress={()=>void query.refetch()}><Text style={{fontSize:11,color:'#B55239',textAlign:'center'}}>Yüklenemedi · Tekrar dene</Text></Pressable>:!data?<ActivityIndicator color="#B55239"/>:own&&layer.content.kind!=='countdown'?<Pressable accessibilityLabel="Sticker sonuçlarını gör" onPress={()=>void loadResults()}><Text style={{color:layer.content.tone==='paper'?'#B55239':'white',fontSize:12,textAlign:'center'}}>Sonuçlar · {data.count??0}</Text></Pressable>:<Text style={{fontSize:11,color:layer.content.tone==='paper'?'#555':'#ddd',textAlign:'center'}}>{data.mine?'Yanıtın kaydedildi':!data.active?'Hikâyenin süresi doldu':''}</Text>}</View>;
 const slider=layer.content.kind==='slider'&&canRespond?<SliderInput emoji={layer.content.emoji} tone={layer.content.tone} disabled={!canRespond} onHold={touchHold} onValue={value=>void send({value})}/>:undefined;
 return <>
  <ObjectFrame transform={layer.transform} objectWidth={layer.width*width} width={width} height={height}><WidgetCard onHold={touchHold} content={layer.content} width={layer.width*width} height={layer.height*height} now={now+offset} counts={data?.options} total={data?.count} average={data?.average} onVote={canRespond?id=>void send({optionId:id}):undefined} onQuestion={canRespond?()=>{setModal('question');hold(true);}:undefined} slider={slider} footer={footer}/></ObjectFrame>
  <Modal visible={modal!==null} transparent animationType="slide" onRequestClose={close}><KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1,backgroundColor:'#0006',justifyContent:'flex-end'}}><Pressable accessibilityLabel="Sticker panelini kapat" onPress={close} style={{flex:1}}/><View style={{maxHeight:'65%',backgroundColor:'#191919',borderTopLeftRadius:24,borderTopRightRadius:24,padding:20,paddingBottom:38,gap:14}}>
   <View style={{flexDirection:'row',alignItems:'center'}}><Text style={{flex:1,color:'white',fontWeight:'700',fontSize:17}}>{layer.content.label}</Text><Pressable accessibilityLabel="Sticker panelini kapat" onPress={close}><Text style={{color:'white',fontSize:26}}>×</Text></Pressable></View>
   {modal==='question'?<><TextInput autoFocus multiline editable={!busy&&!uncertain} accessibilityLabel="Soru kutusu yanıtı" placeholder="Yanıtını yaz…" placeholderTextColor="#999" maxLength={500} value={text} onChangeText={setText} style={{color:'white',fontSize:16,minHeight:80,maxHeight:160}}/><Pressable accessibilityRole="button" disabled={!text.trim()||busy||uncertain||!data?.can_respond} onPress={()=>void send({text:text.trim()})} style={{padding:14,borderRadius:24,backgroundColor:'#B55239'}}><Text style={{color:'white',textAlign:'center'}}>Yanıt gönder</Text></Pressable><Text style={{fontSize:12,color:'#aaa'}}>Yanıtını yalnızca hikâye sahibi görür. Her sticker’a bir yanıt verebilirsin.</Text></>:<FlatList data={results?.responses||[]} keyExtractor={r=>String(r.id)} renderItem={({item})=><View style={{paddingVertical:10}}><Text style={{color:'white',fontWeight:'600'}}>{item.user?.username||item.user?.name||'Silinmiş hesap'}</Text><Text style={{color:'#ddd',marginTop:4}}>{'text'in item.answer?item.answer.text:'value'in item.answer?`${Math.round(item.answer.value*100)}%`:layer.content.kind==='poll'?layer.content.options.find(o=>o.id===('optionId'in item.answer?item.answer.optionId:''))?.label:''}</Text></View>} ListEmptyComponent={!resultLoading?<Text style={{color:'#aaa'}}>Henüz yanıt yok.</Text>:null} ListFooterComponent={results?.next_cursor?<Pressable disabled={resultLoading} onPress={()=>void loadResults(results.next_cursor!)}><Text style={{color:'#efb19e',padding:10}}>Daha fazla</Text></Pressable>:null}/>}
   {(resultLoading||busy)&&<ActivityIndicator color="#B55239"/>}{!!error&&<Pressable onPress={()=>{if(pending.current)void send(pending.current);else void loadResults();}}><Text style={{color:'#efb19e'}}>{error} · Tekrar dene</Text></Pressable>}
  </View></KeyboardAvoidingView></Modal>
 </>;
}
