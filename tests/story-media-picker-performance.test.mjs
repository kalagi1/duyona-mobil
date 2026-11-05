import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { performance } from 'node:perf_hooks';
import { readFile, writeFile } from 'node:fs/promises';
const source=await readFile(new URL('../modules/stories/media-picker/library.js',import.meta.url),'utf8');
const {createStoryMediaLibrary,createMediaPager,RECENT_ALBUM,MEDIA_PAGE_SIZE}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const results=[];
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
for(const total of [1000,5000,10000]) test(`${total} assets load on demand in bounded pages, without resolving originals`,async t=>{
  const runs=[];
  for(let round=0;round<8;round++) {
    let reads=0,created=0,maxBatch=0;
    const library=createStoryMediaLibrary({
      getAssetsAsync:async ({first,after})=>{
        reads++;maxBatch=Math.max(maxBatch,first);
        const start=after ? Number(after.split('-')[1])+1 : 0;
        const assets=Array.from({length:Math.min(first,total-start)},(_,offset)=>{
          const i=start+offset;created++;
          return {id:`asset-${i}`,uri:`ph://fixture-${i}`,filename:`fixture-${i}.jpg`,mediaType:i%4===0?'video':'photo',width:1080,height:1920,duration:i%4===0?12:0,creationTime:total-i,modificationTime:1};
        });
        return {assets,endCursor:assets.at(-1)?.id,hasNextPage:start+first<total,totalCount:total};
      },
      getAssetInfoAsync:async()=>{throw Error('Originals must not be resolved while browsing');},
    });
    const pager=createMediaPager(library),durations=[];
    const started=performance.now();
    let page=await pager.load(RECENT_ALBUM);
    const firstPageMs=performance.now()-started;
    assert.equal(created,MEDIA_PAGE_SIZE);
    assert.equal(reads,1);
    while(pager.hasMore) {
      const before=performance.now();page=await pager.load(RECENT_ALBUM,true);durations.push(performance.now()-before);
    }
    const elapsed=performance.now()-started;
    assert.equal(page.assets.length,total);assert.equal(new Set(page.assets.map(a=>a.id)).size,total);
    assert.equal(reads,Math.ceil(total/MEDIA_PAGE_SIZE));assert.equal(maxBatch,MEDIA_PAGE_SIZE);
    assert.equal(created,total);
    if(round) runs.push({firstPageMs,totalMs:elapsed,appendP95Ms:[...durations].sort((a,b)=>a-b)[Math.floor(durations.length*.95)],requests:reads,metadataKiB:Buffer.byteLength(JSON.stringify(page.assets))/1024});
  }
  const result={assets:total,requests:runs[0].requests,maxBatch:MEDIA_PAGE_SIZE,firstPageMedianMs:+median(runs.map(r=>r.firstPageMs)).toFixed(3),fullTraversalMedianMs:+median(runs.map(r=>r.totalMs)).toFixed(3),appendP95MedianMs:+median(runs.map(r=>r.appendP95Ms)).toFixed(3),serializedMetadataKiB:+runs[0].metadataKiB.toFixed(1)};
  results.push(result);t.diagnostic(JSON.stringify(result));
});
after(async()=>{
  if(process.env.DUYONA_PICKER_BENCHMARK_OUTPUT) await writeFile(process.env.DUYONA_PICKER_BENCHMARK_OUTPUT,JSON.stringify({scope:'Node.js metadata pagination with mocked native API; excludes native IO, thumbnails, device memory and scroll FPS',samples:7,warmupRuns:1,results},null,2)+'\n');
});
