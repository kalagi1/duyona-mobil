import test from 'node:test';
import assert from 'node:assert/strict';
import { createStoryDocument, createEditorState, storyEditorReducer } from '../modules/stories/core/document.js';
import { constrainTextTransform } from '../modules/stories/core/editorModel.js';
import { STORY_TEXT_FONTS, STORY_TEXT_COLORS, textTypography, textSurface, textBackground, backgroundMode, estimateTextHeight } from '../modules/stories/editor/textStyles.js';
import { buildScenePlan, compareScenePlans } from '../modules/stories/export/sceneBuilder.js';
import { adaptPhotoExport } from '../modules/stories/export/adapter.js';

test('every picker font is an existing export alias; typography scales from canonical coordinates',()=>{
 assert.deepEqual(STORY_TEXT_FONTS.map(([name])=>name),['Roboto','StoryNeo','StoryDidot','StoryCondensed','StoryType','StoryMarker','StorySerif']);
 const layer={fontFamily:'StoryMarker',fontSize:100,color:'#2196F3',background:'#FFFFFFB3',align:'right',bold:true,italic:true,lineHeight:1.4,letterSpacing:4,shadow:true};
 const style=textTypography(layer,.3);assert.equal(style.fontSize,30);assert.equal(style.lineHeight,42);assert.equal(style.letterSpacing,1.2);assert.equal(style.textAlign,'right');
 assert.equal(style.includeFontPadding,false);assert.equal(textSurface(layer,.3).backgroundColor,'#FFFFFFB3');
});
test('palette has primary and expanded colors; solid/translucent backgrounds contrast with text',()=>{
 assert.ok(STORY_TEXT_COLORS.length>=16);assert.ok(STORY_TEXT_COLORS.includes('#B55239'));
 assert.equal(textBackground('#FFFFFF','solid'),'#171416');assert.equal(textBackground('#171416','solid'),'#FFFFFF');
 assert.equal(textBackground('#fff','translucent'),'#171416B3');assert.equal(textBackground('#171416','none'),'transparent');
 assert.equal(backgroundMode('#FFFFFFB3'),'translucent');assert.equal(backgroundMode('#0000'),'none');
});
test('wrapping estimates preserve explicit line breaks and detect long multiline overflow',()=>{
 const style={width:760,fontSize:72,lineHeight:1.3};
 assert.ok(estimateTextHeight({...style,text:'A\n\nB\n'})>estimateTextHeight({...style,text:'A\nB'}));
 assert.ok(estimateTextHeight({...style,text:'\n'.repeat(200)})>1800);
});
test('text drag/scale/rotation bounds keep fitting text inside and oversized text recoverable',()=>{
 const layer={width:760,height:180};
 for(const scale of [.15,1,1.2,8])for(const rotation of [0,Math.PI/4,Math.PI/2])for(const value of [-100000,100000]){
  const next=constrainTextTransform(layer,{x:value,y:value,scale,rotation});
  const boxW=(760*Math.abs(Math.cos(rotation))+180*Math.abs(Math.sin(rotation)))*scale;
  const boxH=(760*Math.abs(Math.sin(rotation))+180*Math.abs(Math.cos(rotation)))*scale;
  const left=next.x+380-boxW/2,top=next.y+90-boxH/2;
  if(boxW<=1080){assert.ok(left>=-1e-8);assert.ok(left+boxW<=1080+1e-8);}else{assert.ok(left<=1040+1e-8);assert.ok(left+boxW>=40-1e-8);}
  if(boxH<=1920){assert.ok(top>=-1e-8);assert.ok(top+boxH<=1920+1e-8);}else{assert.ok(top<=1880+1e-8);assert.ok(top+boxH>=40-1e-8);}
 }
});
test('multiple text layers retain whitespace, styles, z-order and transforms in the photo export plan',()=>{
 let state=createEditorState(createStoryDocument({uri:'file:///photo.jpg',type:'image',width:1080,height:1920}));
 for(let i=0;i<3;i++)state=storyEditorReducer(state,{type:'add-layer',layer:{id:`text-${i}`,type:'text',text:'  İlk satır\n\nson satır  ',x:100,y:250+i*300,width:760,height:230,fontSize:80,fontFamily:STORY_TEXT_FONTS[i][0],color:STORY_TEXT_COLORS[i],background:i===0?'transparent':textBackground(STORY_TEXT_COLORS[i],i===1?'solid':'translucent'),align:['left','center','right'][i],rotation:.25*i,scale:1.1}});
 const spec=adaptPhotoExport(state.document);
 const small=buildScenePlan(state.document,324),large=buildScenePlan(spec.document,1080);
 assert.equal(compareScenePlans(small,large).matches,true);
 assert.deepEqual(large.frames.filter(frame=>frame.type==='text').map(frame=>frame.id),['text-0','text-1','text-2']);
 assert.ok(large.frames.filter(frame=>frame.type==='text').every(frame=>frame.text==='  İlk satır\n\nson satır  '));
 const original=state.document;state=storyEditorReducer(state,{type:'update-layer',id:'text-1',patch:{text:'Yeni',fontFamily:'StoryMarker',color:'#2196F3',background:'#FFFFFF',align:'right'}});
 assert.deepEqual(state.document.layers[0],original.layers[0]);state=storyEditorReducer(state,{type:'undo'});assert.deepEqual(state.document.layers,original.layers);
 state=storyEditorReducer(state,{type:'redo'});assert.equal(state.document.layers[1].text,'Yeni');
});

test('new font choices resolve to bundled files with embedded SIL OFL metadata',async()=>{
 const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('../modules/stories/export/fonts.js',import.meta.url),'utf8');
 const assets=new Map([...source.matchAll(/([A-Za-z][\w-]*|'[^']+')\s*:\s*require\('([^']+)'\)/g)].map(match=>[match[1].replaceAll("'",''),match[2]]));
 for(const [family] of STORY_TEXT_FONTS){
  assert.ok(assets.has(family),family);
  const data=await readFile(new URL(assets.get(family),new URL('../modules/stories/export/fonts.js',import.meta.url)));
  const count=data.readUInt16BE(4);let licenses=[];
  for(let i=0;i<count;i++)if(data.toString('ascii',12+i*16,16+i*16)==='name'){
   const offset=data.readUInt32BE(20+i*16),records=data.readUInt16BE(offset+2),start=data.readUInt16BE(offset+4);
   for(let j=0;j<records;j++){
    const entry=offset+6+j*12,platform=data.readUInt16BE(entry),id=data.readUInt16BE(entry+6),length=data.readUInt16BE(entry+8),at=offset+start+data.readUInt16BE(entry+10);
    if(id===13&&platform===3){const raw=data.subarray(at,at+length);let value='';for(let p=0;p<raw.length;p+=2)value+=String.fromCharCode(raw.readUInt16BE(p));licenses.push(value);}
   }
  }
  assert.ok(licenses.some(value=>value.includes('SIL Open Font License')),family);
 }
});
