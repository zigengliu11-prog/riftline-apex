// node command17-test.mjs  —  actual Match and room transport payloads.
// Only the clocks and delivery schedule are synthetic. Reproduce the
// 4.2 s ACK lag observed in hit16long without replaying any damage.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {world,Match,profiles} from '../src/match.js';
const src=readFileSync(new URL('room.js',new URL('../src/',import.meta.url)),'utf8')
 .replace(/^import.*$/gm,'').replaceAll('export ','');
const make=Function('connect','token','world','Match','profiles','performance',src+';return roomSession');
const copy=v=>JSON.parse(JSON.stringify(v));
function fixture(size=2){
 const links=[],players=[],events=[],notices=[];
 let t=0;
 const id=i=>i?String(i).padStart(24,'0'):'lead';
 const snap=i=>copy(links[i].get());
 const up=(i=1,packet=snap(i))=>links[0].accept(id(i),copy(packet));
 const down=(packet=snap(0))=>links.slice(1).forEach(l=>l.accept('lead',copy(packet)));
 const advance=ms=>{t+=ms;host.match.time+=ms/1000};
 for(let i=0;i<size;i++){
  events[i]=[];notices[i]=[];
  const connect=(_room,_lead,get,accept,status,roster,origin)=>links[i]={id:id(i),get,accept,origin,prioritize(){},pump(){},stop(){}};
  const session=make(connect,()=>123,world,Match,profiles,{now:()=>t+403+i*114007});
  const p=session({id:i?'room':null,map:4,hero:0,name:'P'+i,remote:true,origin:'https://relay.example',ready(){},
   event:e=>events[i].push(e),status:s=>notices[i].push(s)});
  players.push(p);p.start();if(i)up(i)
 }
 const [host,guest]=players;
 host.match.units=host.match.units.filter(u=>!u.bot);
 const unit=i=>host.match.units.find(u=>u.id===id(i));
 for(let i=0;i<size;i++)Object.assign(unit(i),{
  x:i%2?63:78,y:3.88,z:43+Math.floor(i/2)*.9,inv:0,
  yaw:(i%2?1:-1)*Math.PI/2,pitch:-.034
 });
 down();
 const fire=(i=1)=>players[i].command('f',true,undefined,players[i].match.time,players[i].match.time);
 const hits=(i=1)=>events[i].filter(e=>e.type==='hit'&&e.from===id(i));
 const rays=(i=1)=>events[0].filter(e=>e.type==='ray'&&e.from===id(i)).map(e=>e.cid);
 const evict=()=>{host.me.pitch=1.4;for(let j=0;j<60;j++)host.command('f',false)};
 return {up,down,snap,host,guest,advance,events,notices,unit,fire,hits,rays,evict,links,players}
}
let failed=0;
const test=(name,fn)=>{
 try{fn(fixture());console.log('PASS',name)}
 catch(e){failed++;console.error('FAIL',name,e.message)}
};
test('late authoritative receipt at 4200ms, no additional damage',r=>{
 r.fire();r.advance(30);r.up();assert.equal(r.host.me.hp,75);
 const lost=r.snap(0);r.evict();r.advance(4170);r.guest.step(.01);
 r.down();r.down();r.down(lost);r.up();r.down();
 assert.deepEqual(r.hits().map(e=>[e.cid,e.damage,e.delayed]),[[1,25,true]]);
 assert.deepEqual(r.rays(),[1]);assert.equal(r.host.me.hp,75);
 assert.equal(r.notices[1].length,1);assert.equal(r.notices[1][0].shotUnconfirmed,1)
});
test('a later unrelated event does not acknowledge a missing hit',r=>{
 r.fire();r.up();r.evict();
 const cut=r.snap(0);delete cut.more;
 r.down(cut);r.up();r.down();r.down();r.up();r.down();
 assert.deepEqual(r.hits().map(e=>e.cid),[1]);assert.equal(r.host.me.hp,75)
});
test('selective ACK repairs a missing middle hit after newer hits',r=>{
 for(let j=0;j<3;j++){r.fire();r.up()}
 r.evict();const cut=r.snap(0);cut.more=cut.more.filter(e=>e.cid!==2);
 r.down(cut);r.up();r.down();r.down();r.up();r.down();
 assert.deepEqual(r.hits().map(e=>e.cid),[1,3,2]);assert.equal(r.host.me.hp,25)
});
test('12 shots during a short downlink interruption survive ring eviction',r=>{
 for(let j=0;j<12;j++){r.fire();r.up();assert.equal(r.host.me.hp,75);r.host.me.hp=100;r.advance(80)}
 r.evict();r.down();r.up();r.down();
 assert.equal(r.hits().length,12);assert.equal(new Set(r.hits().map(e=>e.seq)).size,12)
});
test('950ms boundary preserves only the very recent valid input',r=>{
 r.fire();r.advance(930);r.fire();r.advance(31);
 assert(r.guest.interrupted);r.down();r.up();r.down();r.up();
 assert.deepEqual(r.rays(),[2]);assert.equal(r.host.me.hp,75);
 assert.deepEqual(r.notices[1][0].rejectedIds,[1])
});
test('late rejection distinguishes an expired input from an unknown reply',r=>{
 r.fire();r.advance(4200);r.guest.step(.01);r.guest.step(.01);
 r.down();r.up();r.down();r.up();r.down();
 assert.deepEqual(r.rays(),[]);assert.equal(r.host.me.hp,100);
 assert.deepEqual(r.notices[1].map(s=>s.rejectedIds||'unknown'),['unknown',[1]])
});
test('no stale shots after a 2940ms blackout',r=>{
 r.fire();r.advance(900);r.fire();r.advance(2040);r.down();r.up();r.down();
 assert.deepEqual(r.rays(),[]);assert.deepEqual(r.notices[1][0].rejectedIds,[1,2]);
 r.fire();r.up();r.down();assert.deepEqual(r.rays(),[3])
});
test('2940ms full blackout: 44 locked, 22 explicitly rejected, 11 immediate fresh shots',()=>{
 const r=fixture(12);
 let locked=0;
 // 11 firing seats try six inputs per seat while both directions are down.
 for(let j=0;j<6;j++){
  if(j)r.advance(500);
  for(let i=1;i<12;i++){
   if(r.players[i].interrupted)locked++;
   else r.fire(i)
  }
 }
 assert.equal(locked,44);r.advance(440);r.down();
 for(let i=1;i<12;i++)r.up(i);
 r.down();r.down();
 for(let i=1;i<12;i++){
  assert.deepEqual(r.notices[i],[{shotRejected:2,shotUnconfirmed:0,rejectedIds:[1,2]}]);
  assert.deepEqual(r.rays(i),[]);assert(!r.players[i].interrupted);
  r.fire(i);r.up(i)
 }
 r.down();
 for(let i=1;i<12;i++){
  assert.deepEqual(r.rays(i),[3]);assert.deepEqual(r.hits(i).map(e=>e.cid),[3])
 }
});
test('genuine hit outranks an ambiguous 32-bit execution window',r=>{
 r.fire();r.up();r.guest.me.pitch=1.4;
 for(let i=0;i<32;i++){r.fire();r.up()}
 r.evict();r.down();
 assert.deepEqual(r.hits().map(e=>e.cid),[1]);
 assert.deepEqual(r.notices[1],[])
});
test('no newly appearing hit outside its feedback lifetime',r=>{
 r.fire();r.up();r.advance(5001);r.down();r.up();r.down();
 assert.deepEqual(r.hits(),[]);assert.equal(r.host.me.hp,75)
});
test('V16 client retains the 2800ms limit, no delayed protocol',r=>{
 const v16=r.snap(0);delete v16.hr;r.down(v16);
 r.fire();const old=r.snap(1);assert(!('hr' in old));r.up(1,old);
 r.evict();r.advance(2800);const s=r.snap(0);
 assert.equal(s.more.length,1);assert(!('hs' in s.more[0]));
 r.advance(1);const expired=r.snap(0);assert(!expired.more&&!expired.receipts);
 r.down(expired);assert.deepEqual(r.hits(),[])
});
for(const failure of ['turn','move','transit','respawn','round']){
 test('pending shot after boundary cannot survive '+failure,r=>{
  r.advance(930);r.fire();r.advance(31);r.down();
  if(failure==='turn')r.guest.me.yaw+=.5;
  if(failure==='move')r.guest.me.z+=1;
  if(failure==='respawn')r.unit(1).life++;
  if(failure==='round')r.host.restart();
  const p=r.snap(1);
  if(failure==='transit')r.advance(300);
  r.up(1,p);r.down();r.up();r.down();
  assert.deepEqual(r.rays(),[])
 })
}
test('configured origin reaches both host and guest links',r=>{
 assert(r.links.every(l=>l.origin==='https://relay.example'))
});
test('12 seats drain oversized hit history without dropping real hits',()=>{
 const r=fixture(12);
 for(let j=0;j<12;j++){
  for(let i=1;i<12;i++){r.fire(i);r.up(i);for(const u of r.host.match.units)u.hp=100}
  r.advance(80)
 }
 r.evict();
 for(let n=0;n<4;n++){
  const s=r.snap(0);assert(JSON.stringify(s).length+100<=24000);
  r.down(s);for(let i=1;i<12;i++)r.up(i)
 }
 let received=0;
 for(let i=1;i<12;i++){
  const hits=r.hits(i);
  assert.equal(new Set(hits.map(e=>e.seq)).size,hits.length);
  received+=hits.length
 }
 assert.equal(received,132)
});
if(failed)process.exitCode=1;
