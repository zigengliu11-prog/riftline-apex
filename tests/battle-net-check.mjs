import assert from 'node:assert/strict';
import fs from 'node:fs';

// Exercise actual Match.bot decisions, including shots that do not draw a tracer.
let seed=0x35472619;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const {world,Match,profiles}=await import('../src/match.js');
const rays=events=>events.filter(e=>e.type==='ray');
function checkRay(e,u,t){
 assert.equal(e.from,u.id);
 assert.equal(e.life,u.life,'wrong shooter generation');
 assert(Math.abs(e.at-t)<.0011,'expected shot time in simulation seconds');
}
let shots=0,botVsBot=0,botVsHuman=0;
for(const id of [4,0,15]){
 const events=[],m=new Match(world(id),0,'lead',e=>events.push(e));
 const bot=m.bot.bind(m);
 m.bot=(u,dt)=>{
  const start=events.length,prev=u.shoot;
  bot(u,dt);
  const fired=u.shoot>prev,r=rays(events.slice(start));
  assert.equal(r.length,+fired,'bot '+u.id+' at '+m.time+' should emit one ray per shot');
  if(!fired)return;
  checkRay(r[0],u,m.time);shots++;
  if(u.target.bot)botVsBot++;else botVsHuman++;
 };
 for(let i=0;i<60*22&&m.win===-1;i++)m.step(1/60);
}
assert(botVsBot>20&&botVsHuman>0,'must see real bot fire against both kinds of target');
console.log('PASS bot fire',{shots,botVsBot,botVsHuman});

// Substitute only transport and time. Serialize at the same boundary as WebRTC.
const body=fs.readFileSync(new URL('room.js',new URL('../src/',import.meta.url)),'utf8')
 .replace(/^import.*$/gm,'').replaceAll('export ','');
let now=100;
const sockets=new Map(),hostEvents=[],guestEvents=[];
function connect(room,lead,data,accept){
 const id=lead?'lead':'guest';
 const socket={id,data,accept,pump(){},prioritize(){},stop(){}};
 sockets.set(id,socket);
 return socket
}
const session=new Function('connect','token','world','Match','profiles','performance',body+';return roomSession')
 (connect,()=>0,world,Match,profiles,{now:()=>now});
const common={map:4,remote:true,status(){},ready(){}};
const host=session({...common,name:'A',hero:4,event:e=>hostEvents.push(e)});
const guest=session({...common,id:'room',name:'B',hero:1,event:e=>guestEvents.push(e)});
host.start();guest.start();
const copy=p=>JSON.parse(JSON.stringify(p));
const packet=id=>copy(sockets.get(id).data());
function send(id,p=packet(id)){sockets.get(id==='lead'?'guest':'lead').accept(id,copy(p))}
function elapsed(ms){
 const n=Math.ceil(ms/10);
 for(let j=0;j<n;j++){now+=ms/n;host.step(ms/n/1000);guest.step(ms/n/1000)}
}
host.command('f',false);
send('guest');send('lead');
assert.equal(rays(guestEvents).length,0,'joining must not play old shots');
assert.notEqual(host.me.team,guest.me.team);
hostEvents.length=0;
for(const state of [1,2,0]){
 host.me.footing=state;
 guest.me.footing=(state+1)%3;
 send('guest');
 const joined=host.match.units.find(u=>u.id===guest.me.id);
 assert.equal(joined.footing,(state+1)%3,'guest -> host footing');
 send('lead');
 assert.equal(guest.match.units.find(u=>u.id===host.me.id).footing,state,'host -> guest footing');
 assert.equal(guest.me.footing,(state+1)%3,'local footing preserved');
}
console.log('PASS bidirectional grounded / airborne / wall-running states');

elapsed(700);
send('lead');
hostEvents.length=guestEvents.length=0;
const old=packet('lead');
const at=host.match.time;
host.command('f',true);
const pellets=rays(hostEvents);
assert.equal(pellets.length,1,'one shotgun blast must not emit eight rays');
checkRay(pellets[0],host.me,at);
guest.command('f',true);
elapsed(88);
guest.command('f',true);
elapsed(67);
const burst=packet('guest');
send('guest',burst);send('guest',burst);send('guest');
const guestShots=rays(hostEvents).filter(e=>e.from===guest.me.id);
assert.equal(guestShots.length,2,'queued commands must each execute once');
for(const e of guestShots)checkRay(e,guest.me,host.match.time);
const batch=packet('lead');
assert.equal(rays(guestEvents).length,0);
assert(batch.t-pellets[0].at>.15,'shot should outlast the short shoot flag');
assert.equal(host.me.shoot,0);
send('lead',batch);send('lead',batch);send('lead',old);send('lead');
assert.deepEqual(rays(guestEvents).map(e=>e.seq),rays(hostEvents).map(e=>e.seq),
 '155 ms batches, out-of-order packets and repeated event history must play once');
assert.equal(rays(guestEvents).filter(e=>e.from==='lead').length,1);
assert.equal(rays(guestEvents).filter(e=>e.from==='guest').length,2);
console.log('PASS shotgun, multi-shot, 155 ms delivery, duplicate and stale messages');
