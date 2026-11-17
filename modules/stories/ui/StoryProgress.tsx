import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { STORY_UI } from '../config';
export default function StoryProgress({label,fraction,detail}:{label:string;fraction?:number;detail?:string}){
 const progress=typeof fraction==='number'&&Number.isFinite(fraction)?Math.max(0,Math.min(1,fraction)):undefined;
 return <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={progress===undefined?{text:label}:{min:0,max:100,now:Math.round(progress*100)}} accessibilityLiveRegion="polite" style={s.card}>
   <View style={s.row}><ActivityIndicator size="small" color="white"/><Text style={s.label}>{label}</Text>{progress!==undefined&&<Text style={s.percent}>{Math.round(progress*100)}%</Text>}</View>
   <View style={s.track}><View style={[s.fill,{width:progress===undefined?'28%':`${progress*100}%`,opacity:progress===undefined?.5:1}]}/></View>
   {!!detail&&<Text style={s.detail}>{detail}</Text>}
 </View>;
}
const s=StyleSheet.create({card:{width:'100%',maxWidth:320,alignSelf:'center',padding:18,gap:14,borderRadius:22,backgroundColor:STORY_UI.surface,borderWidth:StyleSheet.hairlineWidth,borderColor:STORY_UI.border},row:{flexDirection:'row',alignItems:'center',gap:10},label:{flex:1,color:'white',fontSize:14,fontWeight:'600'},percent:{color:'#bfc1c6',fontSize:12,fontVariant:['tabular-nums']},track:{height:3,borderRadius:2,overflow:'hidden',backgroundColor:'#ffffff16'},fill:{height:'100%',borderRadius:2,backgroundColor:'white'},detail:{fontSize:12,lineHeight:18,color:STORY_UI.muted}});
