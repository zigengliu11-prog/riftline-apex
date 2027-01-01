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
 const guests=[guest,...await Promise.all(Array.from({length:10},()=>open()))];
 const hostTargets=guests.map((_,i)=>take(i+1));
 const sendV19=(s,i,n,sub,data)=>s.post(msg(i,n,sub,{push:2,packet:{n,...data}}));
 const unitRow=(i,cid)=>{const a=Array(26).fill(0);a[0]=id(i);a[24]=cid;return a};
 await sendV19(lead,0,11,hostTargets,{a:[]});
 for(let i=1;i<=11;i++)await sendV19(guests[i-1],i,12,[take(0,11)],{through:0});
 assert.equal(lead.messages.length,0);
 await sendV19(lead,0,13,hostTargets,{a:[]});
 assert.equal(lead.messages.flat().length,11);
 await sendV19(lead,0,14,hostTargets,{a:[]});
 assert.equal(lead.messages.flat().length,11,'old heartbeat must not echo a row twice');
 let resolve,started;const stalled=new Promise(r=>resolve=r),begun=new Promise(r=>started=r),writes=[];
 // Simulate an edge whose first mirror takes longer than many movement ticks.
 globalThis.caches={async open(){return {async match(){return null},async put(key,v){
   const item=await v.json();writes.push(item.packet.n);
   if(item.packet.n===15){started();await stalled}
 }}}};
 const slow=sendV19(guest,1,15,[take(0,14)],{through:0});
 await begun;
 for(let n=16;n<=25;n++)await sendV19(guest,1,n,[take(0,14)],{through:n<19?0:1,c:n<19?[]:[[1,'f']]});
 assert.equal(lead.messages.flat().length,12,'only the new trigger is pushed');
 assert.equal(lead.messages.at(-1)[0][1].n,19,'shot overtakes slow cache');
 assert.deepEqual(writes,[15]);
 resolve();await slow;
 assert.deepEqual(writes,[15,25],'one newest mirror only');
 await sendV19(lead,0,26,hostTargets,{a:[unitRow(1,1)]});
 assert.equal(lead.messages.at(-1)[0][1].n,25);
 assert.equal(guest.messages.at(-1)[0][1].n,26);
 for(const x of guests.slice(1))assert.equal(x.messages.length,0);
 await sendV19(guest,1,27,[take(0,14)],{through:1});
 assert.equal(guest.messages.length,1,'poll must not repeat the pushed confirmation');
 await sendV19(lead,0,28,[],{a:[unitRow(1,1)]});
 assert.equal(guest.messages.length,1);
 await sendV19(guest,1,29,[take(0,26)],{through:2});
 assert.equal(lead.messages.flat().length,13,'explicit unsubscribe honoured');
 assert.equal(guest.messages.length,2,'ordinary movement still updates');
 assert.deepEqual(rows(),before);
 console.log('PASS 12 sockets: slow cache, single latest write, targeted acknowledgments, no duplicate snapshots and cleanup');
}finally{
 Date.now=clock;
 for(const [name,desc] of saved)if(desc)Object.defineProperty(globalThis,name,desc);else delete globalThis[name];
 db.close()
}
