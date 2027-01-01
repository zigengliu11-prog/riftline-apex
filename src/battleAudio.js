import {visible} from './match.js';
const {min,max,sin,cos,hypot}=Math;
// Project the source onto the listener's right axis. Use actual scene geometry
// only when emitting a cue, so offscreen footsteps do not depend on culling.
function locate(ms,me,u,gun,limit=0){
  const dx=u.x-me.x,dz=u.z-me.z,dy=u.y-me.y;
  const flat=max(1,hypot(dx,dz)),d=hypot(dx,dz,dy),enemy=u.team!==me.team;
  const reach=limit||(gun?115:enemy?38:29);
  if(d>=reach)return;
  const s=sin(me.yaw),c=cos(me.yaw);
  const pan=.91*(c*dx+s*dz)/flat;
  const behind=max(0,(dz*c-dx*s)/flat);
  const blocked=d>1.5&&!visible(ms.map,me,u);
  const cutoff=blocked?(gun?2160:1550):max(2950,15300-9000*behind-d*(gun?93:198));
  const fade=min(1,(reach-d)/(reach*.32));
  const range=gun?26:enemy?12.5:10.5;
  const level=fade*(blocked?(gun?.64:.58):1)*(1-behind*.09)/(1+(d/range)**1.38);
  return {level,pan,cutoff,d}
}
export function createBattleAudio(sound){
  const walkers=new Map();
  let frame=0;
  function shot(ms,me,u,event){
    if(!u||u.id===me.id||(event.life!=null&&event.life!==u.life)||ms.time-event.at>.55)return;
    const pos=locate(ms,me,u,true);if(!pos)return;
    const enemy=u.team!==me.team;
    const distant=pos.d>35;
    sound.play((distant?'report':'shot')+(event.burst?4:u.hero),pos.level*(enemy?1:.78)*(distant?1.26:.94),
      {gunGroup:enemy?'enemyGun':'allyGun',pan:pos.pan,cutoff:pos.cutoff,rate:enemy?.965:1.024,
       channel:'gun:'+u.id+':'+u.life,
       spacing:u.hero===1?.068:.082,
       priority:enemy&&pos.d<32?3:enemy?1.8:.9})
  }
  // The detonation and the muzzle can be on opposite sides of the listener.
  // Project the impact, switch or moving character independently of the shot.
  function worldCue(ms,me,name,point){
    const reach={explosion:135,ult:95,glass:58,break:76,pad:46,crack:48,use:35,slide:29,skill:48}[name];
    if(!reach||!point||!Number.isFinite(point.x+point.z))return;
    const at=locate(ms,me,{x:point.x,y:point.y??0,z:point.z,team:point.team??me.team},reach>60,reach);
    if(!at)return;
    sound.play(name,at.level,{pan:at.pan,cutoff:at.cutoff,
      channel:'world:'+name+':'+(point.id??point.from??''),priority:at.d<16?2:1})
  }
  function contact(ms,me,u,s,group,land){
    const local=!group;
    const at=local?null:locate(ms,me,u,false);
    if(!local&&!at)return;
    // A distant heavy sole must not sound close just because its sample
    // has a louder transient. Leave close footsteps and weapon range alone.
    const distanceTrim=local?1:1-.42*min(1,max(0,(at.d-10)/14));
    const level=(local?1:at.level*distanceTrim)*(land?1.26:.83+min(1,s.speed/8)*.21);
    s.foot=-s.foot;
    sound.play('step'+group,level,{
      pan:local?.072*s.foot:at.pan,cutoff:local?0:at.cutoff,
      rate:land?.84:u.footing===2?1.08:1,
      channel:'feet:'+u.id+':'+u.life,gap:land?.058:.126
    })
  }
  function track(ms,me,u,dt){
    if(u.hp<=0){walkers.delete(u.id);return}
    const group=u.id===me.id?0:u.team===me.team?1:2;
    let s=walkers.get(u.id);
    if(!s||s.life!==u.life){
      walkers.set(u.id,{life:u.life,x:u.x,z:u.z,frame,foot:1,air:0,phase:0,rest:.22,speed:0,slide:!!u.slide});
      return
    }
    const d=hypot(u.x-s.x,u.z-s.z);
    s.frame=frame;s.x=u.x;s.z=u.z;
    // Accumulate actual travel. Don't pay out steps for a respawn, an air dash,
    // a slide, a stationary character or a correction after losing a packet.
    if(group&&u.slide&&!s.slide&&d<=max(2.3,dt*28))worldCue(ms,me,'slide',u);
    s.slide=!!u.slide;
    if(d>max(2.3,dt*28)||u.slide){
      s.air=s.phase=0;s.rest=.22;return
    }
    if(u.footing===1){s.air+=dt;s.phase=0;s.rest=0;return}
    if(s.air>.155&&u.footing!==2){
      contact(ms,me,u,s,group,true);s.phase=0;s.rest=0
    }
    s.air=0;
    if(d<dt*.32||u.speed<.3){
      s.rest+=dt;if(s.rest>.18)s.phase=0;return
    }
    s.speed=min(10,u.speed);
    // First step on moving off, then shorter strides when walking slowly.
    if(s.rest>.18)s.phase=.72;
    s.rest=0;
    const stride=.77+.156*s.speed;
    s.phase+=d/stride;
    if(s.phase>=1){s.phase%=1;contact(ms,me,u,s,group,false)}
  }
  function update(ms,me,people,dt){
    frame++;
    track(ms,me,me,dt);
    for(const u of people)track(ms,me,u,dt);
    for(const [key,s]of walkers)if(s.frame!==frame)walkers.delete(key)
  }
  return {shot,worldCue,update,clear(){walkers.clear()}}
}
