import assert from 'node:assert/strict';
import {playback} from '../src/motion.js';
const me=Object.freeze({id:'P0',speed:0,x:2,y:0,z:1,life:1});
const model=(x,t,extra={})=>Object.freeze({id:'P1',x,y:0,z:5,yaw:0,pitch:0,hp:100,speed:8,life:1,moveTick:t,...extra});
function check(hz,host,timestamp){
 const p=playback(),dt=1/hz;
 let next=0,prev=null,snap,clock=0,peak=0,lag=0,maxY=0,minY=0;
 for(let i=0;i<hz*9;i++){
   const t=i*dt;
   if(t>=next&&(t<2.2||t>3.05)){
     next=t+.04;
     const x=10+Math.min(t,4)*8-Math.max(0,Math.min(t-4,2))*8+Math.min(.22,Math.max(0,t-6))*25;
     const h=Math.max(0,7.55*(t-1)-10.5*(t-1)**2);
     snap={time:t,units:[me,model(x,timestamp?100000+t*1000:undefined,{speed:t<6?8:t<6.22?25:0,y:h,yaw:t<4?3:-3,pitch:t<4?-.9:1.1,footing:h?1:0})]};
   }
   const list=p.update(snap,me,host,dt);
   assert.equal(list.length,1);
   assert.notEqual(list[0],snap.units[1]);
   const v=list[0];
   assert(v.id==='P1'&&Number.isFinite(v.x+v.y+v.z+v.yaw+v.pitch));
   if(prev){
     const d=Math.hypot(v.x-prev.x,v.y-prev.y,v.z-prev.z);
     assert(d<=Math.min(.96,32*dt)+.00001);
     assert(Math.abs(v.yaw-prev.yaw)<=18*dt+.00001);
     assert(Math.abs(v.pitch-prev.pitch)<=12*dt+.00001);
     peak=Math.max(d,peak)
   }
   maxY=Math.max(maxY,v.y);minY=Math.min(minY,v.y);
   if(t>.25&&t<2.1)lag=Math.max(lag,(10+8*t-v.x)/8);
   if(t>3.85&&t<4)assert(Math.abs(10+8*t-v.x)<.9,'did not catch up');
   if(t>4.22&&t<4.25)assert(v.x<41.25,'wrong travel after reversing');
   if(t>7.5)assert(Math.abs(v.x-31.5)<.0001,'failed to settle after stop');
   assert(p.playerTime>=clock&&p.playerTime<=snap.time+.00001&&p.playerTime>=snap.time-.14);
   clock=p.playerTime;prev={...v}
 }
 assert(lag<.11&&maxY>1.20&&minY>=0);
 // New life and clear are never interpolated across.
 const fresh={time:10,units:[me,model(105,5,{life:2,speed:0})]};
 assert.equal(p.update(fresh,me,host,dt)[0].x,105);
 p.clear();
 assert.equal(p.update({time:1,units:[me,model(95,1)]},me,host,dt)[0].x,95);
 return [peak,lag]
}
for(const hz of [30,60,120,165,240]){
 const results=[check(hz,true,true),check(hz,false,true),check(hz,true,false),check(hz,false,false)];
 console.log(hz+' Hz', 'max 3D step including dash and outage',Math.max(...results.map(x=>x[0])).toFixed(3),'m / stable sprint max lag',Math.round(Math.max(...results.map(x=>x[1]))*1000)+'ms')
}
for(const axis of ['x','z'])for(const sign of [1,-1]){
 const v=playback(),dt=1/120;
 const box={l:4,r:6,f:4,b:6,t:2,y:0};
 const side=axis==='x'?['l','r']:['f','b'];
 const map={boxes:[{...box,[side[0]]:sign===1?6.2:3.6,[side[1]]:sign===1?6.4:3.8}],w:20,d:20};
 let a;
 for(let i=0;i<150;i++){
   const time=Math.min(i,12)/120;
   const moving=model(5,time*1000,{[axis]:5+sign*8*time});
   a=v.update({time:i/120,units:[me,moving],map},me,false,dt)[0];
   assert((a[axis]-5)*sign<=.88001,'predicted into wall')
 }
 const value=a[axis];
 const stale=model(19,0,{[axis]:19});
 assert.equal(v.update({time:2,units:[me,stale],map},me,false,dt)[0][axis],value,'stale sample applied');
}
console.log('PASS timestamped and legacy movement, host and guest, jump, reversal, dash, 850ms outage, stop, respawn, stale tick, four wall directions, monotonic shot time');
