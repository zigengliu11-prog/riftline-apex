// node weak20-test.mjs. Run the real Match and roomSession with controlled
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
{
 const r=fixture(12),old=[],tail=[],stale=[];
 for(let i=1;i<12;i++){r.fire(i);old[i]=r.sample(i)}
 r.advance(900);
 for(let i=1;i<12;i++){r.fire(i);tail[i]=r.sample(i)}
 const delayed=r.sample(0);
 r.advance(40);for(let i=1;i<12;i++)stale[i]=r.sample(i);
 r.advance(980);
 for(let i=1;i<12;i++){
  assert(r.players[i].interrupted);
  r.up(i,old[i]);r.up(i,tail[i]);r.up(i,stale[i]);
  assert.deepEqual(r.rays(i),[])
 }
 r.down(delayed);
 for(let i=1;i<12;i++)assert(r.players[i].interrupted,'queued state cannot unlock fire');
 const before=r.rush.slice();r.down();
 for(let i=1;i<12;i++){
  assert.equal(r.rush[i],before[i]+1,'flush expiry cursor on first live state');
  assert(!r.players[i].interrupted);
  // Fire immediately, even before the expiry cursor has been returned.
  r.fire(i);const fresh=r.sample(i);
  r.up(i,fresh);r.up(i,tail[i]);r.up(i,fresh);r.up(i);
  assert.deepEqual(r.rays(i),[3])
 }
 r.down();r.down();
 for(let i=1;i<12;i++){
  assert.deepEqual(r.status[i],[{shotRejected:2,shotUnconfirmed:0,rejectedIds:[1,2]}]);
  assert.deepEqual(r.hits(i),[3])
 }
 console.log('PASS 12 seats / 1920ms two-way blackout: 22 explicit rejects, 11/11 first shots confirmed, no stale burst')
}
{
 const r=fixture(12),queue=[];
 r.advance(170);
 for(let i=1;i<12;i++){r.fire(i);queue[i]=r.sample(i)}
 r.advance(440);r.down();r.advance(520);r.down();r.advance(40);
 for(let i=1;i<12;i++){
  r.up(i,queue[i]);assert.deepEqual(r.rays(i),[]);
  const p=r.sample(i);assert.equal(p.solo,1);
  r.up(i,p);r.up(i,p);r.up(i,queue[i]);r.up(i);
  assert.deepEqual(r.rays(i),[1])
 }
 r.down();r.down();
 for(let i=1;i<12;i++){
  assert.deepEqual(r.hits(i),[1]);assert.deepEqual(r.status[i],[])
 }
 console.log('PASS 12 seats / 1170ms uplink-only outage: 11/11 stationary single shots recovered once, including stale packets arriving first')
}
for(const why of ['motion','aim','transit','burst','old client','expired','restart','life']){
 const r=fixture();
 r.advance(170);r.fire();r.advance(440);r.down();
 if(why==='burst')r.fire();
 r.advance(560);if(why==='expired')r.advance(460);r.down();
 if(why==='motion')r.guest.me.x+=1;
 if(why==='aim')r.guest.me.yaw+=.19;
 if(why==='restart')r.host.restart();
 if(why==='life')r.unit(1).life++;
 const p=r.sample(1);
 if(why==='old client')delete p.solo;
 if(why==='transit')r.advance(180);
 r.up(1,p);r.down();r.up();r.down();
 assert.deepEqual(r.rays(),[],why);assert.deepEqual(r.hits(),[],why);assert.equal(r.host.me.hp,100);
 if(!['life','restart'].includes(why)){
  const ids=why==='burst'?[1,2]:[1];
  assert.deepEqual(r.status[1],[{shotRejected:ids.length,shotUnconfirmed:0,rejectedIds:ids}],why)
 }
}
console.log('PASS no damage on failed pose, transit, burst, legacy client, expiry, round or life validation')
{
 // A recent in-flight frame opens the path, followed by an older command
 // in a newer bundle. Wall time since the previous packet is now tiny.
 const r=fixture();
 r.advance(380);r.fire();r.advance(550);r.down();r.advance(250);
 const probe=r.sample(1);probe.c=[];probe.through=0;delete probe.solo;r.up(1,probe);
 const old=r.sample(1);assert.equal(old.solo,1);r.up(1,old);r.down();
 assert.deepEqual(r.rays(),[]);assert.deepEqual(r.status[1][0].rejectedIds,[1]);
 r.fire();r.up();r.down();assert.deepEqual(r.hits(),[2]);
 console.log('PASS gap cutoff survives subsequent bundles and leaves fresh commands untouched')
}
