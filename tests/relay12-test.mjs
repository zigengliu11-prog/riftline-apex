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
async function send(i,seq,more={},status=200){
 const req=new Request('http://localhost/link',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
   version:12,room:id(777),key:id(i+200),id:id(i),packet:{n:seq,x:seq},...more
 })});
 const res=await worker.fetch(req,env);
 assert.equal(res.status,status);
 assert.equal(res.headers.get('x-rift-relay'),'12');
 return res.json()
}
try{
 let wire={}; for(let i=1;i<=11;i++)wire[id(i)]={type:'answer',sdp:'answer'+i};
 await send(0,1,{wire});
 for(let i=1;i<=11;i++){
   const rows=await send(i,1,{wire:{lead:{type:'offer',sdp:'offer'+i}}});
   assert.equal(rows.length,1);
   assert.deepEqual(rows[0][2],{[id(i)]:wire[id(i)]})
 }
 await send(12,1,{},409);
 await send(1,9);await send(1,3);
 const state=await send(0,15);
 assert.equal(state.length,11);assert.equal(new Set(state.map(s=>s[0])).size,11);
 assert.equal(state.find(s=>s[0]===id(1))[1].n,9);
 await send(0,8);assert.equal((await send(11,2))[0][1].n,15);
 await send(2,10,{leave:true});
 await send(12,2);const next=await send(0,20);
 assert.equal(next.length,11);assert(next.some(r=>r[0]===id(12)));assert(!next.some(r=>r[0]===id(2)));
 console.log('PASS 12 distinct seats; extra join refused; seat replacement; bidirectional out-of-order updates; per-guest signalling');
} finally{db.close()}
const mod=readFileSync(new URL('./net.js',new URL('../src/',import.meta.url)),'utf8').replaceAll('export ','');
const {broadcast,unpack}=Function(mod+';return {broadcast,unpack}')();
const a=Array.from({length:12},(_,i)=>[id(i),i%2,'a',0]);
const e=Array.from({length:48},(_,i)=>({type:'ray',seq:i+1,from:id(i%12),life:1,cid:i,at:1-(47-i)*.007,x:88+i*.1373,y:1.132,z:91.33,burst:i===45,trace:i!==46}));
e.push({type:'open',n:1,seq:49});
const packet={proto:12,a,e,t:1};
const packed=broadcast(packet),q=unpack(JSON.parse(packed));
assert.equal(q.e.at(-1).type,'open');assert.equal(q.e.at(-3).trace,false);assert.equal(q.e.at(-4).burst,true);
for(const w of q.e.slice(0,-1)){
 let r=e[w.seq-1];assert.equal(w.cid,r.cid);assert.equal(w.from,r.from);assert(Math.abs(r.x-w.x)<=.00501)
}
assert.deepEqual(q.e.slice(-15).map(v=>v.seq),e.slice(-15).map(v=>v.seq));
assert(packed.length<JSON.stringify(packet).length*.55);
console.log('PASS direct replay window, owners, burst/trace, ordered events, endpoints within 5 mm. Fixture payload chars',JSON.stringify(packet).length,'->',packed.length);
