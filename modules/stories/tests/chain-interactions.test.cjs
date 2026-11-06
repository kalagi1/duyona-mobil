/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs');
const {parseChainPage,chainJoinContent}=load('viewer/chainState.ts');
const page=()=>({prompt:'Bugünün güzel bir anı',join_label:'Bugünün güzel bir anı',join_status:'available',can_join:true,next_cursor:null,participants:[{story_id:7,user_id:1,name:'Duyona'}]});
test('chain protocol validates pages, permission and source topic while supporting older servers',()=>{
 const current=parseChainPage(page());assert.deepEqual(chainJoinContent(current,7),{kind:'chain',sourceStoryId:7,label:current.prompt});
 const legacy=page();delete legacy.join_label;delete legacy.join_status;assert.equal(chainJoinContent(parseChainPage(legacy),7).label,'Sen de Ekle');
 for(const bad of [{...page(),join_label:'Sahte konu'},{...page(),can_join:false},{...page(),next_cursor:99},{...page(),participants:[...page().participants,...page().participants]},{...page(),participants:[{story_id:-1,user_id:1,name:'x'}]}])assert.throws(()=>parseChainPage(bad));
 assert.throws(()=>chainJoinContent({...current,can_join:false},7));assert.throws(()=>chainJoinContent(current,0));
 const {newSticker}=load('editor/tools.ts'),{createComposition,centeredTransform,validateComposition}=load('core/composition.ts'),{parseInteractions,publicationInteractions}=load('viewer/interactions.ts');
 const scene=createComposition('chain',{kind:'single',asset:{kind:'photo',id:'a',uri:'file:///photo.jpg',width:1080,height:1920},transform:centeredTransform(),muted:false});
 const composition={...scene,layers:[newSticker(chainJoinContent(current,7))]};validateComposition(composition);
 assert.deepEqual(parseInteractions(publicationInteractions(composition))[0].content,chainJoinContent(current,7));
});
function fixture(){
 let cursor=0;const hooks=[],events=[];
 const react={useRef:v=>{const i=cursor++;return hooks[i]??(hooks[i]={current:v});},useState:v=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],v=>{hooks[i]=typeof v==='function'?v(hooks[i]):v;}];}};
 const query={data:{pages:[page()]},isError:false,isFetching:false,isFetchingNextPage:false,isFetchNextPageError:false,hasNextPage:false,fetchNextPage:async()=>events.push('more'),refetch:async()=>events.push('retry')};
 const jsx=(type,props)=>({type,props}),rn={Platform:{OS:'ios'},StyleSheet:{create:x=>x}};for(const n of ['ActivityIndicator','FlatList','Modal','Pressable','Text','View'])rn[n]=n;
 const deps={'../ui/StoryUserAvatar':{__esModule:true,default:'Avatar'},'../config':load('config.ts'),react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':rn,'expo-router':{router:{push:value=>events.push(['push',value])}},'@tanstack/react-query':{useInfiniteQuery:()=>query},'react-native-safe-area-context':{useSafeAreaInsets:()=>({bottom:34})},'./chainsApi':{},'../editor/stickerStudio':load('editor/stickerStudio.ts'),'../feedback/haptics':{storyHaptic(){}},'../ui/StoryIcon':{__esModule:true,default:'Icon'}};
 const m={exports:{}},code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../viewer/ChainSheet.tsx'),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>{assert.ok(name in deps,name);return deps[name];},m,m.exports);
 const flat=n=>Array.isArray(n)?n.flatMap(flat):!n||typeof n!=='object'?[]:[n,...flat(n.props?.children)];
 const render=()=>{cursor=0;return flat(m.exports.default({storyId:7,ownerId:2,onClose:()=>events.push('close')}));};
 const find=label=>{const node=render().find(n=>n.props?.accessibilityLabel===label);assert.ok(node,label);return node.props;};
 return{query,events,render,find};
}
test('chain pagination keeps content visible, deduplicates stories and hides data when access fails',()=>{
 const f=fixture();f.query.isFetching=true;f.query.isFetchingNextPage=true;f.query.data.pages.push({...page(),participants:[...page().participants,{story_id:8,user_id:3,name:'User'}]});
 assert.ok(f.find('Galeriden hikâye ekle'));assert.equal(f.render().find(n=>n.type==='FlatList').props.data.length,2);
 f.query.isError=true;f.query.isFetchNextPageError=true;assert.equal(f.render().find(n=>n.type==='FlatList').props.data.length,2);
 f.query.error={response:{status:403}};assert.equal(f.render().find(n=>n.type==='FlatList').props.data.length,0);
 f.query.isFetchNextPageError=false;assert.equal(f.render().find(n=>n.type==='FlatList').props.data.length,0);assert.ok(!f.render().some(n=>n.props?.accessibilityLabel==='Galeriden hikâye ekle'));
});
test('chain join dismisses the native modal before navigating and prevents duplicate navigation',()=>{
 const f=fixture();f.find('Galeriden hikâye ekle').onPress();f.find('Galeriden hikâye ekle').onPress();assert.deepEqual(f.events,[]);
 const modal=f.render().find(n=>n.type==='Modal');assert.equal(modal.props.visible,false);modal.props.onDismiss();modal.props.onDismiss();
 assert.deepEqual(f.events,['close',['push',{pathname:'/story/gallery',params:{chainStoryId:'7'}}]]);
});
test('unavailable chains keep participation disabled',()=>{
 const f=fixture();f.query.data.pages[0]={...page(),can_join:false,join_status:'joined'};
 assert.equal(f.find('Galeriden hikâye ekle').disabled,true);
});
test('chain rows use each visible participant photo and identity',()=>{
 const f=fixture(),person={story_id:7,user_id:1,name:'Duyona',profile_image:'avatars/participant.jpg',avatar_url:'https://cdn.example.com/person.jpg'};
 f.query.data.pages[0].participants=[person];const list=f.render().find(n=>n.type==='FlatList').props;
 const flat=n=>Array.isArray(n)?n.flatMap(flat):!n||typeof n!=='object'?[]:[n,...flat(n.props?.children)];
 const avatar=flat(list.renderItem({item:person})).find(n=>n.type==='Avatar').props;
 assert.equal(avatar.user.id,person.user_id);assert.equal(avatar.user.profile_image,person.profile_image);assert.equal(avatar.user.avatar_url,person.avatar_url);
});
