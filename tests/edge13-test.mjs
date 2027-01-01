import {readFileSync,existsSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import worker from '../src/relay.js';
const sql = ['squad/drizzle/0000_links.sql','../drizzle/0000_links.sql'].map(s=>new URL(s,new URL('../src/',import.meta.url))).find(f=>existsSync(f));
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(sql,'utf8'));
const env={DB:{
 prepare(s){return {bind(...p){return {stm:db.prepare(s),p,run(){return this.stm.run(...p)}}}}},
 async batch(list){
   db.exec('BEGIN');
   try{
    const out=list.map(({stm,p})=>stm.columns().length?{results:stm.all(...p)}:{meta:stm.run(...p)});
    db.exec('COMMIT');return out
   }catch(e){db.exec('ROLLBACK');throw e}
 }
}};
const id=i=>i===0?'lead':i.toString(16).padStart(24,'0');

// Each import owns independent module state. Only SQLite and the simulated
// Cache API are shared. Keep expired entries to exercise the worker's own TTL.
const isolate=async name=>(await import('../src/relay.js?test='+name)).default;
const second=await isolate('second'),third=await isolate('third');
const clock=Date.now,oldCaches=Object.getOwnPropertyDescriptor(globalThis,'caches');
let now=clock();
const shared=new Map(),url=k=>typeof k==='string'?k:k.url;
const cache={
 async put(k,res){shared.set(url(k),await res.text())},
 async match(k){const v=shared.get(url(k));if(v!==undefined)return new Response(v)}
};
const origin='https://squad.test',pop='TST',room=id(777);
async function send(w,path,i,n,extra={},status=200,headers={}){
 const req=new Request(origin+path,{method:'POST',headers:{origin,'Content-Type':'application/json',...headers},
  body:JSON.stringify({room,id:id(i),key:id(i+200),version:12,edge:1,packet:{n},...extra})});
 req.cf={colo:pop};
 const work=[];
 const res=await w.fetch(req,env,{waitUntil:p=>work.push(p)});
 await Promise.all(work);
 assert.equal(res.status,status,path+' seat '+i+' seq '+n);
 assert.equal(res.headers.get('cache-control'),'no-store');
 assert.equal(res.headers.get('x-rift-relay'),'12');
 assert.equal(res.headers.get('x-rift-fast'),'1');
 assert.equal(res.headers.get('x-rift-pop'),pop);
 return res.json()
}
const link=(i,n,extra,status)=>send(worker,'/link',i,n,extra,status);
const fast=(w,i,n,take=[],extra={},status,headers)=>send(w,'/link-fast',i,n,{take,...extra},status,headers);
const rows=()=>db.prepare('SELECT * FROM links ORDER BY uid').all();
try{
 Date.now=()=>now;
 globalThis.caches={open:async()=>cache};
 const fake='e'.repeat(32);
 await link(0,1,{packet:{n:1,_edge:[fake,'FAKE']}});
 const [host]=await link(1,1,{packet:{n:1,_edge:[fake,'FAKE']}});
 const [peer]=await link(0,2);
 const lead=host[3][0],guest=peer[3][0];
 for(const [row,i] of [[host,0],[peer,1]]){
  assert.match(row[3][0],/^[a-f0-9]{32}$/);
  assert.notEqual(row[3][0],fake);
  assert.deepEqual(row,[id(i),{n:1},null,[row[3][0],pop]]);
  assert(!JSON.stringify(row).includes(id(i+200)))
 }
 assert.notEqual(lead,guest);
 assert.deepEqual(await link(1,2,{edge:0,packet:{n:2,_edge:[fake,pop]}}),[['lead',{n:2},null]]);
 assert.deepEqual(await link(0,3),[[id(1),{n:2},null]]);
 await link(1,3);
 await link(1,4,{key:id(999)},409);
 assert.deepEqual(await link(0,4),[[id(1),{n:3},null,[guest,pop]]]);
 console.log('PASS /link binds per-seat mailboxes, strips forged metadata and keeps legacy rows unchanged');

 const normal=rows(),readGuest=[[id(1),guest,0]],readHost=[['lead',lead,0]];
 const shot={n:9,fire:1},state={n:10,t:1};
 await fast(worker,1,9,[],{packet:shot});
 for(const extra of [{key:id(999)},{room:id(778)},{id:id(2)}]){
  await fast(worker,1,91,[],{...extra,packet:{n:91,fire:0,_edge:[guest,pop]}})
 }
 await fast(worker,1,8);
 await fast(worker,1,9,[],{packet:{n:9,fire:0}});
 assert.deepEqual(await fast(worker,0,9,readGuest),[[id(1),shot]]);
 assert.deepEqual(await fast(second,0,10,readGuest,{packet:state}),[[id(1),shot]]);
 assert.deepEqual(await fast(third,1,10,readHost),[['lead',state]]);
 assert.deepEqual(await fast(second,0,11,[[id(1),guest,9]]),[[id(1),{n:10}]]);
 assert.deepEqual(await fast(second,0,12,[[id(1),guest,10]]),[]);
 assert.deepEqual(await fast(second,0,13,[[id(2),guest,0],[id(1),fake,0]]),[]);
 assert.deepEqual(rows(),normal);
 console.log('PASS mailbox write isolation, sequence filtering, bidirectional cross-isolate reads, unchanged D1 rows');

 for(const extra of [
  {room:'invalid'},{id:'invalid'},{key:'invalid'},{packet:null},
  ...[0,-1,1.5,'1',Number.MAX_SAFE_INTEGER+1].map(n=>({packet:{n}})),
  {take:null},{take:{}},{take:[null]},{take:[['lead',lead,0]]},{take:[[id(1),'bad',0]]},
  ...[-1,1.5,'1',Number.MAX_SAFE_INTEGER+1].map(n=>({take:[[id(1),guest,n]]})),
  {take:Array(12).fill(readGuest[0])}
 ])await fast(worker,0,100,[],extra,400);
 await fast(worker,1,100,readGuest,{},400);
 await fast(worker,1,100,[...readHost,...readHost],{},400);
 await fast(worker,1,100,[],{packet:{n:100,pad:'a'.repeat(4501)}},413);
 await fast(worker,0,100,[],{packet:{n:100,pad:'a'.repeat(24001)}},413);
 await fast(worker,1,100,[],{},403,{origin:'https://other.test'});
 await fast(worker,1,100,[],{},400,{'Content-Type':'text/plain'});
 assert.deepEqual(await fast(second,0,14,[[id(1),guest,10]]),[]);
 console.log('PASS invalid seats, counters, take lists, payload sizes, origin and content type');

 // A cold writer has no local sequence history. Its late n=42 must not
 // overwrite a completed n=51 mirror from another isolate.
 await fast(worker,1,51);
 await fast(await isolate('late'),1,42);
 const cold=await isolate('cold');
 assert.deepEqual(await fast(cold,0,52,[[id(1),guest,45]]),[[id(1),{n:51}]]);
 assert.deepEqual(await fast(cold,0,53,[[id(1),guest,51]]),[]);
 console.log('PASS late cross-isolate write preserves the higher cached sequence');

 now+=1500;
 assert.deepEqual(await fast(second,0,15,readGuest),[]);
 assert.deepEqual(await fast(await isolate('expired'),0,16,readGuest),[]);
 console.log('PASS expired local and cached packets are ignored');

 const fail=async()=>{throw Error('simulated cache outage')};
 let n=60;
 for(const api of [undefined,{open:fail},{open:async()=>({match:fail,put:fail})},
                   {open:async()=>({match:async()=>undefined,put:fail})}]){
  globalThis.caches=api;
  const fire={n:++n,fire:n};
  await fast(worker,1,n,readHost,{packet:fire});
  assert.deepEqual(await fast(worker,0,n,readGuest),[[id(1),fire]]);
  assert.deepEqual(await fast(await isolate('miss'+n),0,n,readGuest),[]);
  await link(1,n,{packet:fire});
  assert.deepEqual(await link(0,n),[[id(1),fire,null,[guest,pop]]]);
  assert.deepEqual(await link(1,n+1),[['lead',{n},null,[lead,pop]]]);
  ++n
 }
 console.log('PASS missing or failing cache preserves local exchange and bidirectional /link fallback');

 globalThis.caches={open:async()=>cache};
 for(let i=2;i<=11;i++)await link(i,1);
 await link(12,1,{},409);
 const seats=await link(0,80);
 assert.equal(seats.length,11);
 const take=seats.map(([uid,,,addr])=>[uid,addr[0],0]);
 assert.equal(new Set(take.map(t=>t[1])).size,11);
 for(let i=1;i<=11;i++)await fast(worker,i,80+i);
 const fanout=await fast(await isolate('fanout'),0,92,take);
 assert.deepEqual(fanout,take.map(([uid])=>[uid,{n:80+parseInt(uid,16)}]));
 console.log('PASS one host reads eleven guest mailboxes in one request, extra seat rejected by /link');
} finally {
 Date.now=clock;
 if(oldCaches)Object.defineProperty(globalThis,'caches',oldCaches);else delete globalThis.caches;
 db.close()
}
