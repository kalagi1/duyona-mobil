const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./runtime.cjs');
const {nextExpiryDelay,visibleGroups}=load('viewer/lifetime.ts');
const now=Date.parse('2026-11-05T12:00:00Z');
const item=(id,created,expires)=>({id,created_at:new Date(created).toISOString(),expires_at:new Date(expires).toISOString()});
const group=(items,offset=0)=>({user:{id:1},items,serverOffsetMs:offset});
test('expiry deadlines honor server clock and the 24 hour cap without periodic ticks',()=>{
 const data=[group([item(1,now-1000,now+5000),item(2,now,now+999999999)],2000)];
 assert.equal(nextExpiryDelay(data,now),3001);
 assert.equal(nextExpiryDelay(data,now+3001),86400000-2000-3001+1);
 assert.equal(nextExpiryDelay(data,now+86400000),null);
 assert.equal(nextExpiryDelay([],now),null);
});
test('expiry removes only expired entries and preserves unchanged group identity',()=>{
 const first=group([item(1,now-10000,now+5000)]),second=group([item(2,now-1000,now+10000)]);
 assert.equal(visibleGroups([first,second],now)[0],first);
 const result=visibleGroups([first,second],now+5000);
 assert.equal(result.length,1);assert.equal(result[0],second);
 assert.deepEqual(visibleGroups([first,second],now+10000),[]);
});
