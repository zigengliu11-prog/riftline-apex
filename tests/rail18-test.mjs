import assert from 'node:assert/strict';
import * as T from 'three';
import {world} from '../src/match.js';
import {railSequence} from '../src/railFX.js';

for(let j=0;j<64;j++){
  const flags=Array.from({length:6},(_,n)=>!!(j&(1<<n)));
  const m=world(4,flags);
  assert.ok(m.paths.every(p=>Number.isFinite(p?.len)), 'No path to command car in '+j);
  for(const [x,on] of [[83,flags[4]],[103,flags[0]],[117,flags[5]],[152,true],[184,!flags[3]]]){
    assert.equal(m.nav.clear([x,21],[x,37]),on,'Unexpected bridge state at '+x+' in '+j);
    assert.equal(m.tiles.some(t=>t.kind==='track'&&t.x===x),on);
  }
  if(flags[5])assert.ok(m.nav.clear([117,15],[117,43]));
  assert.equal(m.boxes.some(b=>b.trigger===3),!flags[3]);
  assert.equal(m.boxes.some(b=>b.trigger===2),!flags[2]);
}

const scene=new T.Scene(),sky=new T.Group(),sun=new T.DirectionalLight(),camera=new T.PerspectiveCamera();
scene.fog=new T.FogExp2(0x94b9df,.0042);
camera.position.set(108,4,15);
const frame=railSequence(scene,sky,sun,new T.DirectionalLight(),new T.HemisphereLight());
let last=3.08,maxChange=0,maxMeshes=0;
// This runs the transform and lighting code only. It is not an FPS benchmark.
for(let n=0;n<7200;n++){
  const time=Math.floor(n/8)/15;
  sky.userData.railTime(time,{flags:[false,false,false,time>=24,time>=27,time>=31]},1/120);
  frame(camera);
  let count=0;
  scene.updateMatrixWorld();
  scene.traverseVisible(o=>{
    if(o.isMesh)count++;
    assert.ok(o.matrixWorld.elements.every(Number.isFinite));
  });
  maxMeshes=Math.max(maxMeshes,count);
  maxChange=Math.max(maxChange,Math.abs(sun.intensity-last));
  last=sun.intensity;
  if(n===1800)assert.ok(sun.intensity<.7);
  if(n===3000)assert.equal(sun.intensity,3.08);
}
assert.ok(maxChange<.06);
console.log('64 switch states, 7200 simulated frames at 120 Hz from 15 Hz snapshots passed.',{maxChange,maxMeshes});
