// node weak21-test.mjs. Run the real Match and roomSession with controlled
// clocks, packet delivery and loss. No browser or external relay is used.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {world,Match,profiles} from '../src/match.js';
const src=readFileSync(new URL('./room.js',new URL('../src/',import.meta.url)),'utf8')
 .replace(/^import.*$/gm,'').replaceAll('export ','');
const factory=Function('connect','token','world','Match','profiles','performance',src+';return roomSession');
const copy=v=>JSON.parse(JSON.stringify(v));
function fixture(seats=2){
 let time=0;
 const wire=[],players=[],events=[],status=[],rush=[];
 const id=i=>i?String(i).padStart(24,'0'):'lead';
 const sample=i=>copy(wire[i].get());
 const up=(i=1,p=sample(i))=>wire[0].accept(id(i),copy(p));
 const down=(p=sample(0))=>wire.slice(1).forEach(w=>w.accept('lead',copy(p)));
 for(let i=0;i<seats;i++){
  events[i]=[];status[i]=[];rush[i]=0;
  const connect=(_room,_lead,get,accept)=>wire[i]={id:id(i),get,accept,prioritize(){rush[i]++},pump(){},stop(){}};
  const create=factory(connect,()=>123,world,Match,profiles,{now:()=>time+606+i*130041});
  players[i]=create({id:i?'session':null,map:4,hero:0,name:'P'+i,remote:true,
   ready(){},event:e=>events[i].push(e),status:s=>status[i].push(s)});
  players[i].start();if(i)up(i)
 }
 const [host,guest]=players;
 host.match.units=host.match.units.filter(u=>!u.bot);
 const unit=i=>host.match.units.find(u=>u.id===id(i));
 for(let i=0;i<seats;i++)Object.assign(unit(i),{
  x:i%2?63:78,y:3.88,z:43+Math.floor(i/2)*.9,inv:0,
  yaw:(i%2?1:-1)*Math.PI/2,pitch:-.034
 });
 down();
 const advance=ms=>{time+=ms;host.match.time+=ms/1000};
 const fire=(i=1)=>players[i].command('f',true,undefined,players[i].match.time,players[i].match.time);
 const rays=(i=1)=>events[0].filter(e=>e.type==='ray'&&e.from===id(i)).map(e=>e.cid);
 const hits=(i=1)=>events[i].filter(e=>e.type==='hit'&&e.from===id(i)).map(e=>e.cid);
 return {players,host,guest,sample,up,down,advance,fire,unit,rays,hits,status,rush}
}
let failed=0;
function test(name,fn){
 try{fn();console.log('PASS',name)}catch(err){failed++;console.error('FAIL',name,err.message.slice(0,140))}
}
test('12 seats / 1920 ms blackout: E and Q do not swallow the first fresh shot',()=>{
 const r=fixture(12),old=[];
 for(let i=1;i<12;i++){r.fire(i);old[i]=r.sample(i)}
 r.advance(1920);r.down();
 for(let i=1;i<12;i++){
  r.fire(i);r.players[i].command(i%2?'e':'q',0);
  const fresh=r.sample(i);
  r.up(i,fresh);r.up(i,old[i]);r.up(i,fresh);r.up(i);
  assert.deepEqual(r.rays(i),[2]);
 }
 r.down();r.down();
 for(let i=1;i<12;i++){
  assert.deepEqual(r.hits(i),[2]);
  assert.deepEqual(r.status[i],[{shotRejected:1,shotUnconfirmed:0,rejectedIds:[1]}])
 }
});
test('only latest valid shot survives a gap even when followed by an action',()=>{
 const r=fixture();
 r.advance(1920);r.down();r.fire();r.advance(140);r.fire();r.guest.command('e',0);
 r.up();r.down();r.up();r.down();
 assert.deepEqual(r.rays(),[2]);assert.deepEqual(r.hits(),[2]);
 assert.deepEqual(r.status[1][0].rejectedIds,[1]);assert.equal(r.host.me.hp,75)
});
test('an old downlink cannot unlock a stalled trigger',()=>{
 const r=fixture();
 r.advance(940);const delayed=r.sample(0);
 r.advance(980);assert(r.guest.interrupted);
 r.down(delayed);assert(r.guest.interrupted);
 r.down();assert(!r.guest.interrupted);
 r.fire();r.up();r.down();assert.deepEqual(r.hits(),[1])
});
test('a new path with 600 ms of stable extra downlink latency can recover',()=>{
 const r=fixture();r.fire();r.advance(1320);const a=r.sample(0);
 r.advance(260);const b=r.sample(0);r.advance(340);r.down(a);
 assert(r.guest.interrupted);r.advance(260);r.down(b);
 assert(!r.guest.interrupted);r.fire();r.up();r.down();assert.deepEqual(r.hits(),[2]);
 assert.deepEqual(r.status[1][0].rejectedIds,[1])
});
test('short uplink loss: resend immediately once feedback is overdue, with no extra normal traffic',()=>{
 const r=fixture();r.fire();const initial=r.sample(1);assert(!initial.ask);
 r.advance(35);r.down();r.advance(90);r.down();
 assert.equal(r.rush[1],1);
 r.advance(116);r.down();assert.equal(r.rush[1],2);
 const second=r.sample(1);assert.equal(second.ask,1);
 r.advance(15);r.down();assert.equal(r.rush[1],2);
 r.up(1,second);r.up(1,initial);r.up();r.down();r.down();
 assert.equal(r.rush[0],1);
 assert.deepEqual(r.rays(),[1]);assert.deepEqual(r.hits(),[1]);
 assert(!r.sample(1).ask);assert.equal(r.rush[1],2)
});
test('a lost damage receipt gets priority exactly once, without firing again',()=>{
 const r=fixture();
 const before=r.sample(0);r.fire();r.up();assert.equal(r.host.me.hp,75);
 r.advance(250);r.down(before);assert.equal(r.rush[1],2);
 const p=r.sample(1);assert.equal(p.ask,1);
 r.up(1,p);r.up();assert.equal(r.rush[0],2);
 r.advance(320);r.up(1,{...r.sample(1),ask:1});assert.equal(r.rush[0],2);
 r.down();r.down();assert.deepEqual(r.hits(),[1]);assert.deepEqual(r.rays(),[1])
});
test('slow healthy link does not trigger early retries',()=>{
 const r=fixture();r.guest.network.rtt=340;
 r.fire();r.advance(220);r.down();r.advance(120);r.down();
 assert.equal(r.rush[1],1);assert(!r.sample(1).ask);
 r.up();r.down();assert.deepEqual(r.hits(),[1])
});
test('fresh action following a shot cannot grant stale, shifted, or blocked damage',()=>{
 for(const failure of ['expired','life','round','wall','motion','aim','transit']){
  const r=fixture();
  r.advance(1920);r.down();r.fire();r.guest.command('e',0);
  if(failure==='life')r.unit(1).life++;
  if(failure==='round')r.host.restart();
  if(failure==='expired')r.advance(1600);
  if(failure==='motion')r.guest.me.x+=1;
  if(failure==='aim')r.guest.me.pitch+=.5;
  if(failure==='wall')r.host.match.map={...r.host.match.map,boxes:[...r.host.match.map.boxes,{l:71,r:72,f:42,b:44,y:3.9,t:7,kind:'wall'}]};
  const shot=r.sample(1);
  if(failure==='transit')r.advance(500);
  r.up(1,shot);r.down();assert.deepEqual(r.hits(),[],failure);
  assert.equal(r.host.me.hp,100,failure)
 }
});
if(failed)process.exitCode=1;
