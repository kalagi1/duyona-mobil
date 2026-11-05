const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./runtime.cjs');
const {parseInteractions,publicationInteractions,interactionTarget}=load('viewer/interactions.ts');
const {createComposition,centeredTransform}=load('core/composition.ts');
const layer=content=>({id:'sticker-1',kind:'sticker',transform:{x:.4,y:.6,scale:1.7,rotation:.25},width:.45,height:.07,content});
const mention=layer({kind:'mention',userId:'2',label:'test'});
test('publication preserves semantic targets, geometry and layer order; old media is never guessed from pixels',()=>{
 const scene=createComposition('test',{kind:'single',asset:{id:'photo',uri:'file:///a.jpg',kind:'photo',width:1080,height:1920},transform:centeredTransform(),muted:false});
 assert.equal(publicationInteractions(scene),undefined);
 const metadata=publicationInteractions({...scene,layers:[mention]});assert.deepEqual(metadata,{version:1,items:[mention]});
 assert.deepEqual(parseInteractions(metadata),[mention]);assert.deepEqual(parseInteractions(null),[]);assert.deepEqual(parseInteractions({version:0,items:[mention]}),[]);
});
test('mention, location and links have exact valid destinations',()=>{
 assert.deepEqual(interactionTarget(mention),{kind:'profile',id:'2'});
 const location=layer({kind:'location',placeId:'1',label:'İstanbul',latitude:41.01,longitude:28.97});
 assert.equal(interactionTarget(location).url,'https://maps.apple.com/?ll=41.01,28.97&q=%C4%B0stanbul');
 const link=layer({kind:'link',label:'Site',url:'https://duyona.com/path'});assert.equal(interactionTarget(link).url,'https://duyona.com/path');
});
test('malicious links, invalid profiles, out of bounds coordinates and duplicate IDs are rejected',()=>{
 for(const content of [{kind:'mention',userId:'../../2',label:'bad'},{kind:'link',url:'javascript:alert(1)',label:'bad'},{kind:'link',url:'https://u:p@example.com',label:'bad'},{kind:'location',placeId:'1',label:'bad',latitude:91,longitude:0}]) assert.deepEqual(parseInteractions({version:1,items:[layer(content)]}),[]);
 assert.equal(parseInteractions({version:1,items:[mention,mention]}).length,1);
 assert.deepEqual(parseInteractions({version:1,items:[{...mention,transform:{...mention.transform,x:4}}]}),[]);
});
