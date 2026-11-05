const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./runtime.cjs');
const {FILTERS,ORIGINAL,filterParameters,validateFilter,originalFilter}=load('filters/model.ts');
const {createComposition,centeredTransform}=load('core/composition.ts');
const {createEditorHistory,editHistory}=load('editor/history.ts');
const {exportPlan}=load('export/plan.ts');
const {newText}=load('editor/tools.ts');
const photo={id:'source',kind:'photo',uri:'file:///source.jpg',width:1080,height:1920};
test('all six presets are bounded and intensity zero restores the original color pipeline',()=>{
 for(const preset of FILTERS){const p=filterParameters({...ORIGINAL,preset});assert.ok(Object.values(p).every(Number.isFinite));assert.deepEqual(filterParameters({...ORIGINAL,preset,intensity:0}),filterParameters(ORIGINAL));}
 assert.equal(filterParameters({...ORIGINAL,preset:'B&W'}).saturation,0);
 assert.equal(originalFilter(ORIGINAL),true);assert.equal(originalFilter({...ORIGINAL,brightness:.1}),false);
 for(const change of [{preset:'fake'},{intensity:-1},{sharpness:NaN},{temperature:2},{saturation:Infinity}])assert.throws(()=>validateFilter({...ORIGINAL,...change}));
});
test('filter history preserves original media identity and overlays through undo redo',()=>{
 const base=createComposition('filter-photo',{kind:'single',asset:photo,transform:centeredTransform(),muted:false});
 let h=createEditorHistory({...base,layers:[{...newText(),text:'Renkler değişmesin'}]});
 h=editHistory(h,{type:'filter',filter:{...ORIGINAL,preset:'Warm'}});assert.equal(h.present.background.asset.uri,photo.uri);assert.deepEqual(h.present.layers,base.layers.length?base.layers:h.entry.layers);
 h=editHistory(h,{type:'undo'});assert.equal(h.present.background.asset.filter,undefined);
 h=editHistory(h,{type:'redo'});assert.equal(h.present.background.asset.filter.preset,'Warm');assert.equal(photo.filter,undefined);
});
test('video export carries identical native filter parameters without altering source duration or mute',()=>{
 const asset={...photo,kind:'video',durationMs:3200,hasAudio:true,filter:{...ORIGINAL,preset:'Cinematic',sharpness:.4}};
 const scene=createComposition('filter-video',{kind:'single',asset,transform:centeredTransform(),muted:false}),plan=exportPlan(scene);
 assert.deepEqual(plan.filter,filterParameters(asset.filter));assert.equal(plan.sourceUri,photo.uri);assert.equal(plan.durationMs,3200);assert.equal(plan.muted,false);
});
