// The actual movement controller, ray casting and map data, without a DOM or GPU.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {buildSync} from 'esbuild';
import {base} from '../src/coords.js';
import {world} from '../src/match.js';
const source=readFileSync(new URL('./walk.js',new URL('../src/',import.meta.url)),'utf8');
const js=buildSync({stdin:{resolveDir:fileURLToPath(new URL('.',new URL('../src/',import.meta.url))),
  contents:source+'\nexport {controller};'},format:'cjs',bundle:true,platform:'node',write:false}).outputFiles[0].text;
const lib={};
Function('module',js)(lib);
const {controller}=lib.exports;
const fixture=()=>{
  const m=base(0);
  m.start=[8,48];m.end=[199,15];m.goal=[111,48];
  m.box(33,48,2,12,5);m.box(20,35,37,1,6);
  m.box(42,61,2,9,3.4);
  m.box(21,72,4,8,2.1,'cargo');
  m.box(21,82,4,8,2.1,'cargo');m.box(21,82,5,8,.2,'beam',3.5);
  m.box(21,96,.18,9,4,'glass');m.boxes.at(-1).trigger=2;
  return m;
};
const results=[];
for(const hz of [30,60,120,165,240]){
  const m=fixture(),events=[];
  let accept=true;
  const c=controller((n,p,v)=>{events.push([n,p.x,v]);return accept}),p=c.p;
  function tick(seconds,buttons=''){
    const keys=new Set(buttons.split(' '));
    for(let t=0;t<seconds-1e-8;t+=1/hz){
      c.step(Math.min(1/hz,seconds-t),keys);
      assert(Number.isFinite(p.x+p.y+p.z+p.eyeY+c.speed));
    }
  }
  function aim(x,y,z){p.yaw=Math.atan2(x-p.x,p.z-z);p.pitch=Math.atan2(y-p.eyeY,Math.hypot(x-p.x,z-p.z))}
  const start=(x,z)=>{c.set(m,[x,z]);p.yaw=Math.PI/2};
  start(8,48);assert(c.grapple());tick(.5);
  assert(c.hook&&p.x>16);tick(1.3);assert(!c.hook&&p.x>30&&p.x<31.7);
  start(31,61);aim(41,3.25,61);assert(c.grapple());tick(1.5);
  assert(!c.hook&&p.y===3.4&&p.x>41&&p.x<43.35,JSON.stringify(p));
  start(8,48);aim(32,4,48);assert(c.grapple());tick(.45,'KeyD');
  assert(p.z>49&&p.x>15,JSON.stringify(p));
  const x=p.x,z=p.z;
  c.grapple();assert(!c.hook);tick(.1);
  assert(p.x>x+1&&p.z>z+.15,'swing release lost momentum '+JSON.stringify(p));
  results.push([p.x,p.z]);
  start(8,48);assert(c.slide(new Set(['KeyW'])));tick(.14,'KeyW');
  assert(c.sliding&&p.eyeY<1.25);assert(c.jump());
  tick(.28,'KeyW');assert(p.x>12.9&&!c.grounded&&c.speed>9);
  assert(c.jump());assert(!c.jump());tick(.27,'KeyW');assert(p.y>2.3&&c.speed>8);
  tick(1);assert(c.grounded);
  start(8,48);tick(.2,'KeyW ShiftLeft');assert(c.jump());
  p.yaw=-Math.PI/2;tick(.22,'KeyW ShiftLeft');
  assert(p.x>10.8&&p.yaw===-Math.PI/2,'air turn reversed momentum');
  start(8,36);assert(c.jump());tick(.46,'KeyW Space');assert(c.wall&&p.x>12);
  p.yaw=-Math.PI/2;p.pitch=.65;tick(.22,'KeyW Space');
  assert(c.wall&&p.x>14&&p.yaw===-Math.PI/2&&p.pitch===.65);
  assert(c.jump());tick(.2,'KeyW');assert(p.z>36.7&&p.x>15);
  start(17,72);assert(c.jump());tick(.38,'KeyW Space');assert(c.mantling);
  tick(.45,'KeyW Space');assert(c.grounded&&!c.mantling&&p.y===2.1);
  start(17,72);assert(c.jump());tick(.38,'KeyW Space');tick(.6,'KeyS');
  assert(!c.mantling&&p.x<18.65&&c.grounded);
  for(const [z,buttons] of [[72,'KeyW'],[82,'KeyW Space']]){
    start(17,z);c.jump();tick(1,buttons);assert(!c.mantling&&p.x<18.66&&c.grounded);
  }
  start(19,96);tick(.55,'KeyW');assert(!events.length&&p.x<20.57);
  tick(.3,'KeyW ShiftLeft');assert(p.x>22&&events.length===1&&events[0][0]===2);
  tick(1);tick(.42,'KeyS');assert(p.x>21.43,'unconfirmed pane must become solid again');
  start(19,96);accept=false;tick(.45,'KeyW ShiftLeft');
  assert(events.length===2&&p.x<20.57);
  start(19,96);accept=true;assert(c.slide(new Set(['KeyW'])));tick(.25,'KeyW');
  assert(events.length===3&&p.x>21.5);
}
for(const [x,z] of results){
  assert(Math.abs(x-results[0][0])<.12&&Math.abs(z-results[0][1])<.12,'swing depends on FPS');
}
console.log('PASS 30/60/120/165/240 Hz, grapple arc and release, slide double jump, wall aim and kick, mantle, glass');

const train=world(4),c=controller(()=>true);
const run=new Set(['KeyW','ShiftLeft']);
assert.equal(train.actions.length,6);
{
  c.set(train,[142,15]);c.p.yaw=Math.PI/2;
  for(let i=0;i<36;i++)c.step(1/60,run);
  assert(c.p.x>145,'command glass '+JSON.stringify(c.p));
  for(const [flag,x] of [[0,103],[4,83],[5,117]]){
    const state=Array(6).fill(false);state[flag]=true;
    c.set(train,[x,37]);c.set(world(4,state),false);c.p.yaw=0;
    for(let i=0;i<120;i++)c.step(1/60,run);
    assert(c.p.z<21.5&&!c.p.returnTime,'bridge '+x+' '+JSON.stringify(c.p));
  }
  c.set(train,[184,37]);c.p.yaw=0;for(let i=0;i<60;i++)c.step(1/60,run);
  assert(Math.abs(c.p.z-29)<.01);
  c.set(world(4,[false,false,false,true,false,false]),false);
  for(let i=0;i<42;i++)c.step(1/60,new Set());
  assert(c.p.returnTime>0&&c.p.z>36&&c.grounded,'collapsed bridge '+JSON.stringify(c.p));
  // Walk on either side of the 6 m deck and hit the rail without snagging
  // on an invisible barrier or stepping into the void. Repeat in reverse.
  const expanded=world(4,[true,false,false,false,true,true]);
  for(const x of [83,103,117,152,184])for(const side of [-1,1]){
    c.set(expanded,[x,29]);c.p.yaw=side*Math.PI/2;
    for(let i=0;i<45;i++)c.step(1/60,run);
    assert(Math.abs((c.p.x-x)*side-2.46)<.06,'bridge edge '+x);
    c.p.yaw=side===1?0:Math.PI;
    for(let i=0;i<30;i++)c.step(1/60,run);
    assert(Math.abs(c.p.z-29+4*side)<.03&&c.grounded&&!c.p.returnTime);
  }
  console.log('PASS train glass, three deployable bridges, rescue after bridge demolition');
}

// Exercise the same keyboard listeners as createWalk with a minimal event target.
const listeners={};
const input=Function('window','ctrl',`
  let active=true,drag=false;
  ${source.slice(source.indexOf('const heldMoves='),source.indexOf('const lose='))}
  return {keys,setLayout,controlCode};
`)({addEventListener:(name,f)=>{listeners[name]=f}},c);
for(const alternative of [false,true]){
  input.setLayout(alternative);
  const back=alternative?'F':'S',hook=alternative?'S':'F';
  for(const [letter,dx,dz] of [['W',0,-1],['A',-1,0],[back,0,1],['D',1,0],[hook,0,0]]){
    c.set(fixture(),[8,48]);c.p.yaw=0;
    const code='Key'+letter;
    for(const e of [{code},{key:letter.toLowerCase()},{keyCode:letter.charCodeAt(0)}]){
      assert.equal(input.controlCode(e),letter===back?'KeyS':letter===hook?'KeyF':code);
    }
    listeners.keydown({code,preventDefault(){}});
    c.step(.2,input.keys);
    listeners.keyup({code});
    assert(Math.abs(c.p.x-8-dx)<.001&&Math.abs(c.p.z-48-dz)<.001,'keyboard '+letter);
    input.keys.clear();
  }
}
console.log('PASS WASD/WAFD and grapple remap, physical key, character and fallback keyCode');
