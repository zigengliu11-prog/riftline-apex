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

// This harness emulates only the Worker upgrade and browser messages.
// No connection, domain, credentials or deployed service are used.
const origin='https://squad.test',room=id(777);
const saved=new Map(['Response','WebSocketPair','caches','setTimeout'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
const realResponse=globalThis.Response,clock=Date.now,realTimer=globalThis.setTimeout;
let now=clock();
class UpgradeResponse extends realResponse {
  constructor(body,options={}){
    if(options.status===101){
      assert.equal(body,null);assert.ok(options.webSocket);
      super(null,{status:200});
      Object.defineProperty(this,'status',{value:101});
      this.webSocket=options.webSocket
    }else super(body,options)
  }
}
class Pair {
  constructor(){
    const listeners=new Map();
    const client={messages:[],closed:null,async post(data){
      assert.equal(client.closed,null);assert.equal(server.readyState,1);
      const raw=typeof data==='string'||ArrayBuffer.isView(data)?data:JSON.stringify(data);
      const start=client.messages.length;
      await listeners.get('message')({data:raw});
      return client.messages.slice(start)
    }};
    const server={
      readyState:0,
      accept(){assert.equal(this.readyState,0);this.readyState=1},
      addEventListener(type,listener){listeners.set(type,listener)},
      send(text){assert.equal(this.readyState,1);client.messages.push(JSON.parse(text))},
      close(code){this.readyState=3;client.closed=code}
    };
    this[0]=client;this[1]=server
  }
}
async function upgrade(headers={origin,upgrade:'websocket'},status=101){
  const r=await worker.fetch(new Request(origin+'/link-ws',{headers}),env);
  assert.equal(r.status,status);
  if(status===101)assert.ok(r.webSocket);
  return r
}
const open=async()=>(await upgrade()).webSocket;
const msg=(i,n,take=[],extra={})=>({room,id:id(i),key:id(200+i),packet:{n},take,...extra});
async function send(path,data,status=200,mod=worker){
 const req=new Request(origin+path,{method:'POST',headers:{origin,'Content-Type':'application/json'},
   body:JSON.stringify({version:12,edge:1,...data})});
 req.cf={colo:'TST'};
 const jobs=[];
 const res=await mod.fetch(req,env,{waitUntil:p=>jobs.push(p)});
 await Promise.all(jobs);
 assert.equal(res.status,status,path);
 assert.equal(res.headers.get('x-rift-relay'),'12');
 assert.equal(res.headers.get('x-rift-resume'),'15');
 assert.equal(res.headers.get('x-rift-socket'),'1');
 assert.equal(res.headers.get('cache-control'),'no-store');
 return res.json()
}
const link=(i,n,extra={},status=200)=>send('/link',msg(i,n,[],extra),status);
const fast=(data,mod)=>send('/link-fast',data,200,mod);
const rows=()=>db.prepare('SELECT * FROM links ORDER BY uid').all();
// Simulate only the bounded sleeps used by a held response. Publish fresh
// snapshots between reads. Timeouts are tested without waiting on wall time.
async function held(input,onTick=()=>{},mod=worker){
 let ticks=0,problem;
 const start=now;
 globalThis.setTimeout=(fn,ms,...args)=>{
   if(ms>350)return realTimer(fn,ms,...args);
   return setImmediate(async()=>{
     try{
       now+=ms;
       await onTick(++ticks,now-start)
     }catch(e){problem=e}
     fn(...args)
   })
 };
 try{
   const body=await fast(input,mod);
   if(problem)throw problem;
   return {body,ticks,elapsed:now-start}
 }finally{globalThis.setTimeout=realTimer}
}
try{
 Date.now=()=>now;
 globalThis.Response=UpgradeResponse;
 globalThis.caches=undefined;
 globalThis.WebSocketPair=undefined;
 await upgrade({origin:'https://other.test',upgrade:'websocket'},403);
 await upgrade({upgrade:'websocket'},403);
 assert.equal((await upgrade(undefined,426)).headers.get('x-rift-upgrade'),'runtime');
 globalThis.WebSocketPair=Pair;
 assert.equal((await upgrade({origin},426)).headers.get('x-rift-upgrade'),'transport');
 console.log('PASS socket origin and upgrade checks, unsupported runtime and transport');

 // The actual /link admission exchange must supply the capabilities. No
 // dependency on the Worker's internal address calculation or mailbox map.
 await link(0,1);
 const [host]=await link(1,1);
 for(let seat=2;seat<=11;seat++)await link(seat,1);
 await link(12,1,{},409);
 await link(1,2,{key:id(987)},409);
 const seats=await link(0,2),before=rows();
 assert.equal(seats.length,11);
 const tag=new Map([host,...seats].map(row=>[row[0],row[3][0]]));
 const take=(i,n=0)=>[id(i),tag.get(id(i)),n];
 const lead=await open(),guest=await open();
 const fire={n:8,c:[[1,'f']]},snapshot={n:11,round:1,t:0.8};
 assert.deepEqual(await guest.post(msg(1,8,[take(0)],{packet:fire})),[]);
 await guest.post(msg(1,7));
 await guest.post(msg(1,8,[],{packet:{n:8,c:[]}}));
 assert.deepEqual(await lead.post(msg(0,11,[take(1)],{packet:snapshot})),[[[id(1),fire]]]);
 assert.deepEqual(await guest.post(msg(1,8,[take(0,10)])),[[['lead',snapshot]]]);
 assert.deepEqual(await lead.post(msg(0,10,[take(1,8)])),[]);
 assert.deepEqual(await guest.post(msg(1,8,[take(0,11)])),[]);
 assert.deepEqual(await fast(msg(0,10,[take(1)])),[[id(1),fire]]);
 assert.deepEqual(await fast(msg(1,8,[take(0)])),[['lead',snapshot]]);
 console.log('PASS admitted mailboxes, reordered sends, duplicate suppression, WS/HTTP interoperability');

 // Wrong credentials on a new socket must never replace an admitted
 // mailbox. A connected socket cannot switch identities mid-stream.
 for(const extra of [{key:id(990)},{room:id(991)},{id:id(3)}]){
   const wrong=await open();
   await wrong.post(msg(1,990,[],extra));
   assert.deepEqual(await lead.post(msg(0,11,[take(1)])),[[[id(1),fire]]]);
   const sw=await open();
   await sw.post(msg(1,8));
   await sw.post(msg(1,991,[],extra));
   assert.equal(sw.closed,1008)
 }
 const other=await open();
 await other.post(msg(2,9));
 assert.deepEqual(await lead.post(msg(0,11,[[id(2),tag.get(id(1)),0],[id(1),tag.get(id(2)),0],[id(2),'e'.repeat(32),0]])),[]);
 for(const bad of [
   '{',new Uint8Array([1]),msg(1,0),msg(1,1.5),msg(1,9,[take(2)]),msg(1,9,[take(0),take(0)]),
   msg(0,12,Array(12).fill(take(1))),msg(0,12,[take(1,-1)]),msg(1,9,[['lead','wrong',0]]),
   msg(1,9,[],{packet:{n:9,pad:'x'.repeat(5200)}}),msg(0,12,[],{packet:{n:12,pad:'x'.repeat(29500)}})
 ]){
   const ws=await open();
   await ws.post(bad);assert.equal(ws.closed,1008);assert.deepEqual(ws.messages,[])
 }
 assert.deepEqual(await lead.post(msg(0,11,[take(1)])),[[[id(1),fire]]]);
 assert.deepEqual(rows(),before);
 console.log('PASS credential isolation, identity pinning, invalid reads and payload rejection');

 const readers=[guest,other];
 for(let i=3;i<=11;i++)readers.push(await open());
 for(let i=1;i<=11;i++)await readers[i-1].post(msg(i,20+i));
 const all=readers.map((_,j)=>take(j+1));
 assert.deepEqual(await lead.post(msg(0,31,all)),[readers.map((_,j)=>[id(j+1),{n:21+j}])]);
 const limited=await open();
 for(let i=0;i<95;i++)await limited.post(msg(1,100+i));
 assert.equal(limited.closed,null);
 await limited.post(msg(1,195));assert.equal(limited.closed,1008);
 assert.deepEqual(await lead.post(msg(0,32,[take(1,194)])),[]);
 const reset=await open();
 for(let i=0;i<95;i++)await reset.post(msg(1,200+i));
 now+=1000;
 await reset.post(msg(1,295));assert.equal(reset.closed,null);
 assert.deepEqual(await lead.post(msg(0,33,[take(1,294)])),[[[id(1),{n:295}]]]);
 now+=1400;
 assert.deepEqual(await lead.post(msg(0,34,all)),[]);
 console.log('PASS 11-seat fanout, per-socket limit, one-second refill, stale mailbox expiry');
 // A hold must match this guest's cumulative cursor, not a different
 // guest's shot, stale host snapshot or unrelated skill.
 const unit=(seat,cid)=>[id(seat),...Array(22).fill(0),cid];
 const state=(n,cid,round=1)=>({n,round,a:[unit(2,99),unit(1,cid)]});
 const publish=async (n,cid,round=1)=>lead.post(msg(0,n,[],{packet:state(n,cid,round)}));
 const shot=(n,hold,after=0,cmd='f')=>msg(1,n,[take(0,after)],{packet:{n,r:1,c:[[hold,cmd]]},hold});
 await publish(40,2);
 const wait=await held(shot(300,4,39),async tick=>{
   if(tick===1){
     // The command must already be readable while its response is held.
     assert.deepEqual(await lead.post(msg(0,40,[take(1,299)])),[[[id(1),shot(300,4).packet]]]);
     await publish(41,3)
   }
   if(tick===2)await publish(40,4);
   if(tick===3)await publish(42,4);
 });
 assert.equal(wait.ticks,3);
 assert.deepEqual(wait.body,[['lead',state(42,4)]]);
 const cumulative=await held(shot(301,5,42),async tick=>{if(tick===1)await publish(43,7)});
 assert.equal(cumulative.ticks,1);
 assert.deepEqual(cumulative.body,[['lead',state(43,7)]]);
 assert.equal((await held(shot(302,6))).ticks,0);
 assert.equal((await held(shot(303,8,42,'q'))).ticks,0);
 assert.equal((await held({...shot(304,8),hold:9})).ticks,0);
 assert.equal((await held({...shot(305,8),take:[]})).ticks,0);
 assert.equal((await held({...shot(306,8),hold:-8})).ticks,0);
 const next=await held(shot(307,8),async tick=>{if(tick===1)await publish(44,0,2)});
 assert.deepEqual(next.body,[['lead',state(44,0,2)]]);
 assert.equal(next.ticks,1);
 console.log('PASS matching guest CID, cumulative cursor, non-fire bypass, immediate command visibility, round change');

 await publish(45,9);
 const timeout=await held(shot(308,10,45));
 assert.deepEqual(timeout.body,[]);
 assert(timeout.elapsed>=300&&timeout.elapsed<=350,'bounded timeout with no newer snapshot');
 const fallback=await held(shot(309,11,45),async tick=>{if(tick===2)await publish(46,10)});
 assert(fallback.elapsed>=300&&fallback.elapsed<=350);
 assert.deepEqual(fallback.body,[['lead',state(46,10)]]);
 console.log('PASS hold timeout returns latest state or empty without inventing ACK');

 // Cold worker instances share only the cache and the simulated D1.
 const shared=new Map();
 globalThis.caches={open:async()=>({
   async match(url){const item=shared.get(url);return item&&new realResponse(item)},
   async put(url,res){shared.set(url,await res.text())}
 })};
 const peer=(await import('../src/relay.js?edge15=cold')).default;
 const remote=await held(shot(310,12,46),async tick=>{
   if(tick===1)await fast(msg(0,47,[],{packet:state(47,11)}));
   if(tick===7)await fast(msg(0,48,[],{packet:state(48,12)}))
 },peer);
 assert(remote.ticks>=7&&remote.elapsed<300);
 assert.deepEqual(remote.body,[['lead',state(48,12)]]);
 assert.deepEqual(rows(),before);
 console.log('PASS cross-isolate cache polling, cursor check, no writes to D1 from fast transports');
}finally{
 Date.now=clock;
 for(const [name,desc] of saved)if(desc)Object.defineProperty(globalThis,name,desc);else delete globalThis[name];
 db.close()
}
