// node migration18-test.mjs — real room, network and Worker code with local
// SQLite transactions and an in-process HTTP adapter. No external clients.
import {readFileSync,existsSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import worker from '../src/relay.js';
import {roomSession} from '../src/room.js';
const sql=['squad/drizzle/0000_links.sql','../drizzle/0000_links.sql'].map(s=>new URL(s,new URL('../src/',import.meta.url))).find(existsSync);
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
const post=(body,path='/link')=>worker.fetch(new Request('https://local.invalid'+path,{method:'POST',body:JSON.stringify(body),headers:{'content-type':'application/json'}}),env);
const token=i=>i.toString(16).padStart(24,'0');
const room=token(500),host=token(100);
const req=(i,rank=100,n=1)=>({room,id:i?token(i):'lead',key:token(i+1000),version:12,packet:{host,n,rank,a:[[token(1)],[token(2)]]}});
const claim=(i,rank)=>({...req(i,rank,2),claim:token(2000+i)});
for(const r of [req(0),req(1,82),req(2,38)])assert.equal((await post(r)).status,200);
assert.equal((await (await post(claim(2,38))).json())[0][1].granted,undefined,'healthy host');
db.prepare("update links set tick=tick-5200 where uid='lead'").run();
assert.equal((await post({...claim(2,38),key:token(99)})).status,409,'forged guest');
assert.equal((await (await post(claim(3,1))).json())[0][1].granted,undefined,'unadmitted guest');
assert.equal((await (await post(claim(1,82))).json())[0][1].granted,undefined,'slower candidate');
assert.equal((await (await post(claim(2,38))).json())[0][1].granted,true,'best eligible candidate');
assert.equal((await (await post(claim(2,38))).json())[0][1].granted,true,'grant retry');
assert.equal((await post(req(0))).status,409,'retired secret');
assert.equal((await post({...req(0),key:token(2002)})).status,200);
db.exec('DELETE FROM links');
globalThis.window={};
const players=[],notices=[],events=[],ready=[];
let discarded=0,rejected=0,thrown=0,oldHost,crash=false;
const pendingHost=new Set();
let retirement,ignoredCancelled409=0;
globalThis.fetch=async(path,options)=>{
 const request=JSON.parse(options.body);
 if(crash&&request.id==='lead'&&request.leave)return Response.json({});
 if(path==='/link'&&request.id==='lead'&&!request.leave&&!oldHost)oldHost=request;
 if(request.packet?.c?.some(c=>c[1]==='f')&&!thrown){
    thrown++;throw Error('simulated lost outbound shot')
 }
 // This adapter completes the Worker transaction even when fetch is aborted.
 // Capture only the original owner's pending, already cancelled heartbeats at
 // its authenticated leave. A new request with retired credentials must fail.
 const original=path==='/link'&&request.id==='lead'&&oldHost&&
   request.room===oldHost.room&&request.key===oldHost.key;
 const signal=options.signal;
 const pulse=original&&!retirement&&!request.leave&&!request.claim&&
   request.packet?.host===oldHost.packet.host&&signal instanceof AbortSignal&&!signal.aborted;
 if(pulse)pendingHost.add(signal);
 const responsePromise=post(request,path);
 if(original&&request.leave===true&&!retirement){
   retirement={cancelled:new Set([...pendingHost].filter(s=>s.aborted)),responsePromise}
 }
 const response=await responsePromise;
 if(pulse)pendingHost.delete(signal);
 if(response.status>=400){
   if(response.status===409&&pulse&&signal.aborted&&retirement?.cancelled.has(signal)&&
      (await retirement.responsePromise).status===200)ignoredCancelled409++;
   else rejected++
 }
 if(request.claim&&!discarded&&(await response.clone().json())[0]?.[1]?.granted){
    discarded++;throw Error('simulated lost grant')
 }
 return response
};
const until=async(check,reason,timeout=5400)=>{
 const start=performance.now();
 while(!check()){
  if(performance.now()-start>timeout)throw Error(reason+' '+JSON.stringify(notices.slice(-5)));
  for(const p of players)p.step(.01);
  await wait(10)
 }
 return Math.round(performance.now()-start)
};
try{
 for(let i=0;i<12;i++){
  const p=roomSession({id:players[0]?.room,map:4,hero:i%5,name:'P'+i,remote:true,
   ready:()=>ready.push(i),status:s=>{if(s.promoted||s.migrated||s.replaced)notices.push({i,...s})},event:e=>events.push({i,...e})});
  players.push(p);p.start()
 }
 await until(()=>players.every(p=>p.match?.units.length===12&&p.match.units.every(u=>!u.bot)),'join');
 const owner=players[0];
 owner.match.scores=[27,36];owner.match.time=62;
 const engineer=players[1];
 const denied=engineer.command('e',3);
 await until(()=>engineer.me.closed>=denied,'distant interaction');
 assert.equal(owner.match.flags[3],false);
 for(const index of [4,5]){
   const [[x,z]]=owner.match.map.triggers[index];
   Object.assign(engineer.me,{x,z});
   engineer.command('e',index);
   await until(()=>players.every(p=>p.match.flags[index]),'train switch '+index)
 }
 await until(()=>players.slice(1).every(p=>p.match.time>62&&p.match.flags[4]&&p.network.rtt>0),'snapshot');
 await wait(600);
 players.shift().stop();
 const time=await until(()=>notices.length===11,'election');
 const winner=players.find(p=>p.lead);
 assert.equal(players.filter(p=>p.lead).length,1);
 assert.equal(discarded,1);
 assert.equal(ready.length,11,'no camera or ready reset');
 assert.equal(rejected,0);
 assert.equal((await post(oldHost)).status,409);
 for(const p of players){
   assert.equal(p.me.name,'P'+(players.indexOf(p)+1));
   assert.equal(p.match.units.filter(u=>!u.bot).length,11);
   assert.equal(p.match.flags[4],true);
   assert.ok(p.match.time>=62);
   assert.ok(p.match.scores[1]>=36)
 }
 const shooter=players.find(p=>!p.lead);
 const cid=shooter.command('f',true);
 await until(()=>shooter.me.closed>=cid,'shoot after transfer');
 assert.equal(shooter.me.fired&1,1);
 assert.equal(events.filter(e=>e.i===players.indexOf(winner)+1&&e.type==='ray'&&e.cid===cid&&e.from===shooter.me.id).length,1);
 await wait(620);
 notices.length=0;crash=true;
 players.splice(players.indexOf(winner),1);winner.stop();
 const failover=await until(()=>notices.length===10,'hard disconnect',8500);
 assert.equal(players.filter(p=>p.lead).length,1);
 assert.equal(ready.length,11);
 assert.equal(rejected,0);
 assert.ok(players.every(p=>p.match.units.filter(u=>!u.bot).length===10&&p.match.flags[4]&&p.match.time>62));
 assert.equal(thrown,1);
 console.log({players:12,host:winner.me.name,recoveredMs:time,hardDisconnectMs:failover,lostGrants:discarded,lostOutboundShots:thrown,committedShots:1,ignoredCancelled409});
}finally{
 for(const p of players)p.stop()
}
