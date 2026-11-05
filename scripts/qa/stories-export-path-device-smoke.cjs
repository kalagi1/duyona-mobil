// Physical JS->native contract test. The supplied PNG is a named fixture,
// not a capture of the editor; this does not simulate a Save button tap.
const { runDeviceProbe } = require('./stories-inspector-client.cjs');
async function probe(mod) {
  const fs=mod('node_modules/expo-file-system/src/legacy/index.ts');
  if(!fs.documentDirectory.includes('/var/mobile/'))throw Error('Physical iPhone required');
  const {createComposition,centeredTransform}=mod('modules/stories/core/composition.ts');
  const {renderExport}=mod('modules/stories/export/exporter.ts');
  const native=mod('modules/stories/export/native.ts').exportNative();
  const ml=mod('node_modules/expo-media-library/src/index.ts');
  const uri=fs.documentDirectory+'story-export-qa/base.png';
  const sourceBefore=await fs.getInfoAsync(uri,{md5:true});
  const scene=createComposition('phase061-path-qa',{kind:'single',asset:{id:'fixture',kind:'photo',uri,width:1080,height:1920},transform:centeredTransform(),muted:false});
  // Match actual iOS view-shot's unprefixed return value.
  const output=await renderExport(scene,async()=>decodeURIComponent(uri.replace('file://','')),new AbortController().signal,()=>{});
  const id=await native.saveToLibraryAsync(output.uri);
  const info=await new ml.Asset('ph://'+id).getInfo();
  const after=await fs.getInfoAsync(uri,{md5:true});
  if(sourceBefore.md5!==after.md5||info.width!==1080||info.height!==1920)throw Error('Source or saved asset mismatch');
  const report={fixtureBased:true,usesSnapshotRenderer:false,buttonTapTest:false,output,saved:{filename:info.filename,width:info.width,height:info.height,mediaType:info.mediaType},originalUnchanged:true};
  await fs.writeAsStringAsync(fs.documentDirectory+'story-export-qa/path-report.json',JSON.stringify(report,null,2));
  return report;
}
runDeviceProbe(probe,{},'iPhone').then(report=>{console.log(JSON.stringify(report,null,2));if(!report.passed)process.exitCode=1;}).catch(error=>{console.error(error.message);process.exitCode=1;});
