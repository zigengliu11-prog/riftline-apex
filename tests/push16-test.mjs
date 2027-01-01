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
 const sendPush=(s,i,n,sub,extra={})=>s.post(msg(i,n,sub,{push:1,...extra}));
 const all=guests.map((_,i)=>take(i+1));
 await sendPush(lead,0,5,all);
 for(let i=1;i<12;i++)await sendPush(guests[i-1],i,6,[take(0,5)]);
 assert.equal(lead.messages.length,11);
 assert.deepEqual(lead.messages.map(m=>m[0][0]),all.map(t=>t[0]));
 const other=await open();
 await sendPush(other,1,7,[take(0,5)],{room:id(999)});
 await sendPush(lead,0,8,all.map((a,i)=>take(i+1,6)));
 for(const c of guests)assert.deepEqual(c.messages,[[['lead',{n:8}]]]);
 assert.deepEqual(other.messages,[]);
 await sendPush(lead,0,7,[]);
 await sendPush(guests[0],1,9,[take(0,8)]);
 assert.equal(lead.messages.length,11);
 assert.equal(guests[0].messages.length,1);
 now+=3400;
 await sendPush(lead,0,10,all);
 for(const c of guests)assert.equal(c.messages.length,1);
 assert.deepEqual(rows(),before);
 console.log('PASS 12 sockets: push delivery, room isolation, stale frames, unsubscribe, expiry');
}finally{
 Date.now=clock;
 for(const [name,desc] of saved)if(desc)Object.defineProperty(globalThis,name,desc);else delete globalThis[name];
 db.close()
}
