// Only remote bots use the delayed match clock. The player, host simulation,
// weapon input and authoritative movement keep their original timing.
const {min,max,atan2,sin,cos,hypot,exp}=Math;
const clamp=(v,lo,hi)=>max(lo,min(hi,v));
const difference=(a,b)=>atan2(sin(b-a),cos(b-a));
const response=gap=>clamp(.014+gap*.48,.032,.13);

// Never extrapolate a boot through a closed door or over a map boundary.
// Sweep only on receipt of a moving sample, not on every render.
function clearance(map,u,dx,dz,limit){
 if(!map?.boxes)return limit;
 const ix=1/(dx||1e-10),iz=1/(dz||1e-10),r=.32;
 if(map.w&&map.d)limit=min(limit,((ix>0?map.w-r:r)-u.x)*ix,((iz>0?map.d-r:r)-u.z)*iz);
 const top=u.y+(u.slide?1.12:1.76);
 for(const b of map.boxes){
   if(u.y+.025>=b.t||top<=b.y)continue;
   const a=((ix>0?b.l-r:b.r+r)-u.x)*ix;
   if(a>limit)continue;
   const c=((iz>0?b.f-r:b.b+r)-u.z)*iz;
   if(c>limit)continue;
   const near=max(0,a,c);
   if(near<=((ix>0?b.r+r:b.l-r)-u.x)*ix&&near<=((iz>0?b.b+r:b.f-r)-u.z)*iz)limit=near;
 }
 return max(0,limit)
}

function tracker(u){
 return {x:u.x,y:u.y,z:u.z,tick:u.moveTick,age:0,gap:.04,vx:0,vz:0,horizon:0}
}
function presentPlayer(s,v,u,map,dt,turn){
 const tick=Number.isFinite(u.moveTick)?u.moveTick:undefined;
 const timed=tick!=null&&s.tick!=null;
 s.age+=dt;
 if(timed&&tick<s.tick)return;
 const speed=clamp(u.speed||0,0,28);
 // One guest's old pose can occur in many fresh host snapshots. Only a new
 // source sample restarts that player's clock. Legacy poses use distance.
 if(timed?tick>s.tick:u.x!==s.x||u.z!==s.z||u.y!==s.y||tick!=null){
   const dx=u.x-s.x,dz=u.z-s.z,d=hypot(dx,dz);
   const span=timed?(tick-s.tick)*.001:speed>.2&&d>.001?d/speed:s.age;
   if(span>.005&&span<.65)s.gap+=.26*(min(span,.36)-s.gap);
   s.horizon=0;
   // Derive travel from the actual path, independently of aim and strafe.
   // Only project farther when two successive directions agree. A real
   // reversal, dash or uncertain discontinuity gets no extra forward travel.
   if(speed>.2&&speed<=11&&d>.001&&span<.7&&d<=speed*span*1.3+.025&&d>=speed*span*.65){
     const nx=dx/d,nz=dz/d;
     const alignment=(s.vx*nx+s.vz*nz)/speed;
     const bound=alignment>.87?clamp(.05+s.gap*.55,.08,.185):.055;
     if(alignment>-.25){
       const limit=min(1.45,speed*bound);
       s.horizon=clearance(map,u,nx,nz,limit)/speed
     }
     s.vx=nx*speed;s.vz=nz*speed;
   }else s.vx=s.vz=0;
   s.x=u.x;s.y=u.y;s.z=u.z;s.tick=tick;s.age=0
 }
 let ahead=u.hp&&speed?min(s.age,s.horizon):0;
 // Brake gradually on slower links if no new sample is available.
 if(ahead>.075&&s.horizon>.085){
   const tail=s.horizon-.075;
   ahead=.075+tail*(1-exp(-((s.age-.075)/tail)))
 }
 const dx=s.x+s.vx*ahead-v.x,dz=s.z+s.vz*ahead-v.z,dy=s.y-v.y;
 // Keep visual catch-up bounded even on long outages. Respawns are reset
 // separately; a large correction alone is never evidence of a new life.
 const d=hypot(dx,dy,dz);
 const rate=min(32,max(12,speed+3)+min(10,d*1.7));
 const k=min(1-exp(-dt/response(s.gap)),min(.96,dt*rate)/max(.000001,d));
 const x=v.x+dx*k,y=v.y+dy*k,z=v.z+dz*k;
 const yaw=v.yaw+clamp(difference(v.yaw,u.yaw)*turn,-18*dt,18*dt);
 const pitch=v.pitch+clamp((u.pitch-v.pitch)*turn,-12*dt,12*dt);
 const pace=min(speed,hypot(dx,dz)*k/max(.00001,dt));
 Object.assign(v,u,{x,y,z,yaw,pitch,speed:pace})
}
export function playback(){
 const states=new Map(),players=new WeakMap(),frames=[],visible=[];
 let last=null,clock=0,interval=0,rate=1,playerClock=0,elapsed=0;
 function clear(){
   states.clear();frames.length=visible.length=0;
   last=null;interval=0;clock=0;rate=1;playerClock=elapsed=0
 }
 function advance(ms,dt){
   if(ms!==last){
     const t=ms.time,prev=frames.at(-1);
     if(prev&&t<prev.time)clear();
     if(!frames.length){clock=t;frames.push(ms)}
     else if(t>prev.time){
       const gap=t-prev.time,firstGap=!interval;
       if(gap<.5)interval=interval?interval*.8+gap*.2:gap;
       const delay=clamp(interval*1.14+.009,.048,.25);
       // Keep a pair of bracketing snapshots. Slew the playback clock instead
       // of accelerating towards every incoming packet independently.
       if(firstGap)clock=min(clock,t-delay);
       if(t-clock>.65)clock=t-delay;
       rate=clamp(1+3.1*(t-clock-delay),.72,1.21);
       frames.push(ms);
     }
     last=ms
   }
   clock=min(ms.time,clock+dt*rate);
   while(frames.length>2&&frames[1].time<=clock)frames.shift();
   if(frames.length>35)frames.splice(0,frames.length-35)
 }
 function update(ms,me,lead,dt){
   elapsed=lead||ms!==last?0:elapsed+dt;
   if(!lead)advance(ms,dt);
   // Approximate effective human presentation time in the host match's
   // seconds for shot evaluation. Client moveTick clocks are never compared.
   playerClock=max(playerClock,min(ms.time,ms.time-response(interval||.04)+elapsed));
   const a=frames[0],b=frames[1]||a;
   const f=!lead&&a!==b?clamp((clock-a.time)/(b.time-a.time),0,1):1;
   const turn=1-exp(-dt*24);
   visible.length=0;
   for(let i=0;i<ms.units.length;i++){
     const u=ms.units[i];
     if(u===me||u.standby)continue;
     if(lead&&u.bot){visible.push(u);continue}
     let v=states.get(u.id);
     if(!v||v.life!==u.life){
       v={...u};states.set(u.id,v);
       if(!u.bot)players.set(v,tracker(u))
     }else if(u.bot){
       const l=a.units[i],r=b.units[i];
       const valid=l?.id===u.id&&r?.id===u.id&&l.life===u.life&&r.life===u.life;
       const p=valid?l:u,q=valid?r:u;
       const dx=p.x+(q.x-p.x)*f-v.x,dz=p.z+(q.z-p.z)*f-v.z;
       const dy=p.y+(q.y-p.y)*f-v.y,d=hypot(dx,dy,dz);
       // A stalled relay may miss a whole second. Even when rebuffering, never
       // jump to the new position or interpolate between two separate lives.
       const k=d>0?min(1,dt*7.7/d):1;
       const x=v.x+dx*k,z=v.z+dz*k,y=v.y+dy*k;
       const yaw=v.yaw+clamp(difference(v.yaw,p.yaw+difference(p.yaw,q.yaw)*f),-12*dt,12*dt);
       const pitch=v.pitch+clamp(p.pitch+(q.pitch-p.pitch)*f-v.pitch,-7*dt,7*dt);
       const speed=u.hp?min(7.7,d*k/max(.00001,dt)):0;
       Object.assign(v,u,{x,y,z,yaw,pitch,speed})
     }else{
       presentPlayer(players.get(v),v,u,ms.map,dt,turn)
     }
     visible.push(v)
   }
   if(states.size&&ms.units.length!==states.size+1){
     for(const id of states.keys())if(!ms.units.some(u=>u.id===id))states.delete(id)
   }
   return visible
 }
 return {clear,update,get playerTime(){return playerClock},get time(){return frames.length?max(frames[0].time,clock):undefined}}
}
