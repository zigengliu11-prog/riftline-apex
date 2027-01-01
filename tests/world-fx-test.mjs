import assert from 'node:assert/strict';
import {createBattleAudio} from '../src/battleAudio.js';
const me={x:0,y:0,z:0,yaw:0,team:0,id:'player',life:1,hp:100};
const other={...me,x:10,team:1,id:'other',slide:false};
const ms={map:{boxes:[]}},log=[];
const mix=createBattleAudio({play:(name,level,opts)=>log.push({name,level,...opts})});
for(const name of ['explosion','break','use','skill','slide']){
  mix.worldCue(ms,me,name,{x:-7,z:0});
  const left=log.at(-1);
  mix.worldCue(ms,me,name,{x:7,z:0});
  const right=log.at(-1);
  assert.equal(left.name,name);assert(left.pan<0&&right.pan>0);
  assert.equal(left.level,right.level);
  mix.worldCue(ms,me,name,{x:15,z:0});
  const far=log.at(-1);
  assert(right.level>far.level);
  ms.map.boxes=[{l:2,r:3,b:2,f:-2,y:0,t:5}];
  mix.worldCue(ms,me,name,{x:15,z:0});ms.map.boxes=[];
  const behind=log.at(-1);assert(behind.level<far.level&&behind.cutoff<far.cutoff);
  mix.worldCue(ms,me,name,{x:200,z:0});assert.equal(log.at(-1),behind);
}
log.length=0;
mix.update(ms,me,[other],.02);other.slide=true;
for(let i=0;i<10;i++){other.x-=.09;mix.update(ms,me,[other],.02)}
assert.deepEqual(log.map(a=>a.name),['slide']);console.log('direction, distance, obstruction, slide deduplication passed');
