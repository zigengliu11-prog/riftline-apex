// Run with node preview15-test.mjs. No DOM, GPU, network, or npm packages.
// Use the game functions themselves. The transport is manually delivered so
// the assertions can inspect what happens BEFORE the host reply as well.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {world,Match,unit,profiles,previewShot} from '../src/match.js';
import {createBattleAudio} from '../src/battleAudio.js';
import {playback} from '../src/motion.js';

const source=file=>readFileSync(new URL(file,new URL('../src/',import.meta.url)),'utf8').replace(/\r\n/g,'\n');
const lane={x:63,y:3.88,z:43,yaw:Math.PI/2,pitch:-.034,inv:0};
const target={x:78,y:3.88,z:43,inv:0};
const actor=(id,team,pos)=>Object.assign(unit(id,team,0,id),pos);
function comparison(label,expected,opts={}){
 const events=[],match=new Match(world(4),0,'local',e=>events.push(e));
 const shooter=actor('shooter',0,{...lane,...opts.shooter});
 const enemy=actor('enemy',1,{...target,...opts.enemy});
 const visible=[enemy,...(opts.extra||[])];
 match.units=[shooter,...visible];
 if(opts.block)match.map={...match.map,boxes:[...match.map.boxes,opts.block]};
 const snapshot=()=>structuredClone([match.units,match.scores,match.flags,match.panes,match.map.boxes]);
 const before=snapshot(),p=previewShot(match.map,shooter,visible);
 assert.deepEqual(snapshot(),before,label+' leaves units, scores and environment unchanged');
 assert.equal(events.length,0);assert.deepEqual(Object.keys(p).sort(),['contact','x','y','z']);
 assert.equal(p.contact,expected,label);
 match.fire(shooter,true,false,undefined,1);
 const r=events.find(e=>e.type==='ray'),hit=events.find(e=>e.type==='hit');
 assert.equal(!!hit,p.contact,label+' actual damage');
 assert.deepEqual([p.x,p.y,p.z],[r.x,r.y,r.z],label+' actual centre ray');
 if(hit){
   assert.equal(hit.cid,r.cid);
   assert.equal(hit.to,opts.to||'enemy');
   assert.equal(hit.damage,opts.damage||25);
 }
 if(opts.block)assert.equal(p.x,opts.block.l,'ray stops at the wall');
}
comparison('chest',true);
comparison('head',true,{shooter:{pitch:0},damage:44});
comparison('armour',true,{enemy:{guard:1},damage:11});
comparison('down',false,{enemy:{hp:0}});
comparison('immune',false,{enemy:{inv:.2}});
comparison('same team',false,{enemy:{team:0}});
comparison('sidestep',false,{enemy:{z:44.5}});
comparison('behind',false,{shooter:{yaw:-Math.PI/2}});
comparison('slide under shot',false,{shooter:{pitch:0},enemy:{slide:true}});
comparison('friend in front',true,{extra:[actor('ally',0,{...target,x:70})]});
comparison('immune enemy blocks another',false,{extra:[actor('shield',1,{...target,inv:.8,x:70})]});
comparison('nearest enemy',true,{extra:[actor('near',1,{...target,x:70})],to:'near'});
for(const kind of ['wall','break']){
 comparison(kind,false,{block:{l:71,r:72,f:42,b:44,y:3.9,t:7,kind,trigger:1}});
}
console.log('PASS preview is read-only and matches real centre rays through 14 contact and occlusion cases');

const app=source('app.js'),overlay=source('overlay.js');
function extract(name){
 const start=app.indexOf('function '+name+'('),end=app.indexOf('\n}',start);
 assert(start>=0&&end>start,'missing app.js '+name);
 return app.slice(start,end+2)
}
const decay=app.match(/if\(ui\.contact>0\)[^\n]+/)?.[0];
const begin=overlay.indexOf('if(g.contact>0'),end=overlay.indexOf('}else{',begin);
const colors=overlay.match(/export const aqua=[^\n]+/)?.[0].replace('export ','');
assert(decay&&colors&&begin>=0&&end>begin,'expected the real cue timer and reticle code');
const draw=Function('g', '"use strict";'+colors+
  'const X=0,Y=0,{cos,sin}=Math,marks=[],labels=[];const line=(...p)=>marks.push(p[4]),text=(...p)=>labels.push([p[0],p[4]]);\n'+
  overlay.slice(begin,end)+'\nreturn {marks,labels,aqua,red,gold}');
function marker(ui,expected){
 const {marks,labels,aqua,red,gold}=draw(ui);
 assert.notEqual(aqua,gold);assert.notEqual(aqua,red);
 const color=expected==='pending'?aqua:expected==='kill'?red:gold;
 assert.deepEqual(marks,expected==='none'?[]:Array(4).fill(color),expected+' reticle');
 assert.deepEqual(labels,['pending','none'].includes(expected)?[]:[[ui.dmg,color]],'numbers are confirmed only');
}
const room=source('room.js').replace(/^import.*$/gm,'').replaceAll('export ','');
const makeSession=Function('connect','token','world','Match','profiles','performance',room+'\nreturn roomSession');
function pair(hp=100){
 let tick=1000,client;
 const links={},connect=(room,lead,data,accept)=>{
   const id=lead?'lead':'guest';
   return links[id]={id,data,accept,pump(){},prioritize(){},stop(){}}
 };
 const factory=makeSession(connect,()=>'room',world,Match,profiles,{now:()=>tick});
 const opts={map:4,hero:0,remote:true,name:'shooter',status(){},ready(){}};
 const host=factory({...opts,name:'target',event(){}}),guest=factory({...opts,id:'room',event:e=>client?.onEvent(e)});
 host.start();guest.start();
 const up=()=>links.lead.accept('guest',structuredClone(links.guest.data()));
 const down=()=>links.guest.accept('lead',structuredClone(links.lead.data()));
 up();
 host.match.units=host.match.units.filter(u=>!u.bot);
 const victim=host.me,shooter=host.match.units.find(u=>u.id==='guest');
 Object.assign(shooter,lane);Object.assign(victim,target,{hp});host.match.time=1;down();
 const ui={ammo:30,hook:0,reload:0,feed:[],contact:0,localShot:0,hit:0,hurt:0};
 const visual=playback();ui.people=visual.update(guest.match,guest.me,false,1/60);
 const traces=[],sounds=[],notices=[],walk={player:{...lane,eyeY:5.5},speed:0,grounded:true,sliding:false};
 const fx={shot:(...args)=>traces.push(args)},sound={play:name=>sounds.push(name)};
 const context={magazine:new Set(),session:guest,visual,walk,ui,fx,sound,battleAudio:createBattleAudio(sound),previewShot,profiles,
   tell:message=>notices.push(message),red:'red',aqua:'aqua'};
 client=Function(...Object.keys(context),'"use strict";\n'+
   'const {max,sin,cos}=Math,hero=0,playerLife=session.me.life,active=true,aim=true;\n'+
   'let skillLock=0,skillBuffer=0,hookBuffer=0,wasSliding=false,reloadQueued=false,nextShot=0,tap=0,pressed=false,shotFrame=false;\n'+
   [extract('localTrace'),extract('onEvent'),extract('combat')].join('\n')+
   '\nreturn {onEvent,localTrace,fire(){tap=.08;combat(.12)},advance(dt){const me=session.me;'+decay+'}}'
 )(...Object.values(context));
 return {host,guest,victim,ui,traces,sounds,notices,up,down,...client,
   advanceHost(dt){tick+=dt*1000;host.match.time+=dt}}
}
function pending(c){
 assert(c.ui.contact>0);
 assert.equal(c.ui.hit,0);assert.equal(c.ui.dmg,undefined);assert(!c.ui.fatal);
 assert.deepEqual(c.sounds,['shot0']);assert.equal(c.traces.length,1);
 assert.equal(c.ui.feed.length,0);assert.equal(c.notices.length,0);marker(c.ui,'pending')
}
{
 const c=pair();c.fire();pending(c);
 assert.equal(c.ui.ammo,29);assert.equal(c.victim.hp,100);assert.equal(c.ui.localShot,1);
 c.up();assert.equal(c.victim.hp,75);pending(c);
 c.down();assert.equal(c.ui.dmg,25);assert.equal(c.ui.contact,0);assert(c.ui.hit>0);marker(c.ui,'hit');
 c.up();c.down();assert.deepEqual(c.sounds,['shot0','hit']);assert.equal(c.traces.length,1);
 assert.equal(c.victim.hp,75);assert.equal(c.guest.me.ack,1)
}
{
 const c=pair(10);c.fire();pending(c);c.up();pending(c);c.down();
 assert.equal(c.victim.hp,0);assert.equal(c.ui.dmg,10);assert(c.ui.fatal);
 assert.deepEqual(c.sounds,['shot0','kill']);assert.equal(c.ui.feed.length,1);
 assert.equal(c.notices.length,1);marker(c.ui,'kill')
}
console.log('PASS guest combat, authority, real event replay, hit and kill cues with only one tracer and one confirmation');
for(const expire of [false,true]){
 const c=pair();c.fire();pending(c);
 // Host target steps off the visible line after the client's last snapshot.
 // Outside the rewind window the real host ray must miss.
 c.victim.z+=2;c.advanceHost(.65);c.up();
 assert.equal(c.victim.hp,100);assert(!c.host.match.events.some(e=>e.type==='hit'));
 if(expire){c.advance(.13);marker(c.ui,'none')}else pending(c);
 c.down();c.advance(.01);marker(c.ui,'none');
 assert.equal(c.guest.me.ack,1);assert.equal(c.ui.hit,0);assert.equal(c.ui.dmg,undefined);
 assert.deepEqual(c.sounds,['shot0']);assert.equal(c.traces.length,1);
 assert.equal(c.ui.feed.length,0);assert.equal(c.notices.length,0)
}
{
 const c=pair();c.fire();c.up();c.advance(.13);marker(c.ui,'none');
 c.fire();assert.equal(c.ui.localShot,2);c.down();c.advance(.01);
 assert(c.ui.contact>0,'older result must not erase a newer cue');marker(c.ui,'hit');
 c.up();c.down();assert.equal(c.ui.contact,0);assert.equal(c.victim.hp,50);
 assert.equal(c.traces.length,2);assert.deepEqual(c.sounds,['shot0','shot0','hit','hit'])
}
{
 const c=pair();c.localTrace(c.guest.me,undefined);assert.equal(c.traces.length,0);
 c.guest.lead=true;c.localTrace(c.guest.me,1);assert.equal(c.traces.length,0);
 marker(c.ui,'none');assert.deepEqual(c.sounds,[])
}
console.log('PASS false positives fade or clear on ACK with no damage, hit sound or kill; late results and host path');

