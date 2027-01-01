import * as T from 'three';
import {interior} from './interior.js';
import {landmarks} from './landmarks.js';

// The plan's coordinates, action state and geometry are the sole source of collision data.
// Positive yaw turns right from north (-z). Coordinates are in metres, time in seconds.
const R = .35, BODY = 1.8, EYE = 1.65, STEP = .365, GRAVITY = 21, EPS = .0001;
const clamp = (v,lo,hi)=>Math.min(hi,Math.max(lo,v));
function spatial(map){
  const bins=new Map(), stride=Math.ceil(map.w/4)+4;
  for (const b of map.boxes){
    const rect={x0:b.x-b.w/2,x1:b.x+b.w/2,z0:b.z-b.d/2,z1:b.z+b.d/2,y0:b.y||0,y1:(b.y||0)+b.h};
    rect.kind=b.kind;
    if(b.kind==='glass')rect.pane=b.trigger;
    for(let j=Math.floor((rect.z0-R-1)/4);j<=Math.floor((rect.z1+R+1)/4);j++)
    for(let i=Math.floor((rect.x0-R-1)/4);i<=Math.floor((rect.x1+R+1)/4);i++){
      const k=j*stride+i;
      if(!bins.has(k))bins.set(k,[]);
      bins.get(k).push(rect);
    }
  }
  const blank=[];
  return (x,z)=>bins.get(Math.floor(z/4)*stride+Math.floor(x/4))||blank;
}
function touches(x,z,b,r=R){
  if(b.broken)return false;
  const dx=Math.max(0,b.x0-x,x-b.x1),dz=Math.max(0,b.z0-z,z-b.z1);
  return dx*dx+dz*dz<r*r-EPS;
}
function controller(onGlass){
  let ladder=null,mantle=null,reachDelay=0;
  let lastX=0,lastZ=0,coasting=false,clock=0;
  const panes=new Map();
  let map,neighbors,trainDeck,safe,vy=0,grounded=true,jumps=0,forgive=0,eyeY=EYE;
  let head=BODY,speed=0,sliding=0,slideLock=0,slideX=0,slideZ=0,dashTime=0,dashX=0,dashZ=0;
  let wall=null,wallTime=0,wallDelay=0,hook=null,boostTime=0,boostMult=1,padCool=0,padsOn=false;
  const p={x:0,z:0,y:0,yaw:0,pitch:0,eyeY:EYE,returnTime:0};
  function clear(x,z,y,height=head){
    if(x<R||z<R||x>map.w-R||z>map.d-R)return false;
    for(const b of neighbors(x,z))
      if(b.y1>y+EPS&&b.y0<y+height-EPS&&touches(x,z,b))return false;
    return true;
  }
  function floorAt(x,z,limit){
    let best=trainDeck&&!trainDeck.some(b=>touches(x,z,b))?-20:0;
    for(const b of neighbors(x,z))if(b.y1<=limit+EPS&&b.y1>best&&touches(x,z,b))best=b.y1;
    return best;
  }
  function teleport(x,z,y){
    p.returnTime=0;head=BODY;speed=sliding=slideLock=dashTime=wallTime=wallDelay=reachDelay=lastX=lastZ=boostTime=padCool=0;boostMult=1;
    ladder=hook=wall=mantle=null;coasting=false;
    let floor=floorAt(x,z,y+STEP);
    if(floor<0){
      z=z<map.d*.5?15:43;x=clamp(x,10,map.w-10);floor=floorAt(x,z,y+STEP);
    }
    if(!clear(x,z,Math.max(floor,y))){
      let found=false;
      search: for(let i=1;i<36;i++)for(let j=0;j<i*12;j++){
        const a=j*Math.PI/(6*i),u=x+Math.cos(a)*i*.3,v=z+Math.sin(a)*i*.3,h=floorAt(u,v,y+STEP);
        if(h>=0&&clear(u,v,h)){x=u;z=v;floor=h;found=true;break search;}
      }
      if(!found){[x,z]=map.start;floor=floorAt(x,z,STEP);}
    }
    p.x=x;p.z=z;p.y=floor;p.eyeY=eyeY=floor+EYE;
    grounded=true;forgive=.095;vy=jumps=0;safe=[x,z,floor];
  }
  function set(next,where){
    map=next;neighbors=spatial(map);panes.clear();
    trainDeck=map.id===4?map.tiles.filter(b=>b.kind==='track'||(b.kind==='road'&&b.w>=190)).map(b=>({x0:b.x-b.w/2,x1:b.x+b.w/2,z0:b.z-b.d/2,z1:b.z+b.d/2})):null;
    if(where!==false){
      const [x,z,y=0]=where||map.start;
      teleport(x,z,y);
      const side=x===map.start[0]&&z===map.start[1]?0:x===map.end[0]&&z===map.end[1]?1:-1;
      const target=map.paths?.[side]?.route?.[1]||map.goal;
      p.yaw=Math.atan2(target[0]-p.x,p.z-target[1]);p.pitch=-.04;
    }else{
      // Removed anchor panels must not leave a player attached to empty space.
      if(hook){
        const a=hook.anchor;
        if(!map.boxes.some(b=>Math.abs(a.x-b.x)<=b.w*.5+.01&&Math.abs(a.z-b.z)<=b.d*.5+.01&&a.y>=b.y-.01&&a.y<=b.y+b.h+.01)){
          releaseHook();
        }
      }
      if(mantle&&Math.abs(floorAt(mantle.x,mantle.z,mantle.y)-mantle.y)>EPS)mantle=null;
      if(!clear(p.x,p.z,p.y))teleport(p.x,p.z,p.y);
    }
  }
  function move(x,z,d,glide=true){
    if(x<R||z<R||x>map.w-R||z>map.d-R)return;
    let y=p.y;
    const floor=floorAt(x,z,p.y+STEP);
    if(floor>p.y+EPS&&grounded)y=floor;
    if(clear(x,z,y)){p.x=x;p.z=z;p.y=y;return true;}
    if(!glide)return false;
    // Resolve the remaining movement along rounded door jambs, preserving tangential speed.
    for(const b of neighbors(x,z)){
      if(b.y1<=y+EPS||b.y0>=y+head-EPS||!touches(x,z,b))continue;
      if(b.pane!=null&&onGlass&&!panes.has(b)){
        const normalSpeed=Math.abs(b.x1-b.x0<b.z1-b.z0?x-p.x:z-p.z)/d;
        if(normalSpeed>=7){
          // Wait for authoritative action state unless local prediction was explicitly accepted.
          const accepted=onGlass(b.pane,p,normalSpeed)===true;
          panes.set(b,clock+(accepted?1:.32));
          b.broken=accepted;
          if(accepted)return move(x,z,d);
        }
      }
      const dx=x-clamp(x,b.x0,b.x1),dz=z-clamp(z,b.z0,b.z1);
      if(Math.abs(dx*dz)<EPS)continue;
      const correction=(R+.0003)/Math.hypot(dx,dz)-1;
      if(move(x+dx*correction,z+dz*correction,d,false))return true;
    }
    return false;
  }
  function releaseHook(){
    hook=null;coasting=true;vy=clamp(vy,-12,9);
  }
  function jump(){
    if(mantle||!clear(p.x,p.z,p.y,BODY))return false;
    if(!grounded&&forgive<=0&&jumps===0)jumps=1;
    if(jumps>=2&&!wall&&!hook)return false;
    if(grounded&&lastX*lastX+lastZ*lastZ>16)coasting=true;
    if(ladder){lastZ=ladder.side*5;ladder=null;wallDelay=.22;coasting=true}
    if(wall){
      lastX=wall.nx*8.5+wall.tx*9.8;lastZ=wall.nz*8.5+wall.tz*9.8;
      wallDelay=.28;coasting=true;jumps=1;
    }
    if(hook){jumps=1;releaseHook()}
    if(sliding>0){
      // A jump pressed in the same frame as slide must also launch at slide speed.
      if(sliding===.64){lastX=slideX*13.96;lastZ=slideZ*13.96}
      coasting=true;
    }
    hook=wall=null;sliding=0;head=BODY;
    vy=jumps===0?7.55:7.2;
    jumps++;grounded=false;forgive=0;return true;
  }
  function direction(keys){
    const z=+keys.has('KeyW')-keys.has('KeyS'),x=+keys.has('KeyD')-keys.has('KeyA'),s=Math.sin(p.yaw),c=Math.cos(p.yaw);
    const mag=Math.hypot(x,z)||1;
    return {x:(s*z+c*x)/mag,z:(s*x-c*z)/mag};
  }
  function slide(keys){
    if(!grounded||slideLock>0||hook||mantle||dashTime>0)return false;
    const a=direction(keys);
    if(!a.x&&!a.z){a.x=Math.sin(p.yaw);a.z=-Math.cos(p.yaw);}
    slideX=a.x;slideZ=a.z;sliding=.64;slideLock=.95;coasting=false;
    return true;
  }
  function dash(keys){
    if(dashTime>0||!map)return false;
    const a=direction(keys);
    if(!a.x&&!a.z){a.x=Math.sin(p.yaw);a.z=-Math.cos(p.yaw);}
    dashX=a.x;dashZ=a.z;dashTime=.225;ladder=hook=wall=mantle=null;sliding=0;coasting=false;return true;
  }
  function grapple(){
    if(hook){releaseHook();return false}
    if(!map)return false;
    const start=new T.Vector3(p.x,p.eyeY,p.z),c=Math.cos(p.pitch);
    const ray=new T.Ray(start,new T.Vector3(Math.sin(p.yaw)*c,Math.sin(p.pitch),-Math.cos(p.yaw)*c));
    const box=new T.Box3(),v=new T.Vector3(),anchor=new T.Vector3();
    let nearest=45.001,lip=null;
    for(const b of map.boxes){
      box.min.set(b.x-b.w/2,b.y||0,b.z-b.d/2);
      box.max.set(b.x+b.w/2,(b.y||0)+b.h,b.z+b.d/2);
      if(ray.intersectBox(box,v)){
        const n=v.distanceTo(start);
        if(n<nearest){
          nearest=n;anchor.copy(v);lip=null;
          // A high hit within reach of an exposed top edge pulls the body over it.
          const top=box.max.y;
          if(top>=p.y+.7&&top-v.y<1.15&&box.min.y<p.y+4&&p.pitch>-.03){
            const tx=clamp(v.x+ray.direction.x*.66,box.min.x+.08,box.max.x-.08);
            const tz=clamp(v.z+ray.direction.z*.66,box.min.z+.08,box.max.z-.08);
            if(clear(tx,tz,top))lip={x:tx,y:top+.4,z:tz};
          }
        }
      }
    }
    if(nearest>45||nearest<1.65)return false;
    ladder=mantle=null;hook={anchor,lip,remaining:nearest/16+.65,blocked:0};
    dashTime=sliding=0;wall=null;coasting=false;
    return true;
  }
  function findWall(a){
    let best=null,score=0;
    for(const b of neighbors(p.x,p.z)){
      if(b.broken||b.y1<p.y+(wall ? .8 : 1.16)||b.y0>p.y+.62)continue;
      let nx=0,nz=0,gap=0;
      if(p.x>b.x0-.1&&p.x<b.x1+.1&&b.x1-b.x0>=2.7){
        if(p.z>=b.z1){nz=1;gap=p.z-b.z1;}
        else if(p.z<=b.z0){nz=-1;gap=b.z0-p.z;}
      }
      if(!nz&&p.z>b.z0-.1&&p.z<b.z1+.1&&b.z1-b.z0>=2.7){
        if(p.x>=b.x1){nx=1;gap=p.x-b.x1;}
        else if(p.x<=b.x0){nx=-1;gap=b.x0-p.x;}
      }
      if(!nx&&!nz||gap>(wall ? .98 : .89)||wall&&(nx!==wall.nx||nz!==wall.nz))continue;
      const outward=a.x*nx+a.z*nz,tangent=Math.abs(a.x*nz-a.z*nx);
      if(outward>.36||tangent<.28||tangent-gap*.15<=score)continue;
      score=tangent-gap*.15;best={nx,nz,gap,tx:(a.x-outward*nx)/tangent,tz:(a.z-outward*nz)/tangent};
    }
    return best;
  }
  function reachLedge(dx,dz){
    // Probe only on a deliberate forward jump against a solid face. Check the
    // entire body path before committing, including the underside of balconies.
    reachDelay=.055;
    const x=p.x+dx*.84,z=p.z+dz*.84;
    const y=floorAt(x,z,p.y+1.48);
    if(y<=p.y+EPS||!clear(p.x,p.z,y,BODY)||!clear(x,z,y,BODY))return;
    for(const b of neighbors(p.x,p.z)){
      if(b.broken)continue;
      if(b.y0>=p.y+BODY-EPS&&b.y0<y+BODY-EPS&&touches(p.x,p.z,b))return;
      if(b.y1===y&&touches(x,z,b)&&(b.pane!=null||trainDeck&&b.kind==='rail'))return;
    }
    for(let i=1;i<5;i++)if(!clear(p.x+dx*.168*i,p.z+dz*.168*i,y,BODY))return;
    mantle={x,z,y};vy=0;coasting=false;
  }
  function nearLadder(){
    if(!trainDeck||!grounded||p.y>.26||dashTime>0||hook||sliding>0)return null;
    for(const r of map.ladders)if(Math.abs(r.x-p.x)<.57&&Math.abs(p.z-r.z)<.65&&r.side*Math.cos(p.yaw)>.58)return r;
    return null;
  }
  function boost(mult=1.32,dur=4){boostMult=Math.max(boostMult,mult);boostTime=Math.max(boostTime,dur)}
  function jet(lift=11.8,keys){
    if(!map||!clear(p.x,p.z,p.y,BODY))return false;
    const a=direction(keys);
    ladder=hook=wall=mantle=null;sliding=0;head=BODY;
    vy=Math.max(vy,lift);
    if(a.x||a.z){lastX=a.x*10.8;lastZ=a.z*10.8}
    coasting=true;grounded=false;forgive=0;jumps=1;return true;
  }
  function launchPad(pad,input){
    if(!clear(p.x,p.z,p.y,BODY))return false;
    let dx=input.x,dz=input.z;
    if(!dx&&!dz){dx=lastX;dz=lastZ}
    const mag=Math.hypot(dx,dz);
    if(mag>.05){dx/=mag;dz/=mag}else{dx=Math.sin(p.yaw);dz=-Math.cos(p.yaw)}
    ladder=hook=wall=mantle=null;sliding=0;dashTime=0;head=BODY;
    const hSpeed=pad.h||pad.boost||14.6;
    lastX=dx*hSpeed;lastZ=dz*hSpeed;vy=pad.v||pad.vy||13.8;
    coasting=true;grounded=false;forgive=0;jumps=0;padCool=.45;
    return true;
  }
  function step(dt,keys){
    if(!(dt>0))return p.eyeY;
    clock+=dt;
    if(boostTime>0){boostTime=Math.max(0,boostTime-dt);if(boostTime<=0)boostMult=1}
    if(padCool>0)padCool=Math.max(0,padCool-dt);
    let padFired=null;
    if(panes.size)for(const [b,until] of panes)if(clock>=until){
      b.broken=false;
      if(touches(p.x,p.z,b)&&b.y1>p.y&&b.y0<p.y+head)b.broken=true;
      else panes.delete(b);
    }
    p.returnTime=Math.max(0,p.returnTime-dt);
    if(p.returnTime>.26){speed=0;return p.eyeY}
    const input=direction(keys);
    const basePace=keys.has('ShiftLeft')||keys.has('ShiftRight')?8:5;
    const pace=basePace*(boostTime>0?boostMult:1);
    if(padsOn&&padCool<=0&&map?.pads){
      for(const pad of map.pads){
        if(Math.hypot(p.x-pad.x,p.z-pad.z)<1.65&&Math.abs(p.y-(pad.y||0))<1.35){
          if(launchPad(pad,input)){padFired=pad;break}
        }
      }
    }
    const n=Math.max(1,Math.ceil(dt*144)),d=dt/n;
    const startX=p.x,startZ=p.z;
    for(let i=0;i<n;i++){
      let vx=input.x*pace,vz=input.z*pace;
      slideLock=Math.max(0,slideLock-d);wallDelay=Math.max(0,wallDelay-d);
      reachDelay=Math.max(0,reachDelay-d);
      head=sliding>0||!clear(p.x,p.z,p.y,BODY)?1.16:BODY;
      // Once attached, turning to aim no longer steers the body off the wall.
      const wasWall=wall;
      const outward=wall&&(keys.has('KeyA')||keys.has('KeyD'))&&input.x*wall.nx+input.z*wall.nz>.28;
      if(outward)wallDelay=.14;
      const follow=wall&&!keys.has('KeyS');
      const along=follow?{x:wall.tx,z:wall.tz}:input;
      wall=!outward&&!grounded&&!hook&&!mantle&&!sliding&&!dashTime&&keys.has('Space')&&!keys.has('KeyS')&&wallTime<1.68&&wallDelay<=0?findWall(along):null;
      if(wasWall&&!wall){coasting=true;wallDelay=Math.max(wallDelay,.12)}
      if(!ladder&&keys.has('KeyW')&&!keys.has('KeyS')&&!keys.has('KeyA')&&!keys.has('KeyD')&&Math.abs(input.x)<.75)ladder=nearLadder();
      if(ladder){
        if(keys.has('KeyS')||keys.has('KeyA')||keys.has('KeyD'))ladder=null;
        else {
          const past=p.y>=3.88,landing=ladder.z-(past?1.35:0)*ladder.side;
          const u=p.x+clamp(ladder.x-p.x,-d*4,d*4),v=p.z+clamp(landing-p.z,-d*6,d*6);
          const h=Math.min(3.88,p.y+5.8*d);
          if(clear(u,v,h,BODY)){
            p.x=u;p.z=v;p.y=h;wall=null;vy=lastX=lastZ=0;grounded=false;forgive=0;jumps=0;coasting=false;
            eyeY+=(p.y+EYE-eyeY)*(1-Math.exp(-d*31));
            if(past&&Math.abs(p.z-landing)<.02){ladder=null;grounded=true;forgive=.095}
            continue
          }
          ladder=null
        }
      }
      if(mantle&&keys.has('KeyS')){mantle=null;reachDelay=.18;vy=0}
      if(mantle){
        // Lift at the face, then step onto the supporting floor. The camera
        // tracks the moving capsule and never inherits rotation from a ledge.
        vx=vz=0;vy=clamp((mantle.y-p.y)/d,0,6.8);
        if(mantle.y-p.y<=EPS){
          vx=clamp((mantle.x-p.x)/d,-7,7);vz=clamp((mantle.z-p.z)/d,-7,7);
          if(Math.abs(vx)+Math.abs(vz)<EPS)mantle=null;
        }
      }else if(hook){
        const a=hook.lip||hook.anchor,dx=a.x-p.x,dy=a.y-p.y-(hook.lip?0:.9),dz=a.z-p.z;
        const len=Math.max(.1,Math.hypot(dx,dy,dz)),nx=dx/len,ny=dy/len,nz=dz/len;
        // Reel in along the cable. Retain transverse velocity so strafing
        // bends the arc instead of replacing the whole velocity every tick.
        const radial=lastX*nx+lastZ*nz+vy*ny,steer=input.x*nx+input.z*nz;
        const pull=radial+(clamp(len*6,6,23)-radial)*(1-Math.exp(-d*(len<4?16:12)));
        const drag=Math.exp(-d*(hook.lip&&len<3?8:.72));
        const lateral=32*d,gravity=(hook.lip?0:8)*d;
        vx=nx*pull+(lastX-nx*radial)*drag+(input.x-nx*steer)*lateral+nx*ny*gravity;
        vz=nz*pull+(lastZ-nz*radial)*drag+(input.z-nz*steer)*lateral+nz*ny*gravity;
        vy=ny*pull+(vy-ny*radial)*drag-ny*steer*lateral-(1-ny*ny)*gravity;
        const scale=Math.min(1,26/Math.max(.01,Math.hypot(vx,vy,vz)));
        vx*=scale;vy*=scale;vz*=scale;
        if(vy>0)grounded=false;
        hook.remaining-=d;
        if(len<(hook.lip ? .26 : 1.04)||hook.remaining<=0||hook.blocked>.12){
          // With no steering, settle onto a narrow roof instead of launching
          // past its far edge. A manual detach always preserves momentum.
          if(hook.lip&&len<.26&&!input.x&&!input.z){vx*=.18;vz*=.18;vy=Math.min(0,vy)}
          releaseHook();
        }
      }else if(dashTime>0||sliding>0){
        // Keep momentum on release. Resolve steering perpendicular to it so that
        // pressing A or D mid-action redirects travel without rotating the camera.
        const dashing=dashTime>0,ax=dashing?dashX:slideX,az=dashing?dashZ:slideZ;
        const rate=dashing?25:5+sliding*14;
        const side=(ax*input.z-az*input.x)*Math.min(rate*.86,dashing?12:7.5);
        const forward=Math.sqrt(Math.max(0,rate*rate-side*side));
        if(ax*input.x+az*input.z<-.76){
          dashTime=sliding=0;vy-=d*GRAVITY;
        }else{
          vx=ax*forward-az*side;vz=az*forward+ax*side;
          dashTime=Math.max(0,dashTime-d);sliding=Math.max(0,sliding-d);
          vy-=d*GRAVITY*(dashing?.25:1);
        }
      }else if(wall){
        wallTime+=d;
        const lean=Math.max(0,wall.gap-.38)*7;
        vx=wall.tx*9.8-wall.nx*lean;vz=wall.tz*9.8-wall.nz*lean;
        vy=clamp(vy-d*3.2,-1.1,3.3);
      }else{
        vy-=d*GRAVITY;
        if(coasting){
          // Momentum is world-relative. Looking behind while holding W has
          // little influence in the air. S is an explicit brake.
          const steer=grounded?18:keys.has('KeyS')?7:keys.has('KeyA')||keys.has('KeyD')?2.5:.65;
          const blend=Math.exp(-d*steer);
          vx+=(lastX-vx)*blend;vz+=(lastZ-vz)*blend;
          if(grounded&&Math.abs(vx-lastX)+Math.abs(vz-lastZ)<d*3)coasting=false;
        }
      }
      const oldX=p.x,oldZ=p.z,oldY=p.y;
      const movedX=move(p.x+vx*d,p.z,d),movedZ=move(p.x,p.z+vz*d,d);
      lastX=(p.x-oldX)/d;lastZ=(p.z-oldZ)/d;
      if(mantle&&(!movedX||!movedZ)){mantle=null;reachDelay=.2}
      if(!grounded&&!wall&&!hook&&!mantle&&!sliding&&!dashTime&&reachDelay===0&&vy> -5&&
         keys.has('KeyW')&&keys.has('Space')&&!keys.has('KeyS')){
        if(!movedX&&Math.abs(input.x)>.65&&vx*input.x>0)reachLedge(Math.sign(vx),0);
        else if(!movedZ&&Math.abs(input.z)>.65&&vz*input.z>0)reachLedge(0,Math.sign(vz));
      }
      const floor=floorAt(p.x,p.z,p.y+EPS);
      let h=p.y+d*vy;
      if(vy>0){
        for(const b of neighbors(p.x,p.z)){
          if(b.y0>=p.y+head-EPS&&b.y0<h+head&&touches(p.x,p.z,b)){h=b.y0-head;vy=0;}
        }
      }
      if(h<=floor+EPS||(grounded&&floor>=p.y-STEP)){
        p.y=floor;grounded=true;vy=0;jumps=0;forgive=.095;
        wallTime=0;wall=null;
      }else{p.y=h;grounded=false;forgive-=d;}
      if(hook)hook.blocked=Math.hypot(p.x-oldX,p.y-oldY,p.z-oldZ)<d*.7?hook.blocked+d:0;
      if(trainDeck){
        if(grounded&&((p.z>9&&p.z<21)||(p.z>37&&p.z<49))){
          safe[0]=p.x;safe[1]=p.z;safe[2]=p.y;
        }
        if(p.y< -3.5){
          teleport(...safe);
          p.returnTime=.48;
          speed=0;
          return p.eyeY
        }
      }
      const ideal=p.y+(head===BODY?EYE:1.02);
      eyeY=clamp(eyeY+(ideal-eyeY)*(1-Math.exp(-d*(sliding?20:27))),p.y+.8,p.y+BODY-.06);
      for(const b of neighbors(p.x,p.z)){
        if(b.y0>=p.y+head-EPS&&b.y0<eyeY+.10&&touches(p.x,p.z,b))eyeY=b.y0-.105;
      }
    }
    p.eyeY=eyeY;speed=dt>0?Math.min(28,Math.hypot(p.x-startX,p.z-startZ)/dt):0;
    p.padFired=padFired;
    return eyeY;
  }
  return {p,step,jump,slide,dash,grapple,set,teleport,boost,jet,enablePads(v){padsOn=!!v},
    get mantling(){return !!mantle;},
    get grounded(){return grounded;},get sliding(){return sliding>0;},get hook(){return hook;},
    get climbing(){return !!ladder;},get climbable(){return !!nearLadder();},
    get wall(){return wall;},get speed(){return speed;},get boosted(){return boostTime;}
  };
}
import {landscape} from './landscape.js';
import {armor} from './armor.js';
import {palettes,surroundings,paintGround,structures,trainShellPlan,release} from './dress.js';
function bakeEnv(pmrem,pal){
  const envScene=new T.Scene();
  envScene.background=new T.Color(pal.sky).lerp(new T.Color(pal.fog),.35);
  const dome=new T.Mesh(new T.SphereGeometry(24,20,12),new T.ShaderMaterial({
    side:T.BackSide,
    uniforms:{uTop:{value:new T.Color(pal.sky)},uMid:{value:new T.Color(pal.fog)},uSun:{value:new T.Color(pal.sun)},uAcc:{value:new T.Color(pal.accent)}},
    vertexShader:`varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vDir;uniform vec3 uTop,uMid,uSun,uAcc;
      void main(){
        float h=vDir.y;
        vec3 c=mix(uMid*.45,uTop*1.25,smoothstep(-.15,.75,h));
        c=mix(c,uMid*1.12,exp(-abs(h)*7.));
        float s=max(0.,dot(vDir,normalize(vec3(-.48,.76,.42))));
        c+=uSun*(1.4*pow(s,18.)+4.5*pow(s,180.));
        float rim=max(0.,dot(vDir,normalize(vec3(.65,.18,-.72))));
        c+=uAcc*.55*pow(rim,9.);
        gl_FragColor=vec4(c,1.);
      }`
  }));
  envScene.add(dome);
  const rt=pmrem.fromScene(envScene,0,.1,60);
  dome.geometry.dispose();dome.material.dispose();
  return rt;
}
export function createWalk(canvas,onUse,onGlass,onPad){
  const glTest=canvas.getContext('webgl2',{antialias:false,powerPreference:'high-performance'});
  const dbg=glTest?.getExtension('WEBGL_debug_renderer_info');
  const gpuName=glTest?(glTest.getParameter(dbg?dbg.UNMASKED_RENDERER_WEBGL:glTest.RENDERER)||''):'';
  const software=/SwiftShader|llvmpipe|Software|Basic Render/i.test(String(gpuName));
  const renderer=new T.WebGLRenderer({canvas,context:glTest||undefined,antialias:!software,powerPreference:'high-performance',alpha:false});
  renderer.shadowMap.enabled=!software;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.type=software?T.BasicShadowMap:T.PCFSoftShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.08;
  const pmrem=software?null:new T.PMREMGenerator(renderer);
  const envCache=new Map();
  const camera=new T.PerspectiveCamera(72,1,.055,900);
  const ctrl=controller(onGlass),p=ctrl.p;
  ctrl.enablePads(true);
  const scene=new T.Scene(),world=new T.Group(),terrain=new T.Group(),shells=new T.Group(),monuments=new T.Group();
  scene.add(world,terrain,shells,monuments);
  const cable=new T.Mesh(new T.CylinderGeometry(.019,.025,1,8),new T.MeshBasicMaterial({color:0x62f6e7}));
  const grappleTip=new T.Mesh(new T.SphereGeometry(.095,12,8),new T.MeshBasicMaterial({color:0xffc552}));
  const a=new T.Vector3(),b=new T.Vector3(),axis=new T.Vector3(0,1,0);
  cable.visible=grappleTip.visible=false;scene.add(cable,grappleTip);
  let active=false,drag=false,sky=null,mx=0,my=0,oldW=0,oldH=0,contextLost=false;
  let ads=false,sensitivity=1,aimSpeed=.8,current=null,prevFlags='',updateTerrain;
  let shadowTime=0,pending=false,pixelBudget=software?960*540:1920*1080,dprScale=software?.58:1,emaDt=.016,dprCheck=0;
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();contextLost=true;},false);
  canvas.addEventListener('webglcontextrestored',()=>{
    contextLost=false;
    for(const rt of envCache.values())rt?.dispose?.();
    envCache.clear();current=null;oldW=oldH=0;
    if(activeMap)load(activeMap,false);
  },false);
  function quality(q=1){
    if(software)return;
    const next=[1920*1080,2560*1440,3840*2160][q]||2560*1440;
    renderer.shadowMap.type=q===0?T.PCFShadowMap:T.PCFSoftShadowMap;
    if(next!==pixelBudget){pixelBudget=next;dprScale=1;oldW=oldH=0;}
  }
  const heldMoves=new Set(),keys=new Set(),fresh=new Set(),released=new Set(),locked=()=>document.pointerLockElement===canvas;
  const moves=new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
  const slideCodes=new Set(['KeyC','ControlLeft','ControlRight']);
  let alternative=false;
  // Physical key first. Embedded browsers and some input methods only report
  // the character or legacy virtual-key number. Resolve both edges identically.
  function controlCode(e){
    let k=e.code;
    if(!k||k==='Unidentified'||k==='Process'||k==='Unknown'){
      const ch=(e.key||'').normalize('NFKC').toUpperCase();
      const vk=e.keyCode||e.which||0;
      if(/^[A-Z]$/.test(ch))k='Key'+ch;
      else if(vk>=65&&vk<=90)k='Key'+String.fromCharCode(vk);
      else if(ch===' '||vk===32)k='Space';
      else if(ch==='SHIFT'||vk===16)k='ShiftLeft';
      else if(ch==='CONTROL'||vk===17)k='ControlLeft';
      else k=e.key
    }
    return alternative?(k==='KeyF'?'KeyS':k==='KeyS'?'KeyF':k):k
  }
  function setLayout(useF){
    if(alternative===!!useF)return;
    alternative=!!useF;
    heldMoves.clear();reset()
  }
  let suspended=false,buffer='',bufferTime=0,lockTime=-1000,focusTime=-1000,freeLook=false,firstFreeMotion=true,lockTry=0;
  function reset(keepMotion=false){
    if(!keepMotion)keys.clear();
    else for(const key of keys)if(!moves.has(key)||released.has(key))keys.delete(key);
    buffer='';bufferTime=0;released.clear();fresh.clear();drag=false
  }
  function look(dx,dy){
    if(!Number.isFinite(dx+dy))return;
    const magnitude=Math.hypot(dx,dy);
    if(!magnitude)return;
    const now=performance.now();
    // Guard against browser cursor-recenter & OS focus warp spikes so the camera NEVER jumps on its own.
    if(locked()&&((now-lockTime<68&&magnitude>120)||(now-focusTime<90&&magnitude>150)||magnitude>440))return;
    const factor=.0021*sensitivity*(1+(camera.fov-72)*(1-aimSpeed)/22);
    const rate=Math.min(factor,.92/magnitude);
    p.yaw+=rate*dx;p.pitch=clamp(p.pitch-rate*dy,-1.49,1.49);
  }
  function tryMove(code){
    return code==='Space'?ctrl.jump():ctrl.slide(keys)
  }
  window.addEventListener('keydown',e=>{
    const k=controlCode(e);
    if((!active&&!(suspended&&moves.has(k)))||e.altKey||e.metaKey||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName))return;
    if(!moves.has(k)&&!slideCodes.has(k)&&k!=='KeyE'&&k!=='Space')return;
    e.preventDefault();
    if(moves.has(k)){
      // Pause/lock changes clear the simulation state. Preserve held movement
      // independently and recover a lost down edge on a native repeat.
      heldMoves.add(k);released.delete(k);
      if(!keys.has(k))fresh.add(k);
      keys.add(k);return
    }
    if(e.repeat)return;
    keys.add(k);
    if(k==='KeyE')onUse?.();
    if(k==='Space'||slideCodes.has(k)){
      buffer=tryMove(k)?'':k;bufferTime=.12
    }
  },true);
  window.addEventListener('keyup',e=>{
    const k=controlCode(e);
    heldMoves.delete(k);
    if(fresh.has(k))released.add(k);
    else keys.delete(k)
  },true);
  const lose=()=>{heldMoves.clear();reset();freeLook=false};
  window.addEventListener('blur',lose);
  window.addEventListener('focus',()=>{focusTime=performance.now();firstFreeMotion=true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)lose();else focusTime=performance.now()});
  function capture(){
    if(!active||locked()||pending||document.hidden)return;
    firstFreeMotion=true;
    if(!canvas.requestPointerLock){freeLook=true;return}
    const id=++lockTry;
    const denied=()=>{if(lockTry===id&&!locked()){pending=false;freeLook=active}};
    try{pending=true;canvas.requestPointerLock()?.catch(denied)}
    catch{denied()}
  }
  document.addEventListener('pointerlockchange',()=>{
    pending=false;drag=false;freeLook=false;
    if(locked()){
      lockTime=performance.now();
      if(!active&&!suspended)document.exitPointerLock();
    }else reset()
  });
  document.addEventListener('pointerlockerror',()=>{pending=false;freeLook=active&&!locked()});
  canvas.addEventListener('mousedown',e=>{
    if(!active||(e.button!==0&&e.button!==2)||locked())return;
    mx=e.clientX;my=e.clientY;drag=true;capture()
  });
  document.addEventListener('mouseup',e=>{if(!(e.buttons&3))drag=false;});
  canvas.addEventListener('pointercancel',()=>{drag=false;});
  canvas.addEventListener('mouseleave',()=>{firstFreeMotion=true});
  document.addEventListener('mousemove',e=>{
    if(!active||document.hidden)return;
    if(locked())look(e.movementX,e.movementY);
    else if(freeLook&&e.target===canvas){
      const n=Math.hypot(e.movementX,e.movementY);
      // Discard the old menu cursor position on entering the unlocked canvas.
      if(!firstFreeMotion&&n<190)look(e.movementX,e.movementY);
      firstFreeMotion=false
    }
    else if(drag){
      const dx=e.clientX-mx,dy=e.clientY-my;
      if(Math.hypot(dx,dy)<190)look(dx,dy);
    }
    mx=e.clientX;my=e.clientY
  });
  let animateLandmark,activeMap,trainParts;
  function applyResolution(width,height){
    camera.aspect=width/height;camera.updateProjectionMatrix();
    const baseRatio=Math.min(devicePixelRatio||1,2,Math.sqrt(pixelBudget/(width*height)));
    renderer.setPixelRatio(Math.max(.65,baseRatio*dprScale));
    renderer.setSize(width,height,false);oldW=width;oldH=height;
  }
  function load(map,spawn=null){
    if(spawn!==false){heldMoves.clear();reset();active=true;ads=false;}
    activeMap=map;
    ctrl.set(map,spawn);
    if(contextLost)return;
    const pal=palettes[map.id]||palettes[0];
    const same=current===map.id,flags=JSON.stringify(map.flags||[]);
    if(!same){
      release(world);world.clear();world.fog=null;
      release(monuments);monuments.clear();
      sky=surroundings(world,map,pal);if(map.id===4)armor(world,map);else landscape(world,map);scene.fog=world.fog;
      animateLandmark=map.id===4?null:landmarks(monuments,map,pal);
      if(pmrem){
        if(!envCache.has(map.id)){
          if(envCache.size>=3){
            const oldest=envCache.keys().next().value;
            envCache.get(oldest)?.dispose?.();
            envCache.delete(oldest);
          }
          envCache.set(map.id,bakeEnv(pmrem,pal));
        }
        scene.environment=envCache.get(map.id).texture;
      }
    }
    if(!same||prevFlags!==flags){
      // Reuse the deck, water and textures. A switch only changes the floor indices.
      if(!same){
        release(terrain);terrain.clear();updateTerrain=paintGround(terrain,map,pal,renderer);
      }else updateTerrain?.(map);
      if(!same||map.id!==4){
        const plan=map.id===4?trainShellPlan():map;
        trainParts=plan.parts;
        release(shells);shells.clear();structures(shells,plan,pal);
        interior(shells,plan);
      }
      trainParts?.apply(map.flags);
      if(!software)renderer.shadowMap.needsUpdate=true;
      if(!same&&!software)try{renderer.compile(scene,camera)}catch{}
    }
    current=map.id;prevFlags=flags;
    camera.position.set(p.x,p.eyeY,p.z);camera.rotation.set(p.pitch,-p.yaw,0,'YXZ');
    camera.updateMatrixWorld();
  }
  function frame(dt,beforeRender){
    if(current===null||contextLost)return;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    if(width!==oldW||height!==oldH)applyResolution(width,height);
    dt=clamp(dt||0,0,.09);
    if(active&&!software&&dt>.001){
      emaDt+=.08*(dt-emaDt);dprCheck+=dt;
      if(dprCheck>1.1){
        dprCheck=0;
        if(emaDt>.0195&&dprScale>.76){dprScale=Math.max(.75,+(dprScale-.08).toFixed(2));applyResolution(width,height)}
        else if(emaDt<.0128&&dprScale<1){dprScale=Math.min(1,+(dprScale+.06).toFixed(2));applyResolution(width,height)}
      }
    }
    if(active){
      p.yaw+=(+keys.has('ArrowRight')-keys.has('ArrowLeft'))*dt*2;
      p.pitch=clamp(p.pitch+(+keys.has('ArrowUp')-keys.has('ArrowDown'))*dt*1.6,-1.49,1.49);
      // Capture taps even when keydown and keyup arrived between two frames.
      if(buffer&&tryMove(buffer))buffer='';
      ctrl.step(dt,keys);
      if(p.padFired){onPad?.(p.padFired);p.padFired=null}
      if(buffer){
        if(tryMove(buffer)||(bufferTime-=dt)<=0)buffer=''
      }
      if(released.size){for(const k of released)keys.delete(k);released.clear()}
      fresh.clear();
      const targetFOV=ads?50:ctrl.boosted>0?77:72;
      if(camera.fov!==targetFOV){
        camera.fov+=(targetFOV-camera.fov)*(1-Math.exp(-dt*24));
        if(Math.abs(camera.fov-targetFOV)<.01)camera.fov=targetFOV;
        camera.updateProjectionMatrix();
      }
    }
    camera.position.set(p.x,p.eyeY,p.z);camera.rotation.set(p.pitch,-p.yaw,0,'YXZ');
    camera.updateMatrixWorld();
    sky?.position.copy(camera.position);
    sky?.userData?.parallax?.(active?dt:0,camera);
    const hook=ctrl.hook;
    cable.visible=grappleTip.visible=!!hook;
    if(hook){
      a.set(-.23,-.23,-.42).applyQuaternion(camera.quaternion).add(camera.position);
      b.subVectors(hook.anchor,a);cable.scale.y=b.length();
      cable.position.copy(a).addScaledVector(b,.5);cable.quaternion.setFromUnitVectors(axis,b.normalize());
      grappleTip.position.copy(hook.anchor);
    }
    beforeRender?.();
    shadowTime+=dt;
    if(!software&&current===4&&shadowTime>=1/48){
      renderer.shadowMap.needsUpdate=true;shadowTime%=1/48
    }
    renderer.render(scene,camera);
  }
  function setActive(on,keepLock=false){
    reset(keepLock||on&&suspended);suspended=!on&&keepLock;active=!!on;
    if(active)for(const k of heldMoves)keys.add(k);
    if(!active){ads=false;pending=false;freeLook=false;lockTry++;if(locked()&&!keepLock)document.exitPointerLock();}
  }
  function setAim(on,s=1,zoom=.8){ads=!!on;sensitivity=clamp(Number(s)||1,.08,5);aimSpeed=clamp(Number(zoom)||.8,.3,1.4);}
  function dash(){return active&&ctrl.dash(keys);}
  function boost(mult,dur){if(active)ctrl.boost(mult,dur);}
  function jet(lift){return active&&ctrl.jet(lift,keys);}
  function enablePads(on){ctrl.enablePads(on);}
  function grapple(){return active&&ctrl.grapple();}
  function stop(){heldMoves.clear();setActive(false);}
  function respawn([x,z,y=0],yaw=p.yaw,pitch=0){
    reset(true);ads=false;
    ctrl.teleport(x,z,y);p.yaw=yaw;p.pitch=pitch;
    camera.position.set(p.x,p.eyeY,p.z);camera.rotation.set(p.pitch,-p.yaw,0,'YXZ');
    camera.updateMatrixWorld();
  }
  function worldTime(t,dt){
    animateLandmark?.(t,dt);
    sky?.userData.railTime?.(t,activeMap,dt);
  }
  return {scene,camera,renderer,software,load,respawn,frame,stop,quality,worldTime,grapple,dash,boost,jet,enablePads,capture,setActive,setAim,controlCode,setLayout,
    held:code=>keys.has(code),get backKey(){return alternative?'F':'S'},get hookKey(){return alternative?'S':'F'},
    get climbing(){return ctrl.climbing;},get climbable(){return ctrl.climbable;},get mantling(){return ctrl.mantling;},
    get player(){return p;}, get speed(){return ctrl.speed;}, get sliding(){return ctrl.sliding;},
    get grounded(){return ctrl.grounded;}, get hooked(){return !!ctrl.hook;}, get runningWall(){return !!ctrl.wall;},
    get boosted(){return ctrl.boosted;}
  };
}
