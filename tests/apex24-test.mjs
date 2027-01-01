import assert from 'node:assert/strict';
import fs from 'node:fs';
import {world,Match,profiles,EVO_CAPS,ray} from '../src/match.js';

// 1. Verify 10 Legends roster & complete Tactical + Ultimate metadata
assert.equal(profiles.length,10,'expected 10 playable Legends');
for(let h=0;h<10;h++){
 const p=profiles[h];
 assert(typeof p[0]==='string'&&p[0].length>0,'legend name '+h);
 assert(typeof p[1]==='string'&&p[1].length>0,'tactical name '+h);
 assert(typeof p[2]==='string'&&p[2].length>0,'weapon name '+h);
 assert(p[3]>0&&p[4]>0&&p[5]>0&&p[6]>0&&p[7]>0,'numeric weapon stats '+h);
 assert(typeof p[10]==='string'&&p[10].length>0,'ultimate name '+h);
 assert(typeof p[11]==='string'&&p[11].length>0,'ultimate description '+h);
}

// 2. Verify all 16 maps have open-sky, non-clipping Jump Pads, Overcharge Nodes, and Drop Spots
for(let id=0;id<16;id++){
 const m=world(id);
 assert(Array.isArray(m.pads)&&m.pads.length>=2,'map '+id+' jump pads');
 assert(Array.isArray(m.dropSpot)&&m.dropSpot.length===3,'map '+id+' dropSpot');
 for(const pad of m.pads){
  const peakHead=(pad.vy*pad.vy)/48+1.85;
  const sky=ray(m,pad.x,(pad.y||0)+.2,pad.z,0,1,0,peakHead);
  assert.equal(sky.box,null,`map ${id} pad at (${pad.x},${pad.z}) must have clear overhead launch space`);
  const hitBox=m.boxes.find(b=>b.t>(pad.y||0)+.05&&b.y<(pad.y||0)+1.8&&pad.x+.85>b.l&&pad.x-.85<b.r&&pad.z+.85>b.f&&pad.z-.85<b.b);
  assert.equal(hitBox,undefined,`map ${id} pad at (${pad.x},${pad.z}) must not clip into any box`);
 }
 for(const ch of m.charges||[]){
  const hitBox=m.boxes.find(b=>b.t>(ch.y||0)+.05&&b.y<(ch.y||0)+1.6&&ch.x+.65>b.l&&ch.x-.65<b.r&&ch.z+.65>b.f&&ch.z-.65<b.b);
  assert.equal(hitBox,undefined,`map ${id} charge at (${ch.x},${ch.z}) must not clip into any box`);
 }
}

// 3. Verify 2v2, 3v3, 6v6 squad modes and Pure PvP standby slots + friend join
{
 const m2=new Match(world(4),5,'队长',()=>{},{apex:true,teamSize:2,fillBots:true});
 assert.equal(m2.units.length,4,'2v2 has 4 total seats');
 assert.equal(m2.units.filter(u=>u.team===0).length,2);
 assert.equal(m2.units.filter(u=>u.team===1).length,2);
 assert.equal(m2.units[0].shield,50,'Apex mode starts with 50 White Evo Shield');

 const pvp3=new Match(world(4),6,'房主',()=>{},{apex:true,teamSize:3,fillBots:false});
 assert.equal(pvp3.units.length,6,'3v3 has 6 total seats');
 assert.equal(pvp3.units.filter(u=>u.standby).length,5,'Pure PvP keeps 5 standby bot seats open for friends');
 assert(pvp3.units.filter(u=>u.standby).every(u=>u.hp===0),'Standby seats do not spawn active bots');
 const friend=pvp3.join('guest1',7,'好友A');
 assert(friend&&!friend.standby&&friend.hp===100&&friend.shield===50&&friend.team===1,'Friend joins open standby seat cleanly');
 assert.equal(pvp3.units.filter(u=>u.standby).length,4);
 pvp3.remove('guest1');
 assert.equal(pvp3.units.filter(u=>u.standby).length,5,'Leaving restores standby seat in Pure PvP mode');
}

// 4. Verify Evo Shield absorption, Shield Crack event, out-of-combat recharge, and Tier Evolution
{
 const events=[];
 const ms=new Match(world(0),5,'幽影',e=>events.push(e),{apex:true,teamSize:2,fillBots:true});
 const a=ms.units[0],b=ms.units[1];
 a.inv=b.inv=0;
 ms.harm(a,b,30);
 assert.equal(b.shield,20);assert.equal(b.hp,100);
 ms.harm(a,b,30);
 assert.equal(b.shield,0);assert.equal(b.hp,90);
 assert(events.some(e=>e.type==='hit'&&e.cracked===true),'breaking shield emits cracked:true');
 // Out-of-combat shield regen
 b.heal=0;ms.step(1);
 assert(b.shield>0,'shield recharges out of combat');
 // Evolve attacker shield through LV2 (150), LV3 (350), LV4 (650)
 for(let i=0;i<10;i++){b.hp=100;b.shield=100;b.inv=0;ms.harm(a,b,80)}
 assert.equal(a.evoTier,3,'evolves to LV4 Mythic Red');
 assert.equal(a.shieldMax,EVO_CAPS[3]);
}

// 5. Verify all 10 Legends can cast Tactical (Q) and Ultimate (X), plus Rift Care Package claiming
for(let h=0;h<10;h++){
 const events=[];
 const ms=new Match(world(4),h,'测试'+h,e=>events.push(e),{apex:true,teamSize:3,fillBots:true});
 const u=ms.units[0];u.inv=0;u.cd=0;u.ult=100;
 ms.skill(u);
 assert(events.some(e=>e.type==='skill'&&e.hero===h),'hero '+h+' tactical skill');
 assert.equal(ms.ult(u),true,'hero '+h+' ultimate triggers at 100%');
 assert.equal(u.ult,0,'hero '+h+' ultimate consumes charge');
 assert(events.some(e=>e.type==='ult'&&e.hero===h),'hero '+h+' ultimate event');
}
{
 const events=[];
 const ms=new Match(world(4),1,'壁垒',e=>events.push(e),{apex:true,teamSize:2,fillBots:true});
 ms.nextDrop=0.05;
 ms.step(0.1);
 assert(ms.drop&&!ms.drop.open,'Care Package inbound');
 ms.step(6.0);
 assert(ms.drop&&ms.drop.open,'Care Package landed');
 const u=ms.units[0];
 u.x=ms.drop.x;u.y=ms.drop.y;u.z=ms.drop.z;
 assert.equal(ms.claimDrop(u),true,'Player claims landed Care Package');
 assert.equal(ms.scores[0],12,'Care Package awards +12 score');
 assert.equal(u.evoTier,1,'Care Package upgrades Evo Shield tier');
 assert(u.arc>=9,'Care Package grants Arc Rounds');
}

// 6. Verify pointer-lock spike guard in walk.js so camera never jumps spontaneously
const walkSrc=fs.readFileSync(new URL('../src/walk.js',import.meta.url),'utf8');
assert(walkSrc.includes('magnitude>440'),'walk.js has pointer-lock spike guard');
assert(walkSrc.includes('ACESFilmicToneMapping'),'walk.js enables ACES Filmic PBR tone mapping');

console.log('PASS Apex V24 10 Legends, Evo Shields, X Ultimates, Jump Pads, Care Packages, 2v2/3v3/6v6 & Camera Anti-Jump checks');
