// Run with node command16-test.mjs. Use the actual authoritative simulation.
// Substitute only clocks and transport, JSON encoding both network directions.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Match,world,profiles} from '../src/match.js';
const src=readFileSync(new URL('room.js',new URL('../src/',import.meta.url)),'utf8')
 .replace(/^import.*$/gm,'').replaceAll('export ','');
const make=Function('connect','token','world','Match','profiles','performance',src+';return roomSession');
const copy=o=>JSON.parse(JSON.stringify(o));
function room(size=2){
 const sockets=[],events=[],players=[],notices=[];
 const id=i=>i?String(i).padStart(24,'0'):'lead';
 let t=0;
 const up=(i=1,p=snap(i))=>sockets[0].accept(id(i),copy(p));
 const down=(p=snap(0))=>sockets.slice(1).forEach(l=>l.accept('lead',copy(p)));
 const snap=i=>copy(sockets[i].get());
 const advance=ms=>{t+=ms;players[0].match.time+=ms/1000};
 for(let i=0;i<size;i++){
  events[i]=[];notices[i]=[];
  const transport=(_room,_lead,get,accept,status)=>sockets[i]={
   id:id(i),get,accept,status,prioritize(){},pump(){},stop(){}
  };
  const create=make(transport,()=>123,world,Match,profiles,{now:()=>t+153+43210*i});
  const p=create({id:i?'room':null,map:4,hero:0,name:'P'+i,remote:true,
    event:e=>events[i].push(e),ready(){},status:s=>notices[i].push(s)});
  players.push(p);p.start();if(i)up(i)
 }
 const [host,guest]=players;
 host.match.units=host.match.units.filter(u=>!u.bot);
 const unit=i=>host.match.units.find(u=>u.id===id(i));
 for(let i=0;i<size;i++)Object.assign(unit(i),{
  x:i%2?63:78,y:3.88,z:43+Math.floor(i/2)*.9,
  yaw:(i%2?1:-1)*Math.PI/2,pitch:-.034,inv:0
 });
 down();
 const rays=(i=1)=>events[0].filter(e=>e.type==='ray'&&e.from===id(i)).map(e=>e.cid);
 const hits=(i=1)=>events[i].filter(e=>e.type==='hit'&&e.from===id(i));
 const fire=(i=1)=>players[i].command('f',true,undefined,players[i].match.time,players[i].match.time);
 return {players,host,guest,snap,up,down,advance,events,notices,sockets,unit,rays,hits,fire}
}
{
 const r=room();
 r.fire();const lost=r.snap(1);
 r.advance(650);r.down();r.advance(280);r.down();
 r.advance(300);const rescue=r.snap(1);
 assert.equal(rescue.c.length,0);assert.equal(rescue.retry[0],1);
 r.up(1,rescue);r.up(1,rescue);r.up(1,lost);r.up();
 assert.deepEqual(r.rays(),[1]);assert.equal(r.host.me.hp,75);
 assert.equal(r.hits().length,0);
 r.down();r.down();assert.equal(r.hits().length,1);
 assert.equal(r.guest.me.fired,1);assert.deepEqual(r.notices[1],[]);
 assert(!r.snap(1).retry);
 console.log('PASS 1230 ms uplink loss, single stationary retry, authoritative damage once')
}
for(const failure of ['move','aim','life','round','gameover','transit','expiry']){
 const r=room();
 r.fire();
 r.advance(650);r.down();r.advance(550);r.down();
 if(failure==='move')r.guest.me.x+=1;
 if(failure==='aim')r.guest.me.yaw+=.3;
 if(failure==='life')r.unit(1).life++;
 if(failure==='round')r.host.restart();
 if(failure==='gameover')r.host.match.win=1;
 if(failure==='expiry')r.advance(251);
 const p=r.snap(1);
 if(failure==='transit')r.advance(260);
 r.up(1,p);r.down();r.up();r.down();
 assert.deepEqual(r.rays(),[],failure);
 assert.equal(r.notices[1].length,1,failure);
 const note=r.notices[1][0];
 if(failure==='life'||failure==='round')assert.equal(note.shotUnconfirmed,1);
 else assert.equal(note.shotRejected,1);
}
console.log('PASS movement, aim, respawn, restart, game end, stale transit and expiry deny late damage');
{
 const r=room();
 r.fire();r.up(); // CID 1 executed, but its first reply is lost
 r.advance(90);r.fire();const previous=r.snap(1);
 r.advance(600);r.down();r.advance(650);r.fire();
 const p=r.snap(1);assert.deepEqual(p.c.map(c=>c[0]),[3]);
 r.up(1,p);r.up(1,previous);r.down();r.down();
 assert.equal(r.guest.me.ack,3);assert.equal(r.guest.me.closed,3);
 assert.equal(r.guest.me.fired,5);
 assert.deepEqual(r.rays(),[1,3]);assert.deepEqual(r.hits().map(e=>e.cid),[1,3]);
 assert.deepEqual(r.notices[1],[{shotRejected:1,shotUnconfirmed:0,rejectedIds:[2]}]);
 assert.equal(r.host.me.hp,50);
 console.log('PASS cumulative ACK cannot conceal an unexecuted middle CID, duplicate and reorder suppression')
}
{
 const r=room();
 r.fire();r.up();r.unit(1).life++;r.down();
 assert.equal(r.hits().length,0);assert.equal(r.host.me.hp,75);
 r.fire();r.up();r.down();
 assert.deepEqual(r.hits().map(e=>e.cid),[2]);assert.equal(r.host.me.hp,50);
 console.log('PASS a delayed normal hit notification cannot appear after the shooter respawns')
}
{
 const r=room();
 // Exercise the high bit and its expiry. The first result is outside
 // the 32-command receipt window and must never be counted as a rejection.
 r.guest.me.pitch=1.42;
 for(let i=0;i<33;i++){r.fire();r.up()}
 r.down();
 assert.equal(r.guest.me.fired,0xffffffff);
 assert.equal(r.rays().length,33);
 assert.deepEqual(r.notices[1],[{shotRejected:0,shotUnconfirmed:1}]);
 console.log('PASS all 32 receipt bits and out-of-window result reported as unknown')
}
{
 const r=room();
 r.fire();const stalled=r.snap(1);
 for(let i=0;i<8;i++){r.advance(110);r.fire()}
 r.advance(70);assert.equal(r.guest.interrupted,false);
 r.advance(1);assert.equal(r.guest.interrupted,true);
 r.advance(969);r.up(1,stalled);r.down();r.up();r.down();
 assert.deepEqual(r.rays(),[]);
 assert.deepEqual(r.notices[1],[{shotRejected:9,shotUnconfirmed:0,rejectedIds:[1,2,3,4,5,6,7,8,9]}]);
 assert.equal(r.guest.interrupted,false);assert.equal(r.guest.me.closed,9);
 assert(!r.guest.me.ack);
 r.fire();r.up();r.down();
 assert.deepEqual(r.rays(),[10]);assert.equal(r.host.me.hp,75);
 console.log('PASS 1920 ms blackout, 950 ms pause, no burst on return, immediate fresh shot')
}
{
 // Exercise the real game's receipt and current-magazine tracking. Omit the
 // rendered player list so no WebGL tracer is requested by this Node test.
 const app=readFileSync(new URL('app.js',new URL('../src/',import.meta.url)),'utf8').replace(/\r\n/g,'\n');
 const extract=name=>{
  const begin=app.indexOf('function '+name+'('),end=app.indexOf('\n}',begin);
  assert(begin>=0&&end>begin);return app.slice(begin,end+2)
 };
 const r=room(),ui={ammo:30},magazine=new Set(),session=r.guest;
 const args={session,ui,magazine,playerLife:session.me.life,hero:0,profiles,tell(){}};
 const client=Function(...Object.keys(args),extract('localTrace')+'\n'+extract('status')+
   '\nreturn {localTrace,status}')(...Object.values(args));
 const tap=()=>{client.localTrace(session.me,r.fire());ui.ammo--};
 tap();r.up();r.down();
 tap();r.advance(1920);r.down();r.up();r.down();
 const rejection=r.notices[1].at(-1);
 assert.deepEqual(rejection.rejectedIds,[2]);assert.equal(ui.ammo,28);
 client.status(rejection);client.status(rejection);assert.equal(ui.ammo,29);
 tap();r.advance(3510);session.step(.01);
 client.status(r.notices[1].at(-1));assert.equal(ui.ammo,28);
 r.down();r.up();r.down();
 tap();magazine.clear();ui.ammo=27;r.advance(1920);r.down();r.up();r.down();
 const stale=r.notices[1].at(-1);assert.deepEqual(stale.rejectedIds,[4]);
 client.status(stale);assert.equal(ui.ammo,27);
 console.log('PASS same-magazine refunds once, no refund on missing reply or after reload')
}
{
 const r=room();
 r.fire();r.up();
 r.advance(3501);r.guest.step(.01);r.guest.step(.01);
 assert.deepEqual(r.notices[1],[{shotRejected:0,shotUnconfirmed:1}]);
 r.down();r.up();r.down();assert.deepEqual(r.rays(),[1]);assert.equal(r.notices[1].length,1);
 r.sockets[1].status({bridge:true});
 assert.deepEqual(r.notices[1].at(-1),{bridge:true});
 console.log('PASS missing reply reports unknown once, never credits or refunds blindly. Transport status preserved')
}
{
 const r=room();
 r.fire();r.up();
 const hit=r.events[0].find(e=>e.type==='hit');
 assert(hit);assert.equal(r.host.me.hp,75);
 const lost=r.snap(0);
 // Actual tracer events displace the real hit. Neither saw another damage tick.
 r.host.me.pitch=1.4;
 for(let i=0;i<60;i++)r.host.command('f',false);
 const repeat=r.snap(0);
 assert(!repeat.e.some(e=>e.type==='hit'));assert.deepEqual(repeat.more,[hit]);
 r.down(repeat);r.down();r.down(lost);r.up();r.down();
 assert(!r.snap(0).more);assert.deepEqual(r.hits(),[hit]);assert.equal(r.host.me.hp,75);
 console.log('PASS evicted real hit recovered and acknowledged once without repeating damage')
}
{
 const r=room();
 r.fire();r.up();r.host.me.pitch=1.4;
 for(let i=0;i<60;i++)r.host.command('f',false);
 assert(r.snap(0).more);
 r.unit(1).life++;r.down();assert(!r.snap(0).more);assert.equal(r.hits().length,0);
 r.fire();r.up();
 for(let i=0;i<60;i++)r.host.command('f',false);
 assert(r.snap(0).more);r.advance(2801);
 assert(!r.snap(0).more);
 console.log('PASS no evicted hit from an old life, stale notification history expires')
}
{
 const r=room();
 const oldHost=r.snap(0);oldHost.a.forEach(row=>row.length=24);
 r.down(oldHost);r.fire();const old=r.snap(1);
 assert(!('through' in old)&&!('retry' in old)&&!('seen' in old));
 old.c[0].length=6;r.up(1,old);
 const reply=r.snap(0);reply.a.forEach(row=>row.length=24);r.down(reply);
 assert.equal(r.guest.me.ack,1);assert.equal(r.snap(1).c.length,0);
 assert.deepEqual(r.rays(),[1]);assert.deepEqual(r.notices[1],[]);
 console.log('PASS legacy 24-field rows, six-field commands, unchanged ACK slot and proto')
}
{
 const r=room(12);
 for(let i=1;i<12;i++){
  for(let j=0;j<8;j++){
   r.fire(i);r.up(i);
   for(const u of r.host.match.units)u.hp=100
  }
  assert.equal(r.rays(i).length,8)
 }
 r.host.me.pitch=1.45;
 for(let j=0;j<60;j++)r.host.command('f',false);
 const packet=r.snap(0);assert(packet.more.length>0);assert(JSON.stringify(packet).length<=24000);
 r.down(packet);r.down();
 for(let i=1;i<12;i++){
  assert.equal(r.hits(i).length,8);r.up(i);assert.deepEqual(r.notices[i],[])
 }
 assert(!r.snap(0).more);
 const p=r.guest.me;
 Object.assign(p,{x:145.3872651675123,y:3.881723535518786,z:56.718261837256271,
  yaw:-3.1745897831582285,pitch:-.00000012518687285712457});
 for(let j=0;j<20;j++)r.guest.command('f',false,undefined,.0000001278556587421232,97.35617856123649);
 const max=r.snap(1);assert.equal(max.c.length,20);
 assert(JSON.stringify(max).length+100<4500);
 console.log('PASS 12 serialized seats, 88 evicted hits, host and guest payload sizes',JSON.stringify(packet).length,JSON.stringify(max).length)
}
{
 // Twenty simulated seconds of fire across six lanes, followed by a drain.
 // Apply the same independent loss/jitter model to all 22 one-way links.
 const r=room(12),packets=[],triggers=Array(12).fill(0);
 let seed=67893,total=0,lost=0;
 function rand(){seed=Math.imul(seed,1664525)+1013904223>>>0;return seed/4294967296}
 function push(t,from,to,p){
  total++;
  if(rand()<.22){lost++;return}
  const at=t+5+Math.floor(rand()*125)+(rand()<.05?250:0);
  packets.push({from,to,p,at});
  if(rand()<.02)packets.push({from,to,p:copy(p),at:at+20})
 }
 for(let t=0;t<23000;t+=10){
  r.advance(10);
  for(let i=1;i<12;i++){
   if(t<20000&&(t/10)%18===i){
    assert(!r.players[i].interrupted);
    r.fire(i);triggers[i]++
   }
   if(t%40===0)push(t,i,0,r.snap(i));
   r.players[i].step(.01)
  }
  if(t%40===0){const s=r.snap(0);for(let i=1;i<12;i++)push(t,0,i,s)}
  for(let k=packets.length-1;k>=0;k--){
   const {from,to,p,at}=packets[k];if(at>t)continue;packets.splice(k,1);
   if(from){
    r.up(from,p);
    // Reset test targets only after the authoritative simulation applied damage.
    for(const u of r.host.match.units)u.hp=100
   }else r.sockets[to].accept('lead',copy(p))
  }
 }
 for(let i=1;i<=11;i++){
  const expected=Array.from({length:triggers[i]},(_,n)=>n+1);
  assert.deepEqual(r.rays(i),expected);assert.deepEqual(r.hits(i).map(e=>e.cid),expected);
  assert.deepEqual(r.notices[i],[])
 }
 const shots=triggers.reduce((a,b)=>a+b);
 assert.equal(r.events[0].filter(e=>e.type==='hit'&&e.damage===25).length,shots);
 console.log('PASS simulated full room with loss, jitter, duplication and reordering',{shots,lost,total})
}
