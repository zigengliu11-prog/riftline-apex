import {roomSession} from './room.js'
import {playback} from './motion.js'
import {controller} from './test-walk'
const ctrl=controller(), view=playback();
window.openSlot=({id,slot})=>{
 const net=window.probe;
 const ui={people:[],net:''};
 let life=0,map=null;
 const session=roomSession({id,map:4,hero:slot%5,name:'T'+slot,remote:true,
  ready(){net.ready=1},event(){},status(o){ui.net=o.err?'error':o.lost?'lost':o.live?'direct':'relay'}
 });
 window.inspectGame={session,ui};
 session.start();
 let t=performance.now(),next=0,flag=false;
 const keys=new Set();
 const frame=now=>{
   const dt=Math.min(.09,Math.max(.001,(now-t)/1000));t=now;
   if(session.match&&session.me){
     const me=session.me,ms=session.match;
     if(me.life!==life){
       life=me.life;ctrl.set(map=ms.map,[me.x,me.z,me.y]);
       ctrl.p.yaw=Math.PI/2;ctrl.p.pitch=0
     }else if(map!==ms.map)ctrl.set(map=ms.map,false);
     if(me.hp>0){
       keys.clear();
       if(net.go){
         const sec=(now-net.base)/1000;
         const direction=Math.sin(sec*(.88+.028*slot)+slot*.505)>0;
         keys.add(direction?'KeyW':'KeyS');keys.add('ShiftLeft');
         if(sec>2.4+slot*.28&&sec>next){ctrl.jump();next=sec+4.8}
       }
       ctrl.step(dt,keys);
       for(const k of ['x','y','z','yaw','pitch'])me[k]=ctrl.p[k];
       me.speed=ctrl.speed;me.slide=ctrl.sliding;me.footing=ctrl.wall?2:ctrl.grounded?0:1
     }
   }
   session.step(dt);
   if(session.me)ui.people=view.update(session.match,session.me,false,dt);
   if(!net.done)requestAnimationFrame(frame)
 };
 requestAnimationFrame(frame)
}
