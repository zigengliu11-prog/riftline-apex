import {apexCover} from './cover.js';
import {base,grid} from './coords.js';
import {streets} from './streets.js';
import {orbit} from './orbit.js';
import {variant,ruleScore,leaders,order,upload,target} from './rules.js';
import {ranges} from './ranges.js';
import {fronts} from './fronts.js';
import {train} from './train.js';
export const profiles=[
 ['逐风','疾速突进','K-31  突击步枪',30,25,.109,1.59,7,'沿移动方向高速突进，空中也能发动。','#ffab50','风暴超频','全队机动超载 8 秒，立即刷新战技并附带高压电弧弹。'],
 ['壁垒','偏转护盾','M-9  冲锋枪',36,20,.084,1.45,16,'生成持续 6 秒的护甲，抵消 58% 伤害。','#62c4ff','穹顶力场','展开 6.5 米六边形能量穹顶，持续充能护甲并减免场内友军伤害。'],
 ['夜隼','脉冲透视','SR-7  精确步枪',12,69,.365,1.88,16,'全队共享 7 秒侦察，标记 70 米内的敌人。','#c893ff','猎杀锁定','全图脉冲索敌 10 秒，自身武器增伤且击倒瞬回满额护甲。'],
 ['青藤','战地治疗','LM-80  轻机枪',64,23,.106,2.38,16,'自己和 16 米内的友军立即恢复 65 点生命。','#6de6ac','复苏圣域','部署纳米复苏力场 9 秒，持续恢复范围内友军生命与进化护甲。'],
 ['熔断','爆破弹','KX-8  战斗霰弹枪',8,18,.62,1.85,11,'向准星发射爆破弹，范围杀伤并摧毁可破坏部件。','#ff795b','集束轰炸','向目标点投射集束母弹并生成灼烧力场，持续轰击区域敌军。'],
 ['幽影','虚空潜行','VK-47  平行步枪',28,31,.128,1.68,11,'遁入相位虚空 2.2 秒免疫伤害并高速切入战场。','#8b6eff','虚空奇点','向准星投射引力奇点，持续牵引减速范围内敌军并撕裂护甲。'],
 ['天穹','喷气飞弹','R-99  蜂群微冲',32,16,.064,1.36,10,'矢量喷气腾空跃上高台，并向准星齐射微缩震荡飞弹。','#ffc23d','天际巡航','全队矢量推进超载 8 秒，立即充能 50 点护甲并刷新战技。'],
 ['电弧','电弧脉冲','VOLT  电弧能量枪',26,24,.102,1.52,12,'发射高压电弧脉冲，范围电击碎甲并充能附近友军护盾。','#3be8ff','雷霆拦截塔','部署特斯拉磁暴线圈塔 10 秒，持续电击进犯敌军并秒回友军护甲。'],
 ['幻象','幻影滑步','WING-6  重型手炮',9,54,.275,1.48,9,'全息折跃突进，瞬间恢复 35 点护甲并获得短暂光学偏转。','#ff9e44','决斗死眼','致命光学超频 8 秒，瞬间回满护甲并赋予手炮高压碎甲电弧。'],
 ['泰坦','暗影猛扑','DEV-5  涡轮机枪',54,22,.092,2.25,10,'狂暴突扑震击近身敌军，每次命中汲取护甲与进化能量。','#ff385c','不灭暗影甲','披挂 125 点超额暗影重甲 9 秒，期间击倒敌军立即续满护甲。']
];
export const EVO_CAPS=[50,75,100,125],EVO_REQ=[150,350,650];
const cache=new Map();
function openSpot(m,cx,cz,avoid=[],rad=1.65){
 const near=(x,z)=>m.actions.some(a=>Math.hypot(a.x-x,a.z-z)<4.2)||avoid.some(p=>Math.hypot(p.x-x,p.z-z)<5.5);
 const clip=(x,z)=>m.boxes.some(b=>b.t>.05&&b.y<2.2&&x+rad>b.l&&x-rad<b.r&&z+rad>b.f&&z-rad<b.b);
 for(const r of [0,2,3.8,6,8.5,11.5,15,19,24]){
  const steps=r?16:1;
  for(let i=0;i<steps;i++){
   const a=i*Math.PI*2/steps,x=+(cx+Math.cos(a)*r).toFixed(2),z=+(cz+Math.sin(a)*r).toFixed(2);
   if(x<4||x>m.w-4||z<4||z>m.d-4||!m.nav.free([x,z])||near(x,z)||clip(x,z))continue;
   if(!ray(m,x,.2,z,0,1,0,6.6).box)return [x,z]
  }
 }
 return null
}
function placeArenaGear(m){
 if(m.id===4){
  m.pads=[
   {x:75.2,y:3.88,z:39.6,vy:13.8,boost:13.4},
   {x:124.2,y:3.88,z:18.4,vy:13.8,boost:13.4},
   {x:93,y:0,z:39.2,vy:14.4,boost:13.2},
   {x:152,y:0,z:29,vy:14.2,boost:13.2}
  ];
  m.charges=[{x:63.2,y:3.88,z:43},{x:113.5,y:3.88,z:15}];
  m.dropSpot=[152,0,29];
  return
 }
 const pads=[],charges=[],used=[{x:m.start[0],z:m.start[1]},{x:m.end[0],z:m.end[1]}];
 for(const path of m.paths)if(path?.len>16){
  for(const frac of [.34,.67]){
   const [px,pz]=along(path,path.len*frac);
   const spot=openSpot(m,px,pz,used,1.65);
   if(spot){pads.push({x:spot[0],y:0,z:spot[1],vy:14.4,boost:13.4});used.push({x:spot[0],z:spot[1]})}
  }
 }
 for(const side of [-1,1]){
  const spot=openSpot(m,m.goal[0]+side*9,m.goal[1]-side*7,used,1.15);
  if(spot){charges.push({x:spot[0],y:0,z:spot[1]});used.push({x:spot[0],z:spot[1]})}
 }
 const drop=openSpot(m,m.goal[0]+4.5,m.goal[1]+4.5,used,1.5)||openSpot(m,m.goal[0],m.goal[1],[],1.3)||m.goal;
 m.pads=pads;m.charges=charges;m.dropSpot=[drop[0],0,drop[1]]
}
export function world(id,flags=[false,false,false]){
 // Keep a compact key for static maps and accept the three-switch legacy packet.
 if(id===4&&flags.length!==6)flags=Array.from({length:6},(_,i)=>!!flags[i]);
 const key=id+':'+flags.map(Number).join('');
 if(cache.has(key))return cache.get(key);
 const m=base(id,flags);
 (id<2?streets:id<4?orbit:id<5?train:id<10?ranges:fronts)(m);apexCover(m);m.rule=variant(id);
 m.nav=grid(m);m.paths=[m.start,m.end].map(pos=>m.nav.path(pos,m.goal));
 for(const b of m.boxes){
  b.l=b.x-b.w/2;b.r=b.x+b.w/2;b.f=b.z-b.d/2;b.b=b.z+b.d/2;b.t=b.y+b.h;
 }
 m.triggers=m.actions.map(a=>[[a.x,a.z]]);
 if(id===1)m.triggers[1].push([m.w-m.actions[1].x,m.actions[1].z]);
 if(id===2||id===3)for(let v of m.triggers)v.push([m.w-v[0][0],m.d-v[0][1]]);
 for(let b of m.boxes)if(['door','break','glass'].includes(b.kind)){
   let min=14;
   m.triggers.forEach((tr,i)=>{if(flags[i])return;for(const [x,z] of tr){const d=Math.hypot(x-b.x,z-b.z);if(d<min){min=d;b.trigger=i}}})
   if(b.trigger==null&&(b.kind==='glass'||b.kind==='break')){
    if(id===0&&b.x>120&&b.kind==='break')b.kind='wall';
    else if(id===1&&b.kind==='glass')b.trigger=1;
   }
 }
 placeArenaGear(m);
 cache.set(key,m);return m
}
const {hypot,max,min,abs,atan2,sin,cos,random}=Math;
const bots=['零六','海鹰','斥候','钢钉','暴风','老猫','镜子','闪击','岩隼','脉冲','飞鱼','龙牙'];
export function ray(m,x,y,z,dx,dy,dz,lim=350){
 const a=1/(dx||1e-10),b=1/(dy||1e-10),c=1/(dz||1e-10);let box=null;
 for(const t of m.boxes){
  const nearx=((a>0?t.l:t.r)-x)*a,farx=((a>0?t.r:t.l)-x)*a;
  if(nearx>lim||farx<0)continue;
  const nearz=((c>0?t.f:t.b)-z)*c,farz=((c>0?t.b:t.f)-z)*c;
  if(nearz>lim||farz<0||nearz>farx||farz<nearx)continue;
  let d=max(0,nearx,nearz,((b>0?t.y:t.t)-y)*b);
  if(d<lim&&d<=min(farx,farz,((b>0?t.t:t.y)-y)*b)){lim=d;box=t}
 }
 if(dy<0&&-y/dy<lim){lim=-y/dy;box=null}
 return {box,d:lim,x:x+lim*dx,y:y+lim*dy,z:z+lim*dz}
}
export function visible(m,u,v){
 const x=v.x-u.x,y=v.y+(v.slide?.77:1.25)-u.y-(u.slide?.97:1.6),z=v.z-u.z;
 return !ray(m,u.x,u.y+(u.slide?.97:1.6),u.z,x,y,z,1).box
}
export function along(path,s){
 for(let j=1;j<path.route.length;j++){
  const [x,z]=path.route[j-1],[u,v]=path.route[j],d=hypot(u-x,v-z);
  if(s<d)return [x+(u-x)*s/d,z+(v-z)*s/d,atan2(u-x,z-v)];
  s-=d
 }
 return [...path.route.at(-1),0]
}
export function unit(id,team,hero,name){
 return {id,team,hero,name,x:0,y:0,z:0,yaw:0,pitch:0,speed:0,hp:100,shoot:0,slide:false,footing:0,chips:0,k:0,d:0,life:0,wait:0,guard:0,cd:0,inv:0,heal:0,shield:0,shieldMax:0,evoTier:0,evoDmg:0,ult:0,ultOn:0,arc:0,standby:false}
}
export function spawn(m,u,stage=false,apex=false){
 if(u.standby){u.hp=0;u.wait=1e9;u.shield=0;u.speed=0;return}
 const path=m.paths[u.team];let advance=0;
 if(u.bot){
   const i=parseInt(u.id.slice(1));
   advance=stage?max(2,path.len-14-i*5):min(19,i*1.7);
 }
 let [x,z,yaw]=along(path,advance);
 if(!u.bot&&m.id===4){
   if(!u.team){x=78;z=43;yaw=.97}else{x=127;z=15;yaw=-2.22}
 }
 if(!u.bot&&m.id!==4&&stage)[x,z,yaw]=along(path,7);
 if(!u.bot&&u.team&&m.id===0&&stage)yaw=-1.5;
 const cap=apex?EVO_CAPS[u.evoTier||0]:0;
 Object.assign(u,{x,z,yaw,y:0,pitch:0,hp:100,shield:cap,shieldMax:cap,ultOn:0,arc:0,wait:0,heal:0,shoot:0,speed:0,slide:false,footing:0,guard:0,inv:stage?.9:1.6,cd:0,life:u.life+1});
 if(!u.bot&&m.id===4)u.y=3.88;
 if(u.bot&&m.id===4){
   const n=Number(u.id.slice(1));
   u.overwatch=stage&&n<=4;u.reroute=false;
   if(u.overwatch){
    const [a,b]=[[0,0],[97,18.4],[80.6,40.4],[103,16.7],[74.4,42.8]][n];
    Object.assign(u,{x:a,y:3.88,z:b,yaw:u.team?-2.6:.59,post:a,phase:n>2?0:Math.PI})
   }
 }
 if(u.bot)Object.assign(u,{recovery:null,target:null,lane:null,reroute:false,aimAt:0,fireAt:.35,route:path,steps:advance,side:0,pace:4.95+random()*1.35,offset:(random()-.5)*2.6,
   scout:false,escort:false,followId:null,followLife:0,planAt:0})
}
// Build a lane once on spawn or replanning. Every leg rejoins the centre
// BEFORE the next corner. No per-frame side-vector rotation, snapping or teleport.
function laneFor(u,nav){
 const points=[[u.x,u.z]],src=u.route.route,absOff=abs(u.offset);
 let skip=u.steps;
 for(let j=1;j<src.length;j++){
  const b=src[j],orig=src[j-1],len=hypot(b[0]-orig[0],b[1]-orig[1]);
  if(skip>=len-1e-6){skip-=len;continue}
  skip=0;
  const a=points.at(-1),dx=b[0]-a[0],dz=b[1]-a[1],d=hypot(dx,dz);
  if(d<1e-6)continue;
  if(d>3&&absOff>.06){
   const t=min(.39,(1.1+absOff*2.25)/d);
   for(let w=Math.sign(u.offset)*min(absOff,d*.14);abs(w)>.05;w*=.48){
    const x=-dz*w/d,z=dx*w/d;
    const p=[a[0]+dx*t+x,a[1]+dz*t+z],q=[b[0]-dx*t+x,b[1]-dz*t+z];
    if(nav.clear(a,p)&&nav.clear(p,q)&&nav.clear(q,b)){points.push(p,q);break}
   }
  }
  points.push(b)
 }
 // A short quadratic bend stays inside the tested corridor. Shrink it at
 // tight door jambs, preserving a usable sharp waypoint where necessary.
 const path=[points[0]];
 for(let j=1;j<points.length-1;j++){
  const a=points[j-1],b=points[j],c=points[j+1],
    x=a[0]-b[0],z=a[1]-b[1],dx=c[0]-b[0],dz=c[1]-b[1],
    d=hypot(x,z),e=hypot(dx,dz);
  let bend=false;
  for(let r=min(1.6,d*.39,e*.39);r>.06;r*=.5){
   const p=[b[0]+x*r/d,b[1]+z*r/d],q=[b[0]+dx*r/e,b[1]+dz*r/e];
   const mid=[(p[0]+2*b[0]+q[0])*.25,(p[1]+2*b[1]+q[1])*.25];
   if(nav.clear(p,q)&&nav.clear(p,mid)&&nav.clear(mid,q)){
     path.push(p,mid,q);bend=true;break
   }
  }
  if(!bend)path.push(b)
 }
 if(points.length>1)path.push(points.at(-1));
 let length=0;
 for(let j=1;j<path.length;j++)length+=hypot(path[j][0]-path[j-1][0],path[j][1]-path[j-1][1]);
 return {route:u.route,path,index:1,start:u.steps,length,left:length,velocity:u.speed}
}
function advanceBot(u,dt,nav,fighting){
 const lane=u.lane?.route===u.route?u.lane:(u.lane=laneFor(u,nav));
 // Carriers keep running for the terminal under fire, and scouts leave in
 // time to reach the next point. Escorts hold a short perimeter.
 const hurry=u.chips>0||u.scout;
 const standOff=hurry?1.4:u.escort?3.6:fighting?4.9:1.4;
 const remaining=lane.left-standOff;
 const pace=!fighting||hurry ? u.pace : u.pace*(u.followId ? .76 : .5);
 const goal=remaining>0?min(pace,Math.sqrt(38*remaining)):0;
 lane.velocity+=max(-22*dt,min(18*dt,goal-lane.velocity));
 let travel=min(lane.velocity*dt,max(0,remaining));
 const x=u.x,z=u.z;
 while(travel>1e-7&&lane.index<lane.path.length){
  const p=lane.path[lane.index],dx=p[0]-u.x,dz=p[1]-u.z,d=hypot(dx,dz);
  if(d<1e-7){lane.index++;continue}
  const step=min(travel,d),nx=u.x+dx*step/d,nz=u.z+dz*step/d;
  // A frame straddling a vertex must not sweep through a solid corner.
  if((u.x!==x||u.z!==z)&&!nav.clear([x,z],[nx,nz]))break;
  u.x=nx;u.z=nz;travel-=step;lane.left-=step;
  if(d<=step+1e-7)lane.index++
 }
 u.steps=lane.start+(u.route.len-lane.start)*(1-lane.left/max(lane.length,.00001));
 u.speed=hypot(u.x-x,u.z-z)/dt;
 return u.speed>.02?atan2(u.x-x,z-u.z):u.yaw
}
function face(u,yaw,pitch,dt){
 const error=yaw-u.yaw;
 const shortest=atan2(sin(error),cos(error));
 const turn=max(-9.4*dt,min(9.4*dt,shortest*(1-Math.exp(-16*dt))));
 u.yaw+=turn;
 u.pitch+=max(-5*dt,min(5*dt,(pitch-u.pitch)*(1-Math.exp(-15*dt))));
 return abs(shortest-turn)
}
function castShot(m,s,units,spread=0,missile=false,poses){
 const px=s.x,pz=s.z,py=s.y+(s.slide?.94:1.62),yaw=s.yaw+(random()-.5)*spread,pitch=s.pitch+(random()-.5)*spread;
 const dx=sin(yaw)*cos(pitch),dy=sin(pitch),dz=-cos(yaw)*cos(pitch);
 let wall=ray(m,px,py,pz,dx,dy,dz),target=null,critical=false;
 for(const v of units){
  if(v===s||v.team===s.team||v.hp<=0)continue;
  const at=poses?.get(v)||v;
  const ux=at.x-px,uz=at.z-pz,h=at.slide?1.14:1.85;
  const d=(ux*dx+uz*dz)/max(.001,dx*dx+dz*dz);
  if(d<.15||d>wall.d+.10)continue;
  const y=py+dy*d-at.y;if(y<0||y>h+.03)continue;
  if((dx*d-ux)**2+(dz*d-uz)**2>(y>h-.36?.245:.407)**2)continue;
  wall={x:px+dx*d,y:py+dy*d,z:pz+dz*d,d};target=v;critical=y>h-.36;
 }
 return {...wall,target,critical}
}
// The reticle tests the same centre ray against the rendered poses. It never
// mutates health or predicts critical damage, spread, kills or breakage.
export function previewShot(map,shooter,visibleUnits){
 const h=castShot(map,shooter,visibleUnits);
 return {x:h.x,y:h.y,z:h.z,contact:!!h.target&&h.target.inv<=0}
}
function addEvo(ms,u,amount){
 if(!ms.apex||!u||amount<=0)return false;
 u.evoDmg=(u.evoDmg||0)+amount;
 let up=false;
 while(u.evoTier<3&&u.evoDmg>=EVO_REQ[u.evoTier]){
  u.evoTier++;
  const gain=EVO_CAPS[u.evoTier]-(u.shieldMax||EVO_CAPS[u.evoTier-1]);
  u.shieldMax=EVO_CAPS[u.evoTier];
  u.shield=min(u.shieldMax,(u.shield||0)+max(25,gain));
  up=true
 }
 return up
}
export class Match{
 constructor(m,hero,name,broadcast,opts={}){
  this.map=m;this.zone=0;this.vips=[];this.flags=m.flags.slice();this.scores=[0,0];this.radar=[0,0];this.time=0;this.notice=broadcast;this.win=-1;this.owner=-1;this.pts=[0,0];this.nextHunt=0;this.events=[];this.eid=0;this.panes={};
  this.apex=!!opts.apex;
  this.teamSize=max(1,min(6,opts.teamSize||6));
  this.fillBots=opts.fillBots!==false;
  this.fields=[];this.drop=null;this.nextDrop=24;this.fieldPulse=0;this.chargeCd=[0,0];
  this.units=[unit('lead',0,hero,name)];
  const total=this.teamSize*2,roster=this.apex?10:5;
  for(let i=1;i<total;i++){
   const u=unit('b'+i,i%2,i%roster,bots[i%bots.length]);u.bot=true;
   if(!this.fillBots)u.standby=true;
   this.units.push(u)
  }
  for(let u of this.units)spawn(m,u,true,this.apex);
  if(m.rule===3)leaders(this)
 }
 emit(type,obj){
   const ev={seq:++this.eid,type,...obj};this.events.push(ev);
   if(this.events.length>48)this.events.shift();
   this.notice(ev)
 }
 join(id,hero,name){
  let team=0;
  for(const u of this.units)if(!u.bot)team+=u.team?-1:1;
  const side=team>0?1:0;
  let n=this.units.findLastIndex(u=>u.bot&&u.team===side);
  if(n<0)n=this.units.findLastIndex(u=>u.bot);
  if(n<0)return;
  const actualSide=this.units[n].team;
  let p=unit(id,actualSide,hero,name);this.units[n]=p;spawn(this.map,p,true,this.apex);
  this.emit('join',{name,team:actualSide});return p
 }
 remove(uid){
  let i=this.units.findIndex(u=>u.id===uid);if(i<=0)return;
  const roster=this.apex?10:5;
  let p=unit('b'+i,this.units[i].team,i%roster,bots[i%bots.length]);p.bot=true;
  if(!this.fillBots)p.standby=true;
  this.units[i]=p;spawn(this.map,p,false,this.apex)
 }
 change(n,user){
  if(this.flags[n]||!this.map.actions[n])return;
  this.flags[n]=true;const old=this.map;this.map=world(old.id,this.flags);
  const a=old.actions[n];
  if(user&&old.rule===0)user.cd=0;
  if(user&&this.apex){user.ult=min(100,(user.ult||0)+20);addEvo(this,user,40)}
  this.emit('open',{n,x:a.x,z:a.z,from:user?.id});
  if(old.rule===1&&user)upload(this,user);
  for(const u of this.units)if(u.bot&&!u.standby&&!u.overwatch){
    // A falling bridge changes the floor immediately. Swing nearby bots back
    // over the closing rail before asking the pathfinder for a new lane.
    if(old.id===4&&n===3&&u.hp>0&&abs(u.x-184)<3.55&&u.z>21.4&&u.z<36.6){
      const z=u.z<29?20.95:37.05;
      u.recovery={from:u.z,to:z,t:0,duration:.5+abs(z-u.z)*.05};u.footing=1;u.reroute=false;
    }else u.reroute=true
  }
 }
 harm(u,v,damage,crit=false,cid){
  if(v.inv>0||v.hp<=0||v.standby)return;
  if(!this.apex){
   const actual=Math.min(v.hp,Math.round(damage*(v.guard>0?.42:1)));
   v.hp-=actual;v.heal=5.3;let score;
   if(!v.hp){
    u.k++;v.d++;v.wait=3.1;v.speed=0;v.shoot=0;score=ruleScore(this,u,v);
   }
   if(!u.bot||!v.bot||!v.hp)this.emit('hit',{from:u.id,to:v.id,damage:actual,crit,...(v.guard>0?{blocked:true}:{}),dead:v.hp<=0,...(cid==null?{}:{cid}),...score});
   return
  }
  const inDome=this.fields.some(f=>f.kind==='dome'&&f.team===v.team&&hypot(v.x-f.x,v.z-f.z)<=f.r);
  const shielded=v.guard>0||inDome;
  const amp=(u.arc>0||u.ultOn>0&&(u.hero===2||u.hero===8))?1.22:1;
  const raw=max(1,Math.round(damage*(shielded?.42:1)*amp));
  let rem=raw,sDmg=0,cracked=false;
  if(v.shield>0){
   sDmg=min(v.shield,rem);v.shield-=sDmg;rem-=sDmg;
   if(v.shield<=0)cracked=true
  }
  const hDmg=min(v.hp,rem);v.hp-=hDmg;
  const actual=sDmg+hDmg;
  v.heal=4.3;
  const evoUp=u!==v&&addEvo(this,u,actual);
  if(u!==v)u.ult=min(100,(u.ult||0)+actual*.28);
  let score;
  if(!v.hp){
   u.k++;v.d++;v.wait=3.1;v.speed=0;v.shoot=0;score=ruleScore(this,u,v);
   u.ult=min(100,(u.ult||0)+18);
   if(u.ultOn>0&&(u.hero===2||u.hero===9))u.shield=u.shieldMax
  }
  if(evoUp&&!u.bot)this.emit('evo',{from:u.id,tier:u.evoTier,max:u.shieldMax});
  if(!u.bot||!v.bot||!v.hp)this.emit('hit',{from:u.id,to:v.id,damage:actual,crit,cracked,shieldHit:sDmg>0&&!cracked,...(shielded?{blocked:true}:{}),dead:v.hp<=0,...(cid==null?{}:{cid}),...score})
 }
 fire(u,ads=false,missile=false,poses,cid){
  if(!u||u.hp<=0||u.standby||this.win!==-1)return;
  u.shoot=.087;u.inv=0;
  const n=u.hero, pellets=n===4&&!missile?8:1;
  for(let i=0;i<pellets;i++){
    const h=castShot(this.map,u,this.units,missile?0:(i?(ads?.082:.133):0),!!missile,poses);
    if(i===0)this.emit('ray',{from:u.id,life:u.life,cid,at:+this.time.toFixed(3),x:h.x,y:h.y,z:h.z,burst:!!missile,arc:u.arc>0||missile==='arc'});
    if(missile){
      const rad=missile==='micro'?5.5:missile==='arc'?6.2:7;
      const peak=missile==='micro'?58:missile==='arc'?52:124;
      for(const v of this.units)if(v.team!==u.team&&v.hp>0&&!v.standby){
       let d=hypot(v.x-h.x,v.y+.9-h.y,v.z-h.z);
       if(d<rad){
        if(missile==='arc'&&v.shield>0)v.shield=max(0,v.shield-18);
        this.harm(u,v,peak*(1-d/(rad+1)))
       }
      }
    }else if(h.target)this.harm(u,h.target,profiles[n][4]*(h.critical?1.75:1)*(n===4?max(.15,1-h.d/46):1),h.critical,cid);
    let b=h.box;
    if(b?.trigger!=null&&(b.kind==='break'||b.kind==='glass'||missile)){
      const hits=this.panes[b.trigger]=(this.panes[b.trigger]||0)+profiles[n][4];
      if(missile||hits>=(b.kind==='glass'?38:115))this.change(b.trigger,u)
    }
  }
 }
 skill(u){
  if(u.cd>0||u.hp<=0||u.standby||this.win>=0)return;
  const hero=u.hero;
  u.cd=profiles[hero][7];
  if(hero===0&&this.apex)u.arc=max(u.arc,2.4);
  if(hero===1)u.guard=6;
  if(hero===2)this.radar[u.team]=7;
  if(hero===3)for(let v of this.units)if(v.team===u.team&&v.hp>0&&!v.standby&&hypot(v.x-u.x,v.z-u.z,v.y-u.y)<16){
   v.hp=min(100,v.hp+65);if(this.apex)v.shield=min(v.shieldMax,v.shield+25)
  }
  if(hero===4)this.fire(u,true,true);
  if(hero===5){u.inv=2.2;u.arc=max(u.arc,3)}
  if(hero===6)this.fire(u,true,'micro');
  if(hero===7){
   this.fire(u,true,'arc');
   if(this.apex)for(const v of this.units)if(v.team===u.team&&v.hp>0&&!v.standby&&hypot(v.x-u.x,v.z-u.z)<13)v.shield=min(v.shieldMax,v.shield+35)
  }
  if(hero===8){u.guard=2.4;if(this.apex)u.shield=min(u.shieldMax,u.shield+35)}
  if(hero===9){
   for(const v of this.units)if(v.team!==u.team&&v.hp>0&&!v.standby&&hypot(v.x-u.x,v.z-u.z,v.y-u.y)<7.5){
    this.harm(u,v,48);
    if(this.apex){u.shield=min(u.shieldMax,u.shield+28);addEvo(this,u,20)}
   }
  }
  this.emit('skill',{from:u.id,hero})
 }
 ult(u){
  if(!this.apex||!u||u.hp<=0||u.standby||this.win>=0||(u.ult||0)<100)return false;
  const hero=u.hero;u.ult=0;
  let fxX=u.x,fxY=u.y,fxZ=u.z;
  if(hero===0){
   for(const v of this.units)if(v.team===u.team&&v.hp>0&&!v.standby&&hypot(v.x-u.x,v.z-u.z)<28){
    v.ultOn=8;v.arc=max(v.arc,8);v.cd=0
   }
  }else if(hero===1){
   this.fields.push({id:++this.eid,kind:'dome',team:u.team,owner:u.id,x:u.x,y:u.y,z:u.z,r:6.5,left:10});
   u.shield=u.shieldMax
  }else if(hero===2){
   this.radar[u.team]=10;u.ultOn=10;u.arc=max(u.arc,10)
  }else if(hero===3){
   this.fields.push({id:++this.eid,kind:'heal',team:u.team,owner:u.id,x:u.x,y:u.y,z:u.z,r:7.5,left:9});
   for(const v of this.units)if(v.team===u.team&&v.hp>0&&!v.standby&&hypot(v.x-u.x,v.z-u.z)<14){
    v.hp=min(100,v.hp+50);v.shield=min(v.shieldMax,v.shield+50)
   }
  }else if(hero===4){
   const h=castShot(this.map,u,this.units);fxX=h.x;fxY=h.y;fxZ=h.z;
   for(const v of this.units)if(v.team!==u.team&&v.hp>0&&!v.standby){
    const d=hypot(v.x-h.x,v.y+.9-h.y,v.z-h.z);if(d<7.5)this.harm(u,v,88*(1-d/8.5))
   }
   this.fields.push({id:++this.eid,kind:'cluster',team:u.team,owner:u.id,x:h.x,y:max(0,h.y),z:h.z,r:6.8,left:7})
  }else if(hero===5){
   const h=castShot(this.map,u,this.units);fxX=h.x;fxY=h.y;fxZ=h.z;
   this.fields.push({id:++this.eid,kind:'void',team:u.team,owner:u.id,x:h.x,y:max(0,h.y),z:h.z,r:7.2,left:6.5})
  }else if(hero===6){
   for(const v of this.units)if(v.team===u.team&&v.hp>0&&!v.standby){
    v.ultOn=8;v.shield=min(v.shieldMax,v.shield+50);v.cd=0
   }
  }else if(hero===7){
   this.fields.push({id:++this.eid,kind:'pylon',team:u.team,owner:u.id,x:u.x,y:u.y,z:u.z,r:8,left:10});
   u.shield=u.shieldMax
  }else if(hero===8){
   u.ultOn=8;u.arc=max(u.arc,8);u.shield=u.shieldMax;u.cd=0
  }else if(hero===9){
   u.shieldMax=max(u.shieldMax,125);u.shield=u.shieldMax;u.ultOn=9;u.guard=max(u.guard,4)
  }
  this.emit('ult',{from:u.id,name:u.name,hero,team:u.team,x:fxX,y:fxY,z:fxZ});
  return true
 }
 claimDrop(u){
  const d=this.drop;
  if(!this.apex||!d||!d.open||!u||u.hp<=0||u.standby||this.win>=0)return false;
  if(hypot(u.x-d.x,u.z-d.z)>5.2||abs(u.y-d.y)>3.2)return false;
  this.scores[u.team]+=12;
  for(const v of this.units)if(v.team===u.team&&v.hp>0&&!v.standby&&hypot(v.x-d.x,v.z-d.z)<22){
   if(v.evoTier<3){v.evoTier++;v.evoDmg=max(v.evoDmg,EVO_REQ[v.evoTier-1])}
   v.shieldMax=max(v.shieldMax,EVO_CAPS[v.evoTier]);
   v.shield=v.shieldMax;v.hp=100;v.arc=max(v.arc,10);v.ult=min(100,(v.ult||0)+45)
  }
  this.drop=null;this.nextDrop=36;
  this.emit('drop',{state:'claimed',from:u.id,name:u.name,team:u.team,x:d.x,y:d.y,z:d.z});
  return true
 }
 bot(u,dt){
  if(u.standby)return;
  const r=u.recovery;
  if(r){
   r.t=min(1,r.t+dt/r.duration);const t=r.t;
   u.z=r.from+(r.to-r.from)*(t*t*(3-2*t));u.y=2.8*sin(Math.PI*t);
   u.speed=abs(r.to-r.from)*6*t*(1-t)/r.duration;
   if(t>=1){u.y=u.footing=0;u.recovery=u.lane=null;u.reroute=true}
   return
  }
  u.aimAt-=dt;u.fireAt-=dt;
  if(u.aimAt<0){
   u.aimAt=.18+random()*.11;let t=null,d=62;
   for(let v of this.units)if(v.team!==u.team&&v.hp>0&&!v.standby&&v.inv<=0){
     const l=hypot(v.x-u.x,v.z-u.z,v.y-u.y);
     const priority=this.vips[v.team]===v.id?l-63:v===u.target?l*.82:l;
     if(l<62&&priority<d&&visible(this.map,u,v)){t=v;d=priority}
   }u.target=t 
  }
  const t=u.target?.hp>0?u.target:null;
  if(this.apex&&t){
   if(u.ult>=100&&random()<.08)this.ult(u);
   else if(u.cd<=0&&(u.shield<20||hypot(t.x-u.x,t.z-u.z)<18)&&random()<.06)this.skill(u)
  }
  let heading=u.yaw;
  if(u.overwatch){
   const before=u.x;
   u.phase+=dt*(t?.81:1.65)/1.1;
   u.x=u.post+1.1*sin(u.phase);
   u.speed=abs(before-u.x)/dt
  }else if(u.reroute&&this.map.id===4&&this.flags[3]&&abs(u.x-184)<4){u.speed=0;return}
  else heading=advanceBot(u,dt,this.map.nav,!!t);
  if(!t){face(u,heading,0,dt);return}
  const dist=hypot(t.z-u.z,t.x-u.x);
  const turn=face(u,atan2(t.x-u.x,u.z-t.z),atan2(t.y-u.y-.35,max(dist,1)),dt);
  if(turn<.21&&u.fireAt<=0&&visible(this.map,u,t)){
    u.shoot=.09;u.fireAt=.32+random()*.39;
    // The tracer budget must not affect acoustic information.
    const traced=!t.bot||random()<.35;
    this.emit('ray',{from:u.id,life:u.life,at:+this.time.toFixed(3),x:t.x+(traced?random()*.8-.4:0),y:t.y+1.3,z:t.z,trace:traced});
    if(random()<max(.26,.79-dist/83))this.harm(u,t,t.bot?12:8)
  }
 }
 step(dt){
  if(this.win>=0)return;
  this.time+=dt;const count=[0,0],m=this.map;
  if(m.rule===3)leaders(this);
  if(m.rule>=2||this.units.some(u=>u.reroute&&!u.standby))order(this);
  const goal=target(this);
  for(let i=0;i<2;i++)this.radar[i]=max(0,this.radar[i]-dt);
  if(this.apex){
   for(let i=0;i<this.chargeCd.length;i++)if(this.chargeCd[i]>0)this.chargeCd[i]=max(0,this.chargeCd[i]-dt);
   if(!this.drop){
    this.nextDrop-=dt;
    if(this.nextDrop<=0){
     const [dx,dy,dz]=m.dropSpot||[goal[0],0,goal[1]];
     this.drop={id:++this.eid,x:dx,y:dy,z:dz,eta:5.5,open:false,hold:0};
     this.emit('drop',{state:'inbound',x:dx,y:dy,z:dz})
    }
   }else if(!this.drop.open){
    this.drop.eta=max(0,this.drop.eta-dt);
    if(this.drop.eta<=0){this.drop.open=true;this.emit('drop',{state:'landed',x:this.drop.x,y:this.drop.y,z:this.drop.z})}
   }
   this.fieldPulse+=dt;
   const pulse=this.fieldPulse>=.5;
   if(pulse)this.fieldPulse-=.5;
   for(let i=this.fields.length-1;i>=0;i--){
    const f=this.fields[i];f.left-=dt;
    if(f.left<=0){this.fields.splice(i,1);continue}
    if(f.kind==='void'){
     for(const v of this.units)if(v.team!==f.team&&v.hp>0&&!v.standby){
      const dx=f.x-v.x,dz=f.z-v.z,d=hypot(dx,dz);
      if(d>.4&&d<f.r&&abs(v.y-f.y)<3.5){
       const pull=min(d-.35,3.2*dt),nx=v.x+dx/d*pull,nz=v.z+dz/d*pull;
       if(m.nav.free([nx,nz])){v.x=nx;v.z=nz}
      }
     }
    }
    if(!pulse)continue;
    const owner=this.units.find(u=>u.id===f.owner)||this.units[0];
    for(const v of this.units)if(v.hp>0&&!v.standby&&hypot(v.x-f.x,v.z-f.z)<=f.r&&abs(v.y-f.y)<4){
     if(f.kind==='dome'&&v.team===f.team)v.shield=min(v.shieldMax,v.shield+9);
     if(f.kind==='heal'&&v.team===f.team){v.hp=min(100,v.hp+12);v.shield=min(v.shieldMax,v.shield+12)}
     if(f.kind==='pylon'){
      if(v.team===f.team)v.shield=min(v.shieldMax,v.shield+14);
      else if(owner)this.harm(owner,v,11)
     }
     if((f.kind==='cluster'||f.kind==='void')&&v.team!==f.team&&owner)this.harm(owner,v,f.kind==='cluster'?15:12)
    }
   }
  }
  for(const u of this.units){
    if(u.standby)continue;
    if(u.hp<=0){u.wait-=dt;if(u.wait<=0){spawn(m,u,false,this.apex);if(this.zone&&u.bot)u.reroute=true}continue}
    for(let k of ['cd','guard','inv','shoot','heal','ultOn','arc'])if(u[k]>0)u[k]=max(0,u[k]-dt);
    if(u.heal<=0){
     if(u.hp<100)u.hp=min(100,u.hp+dt*9);
     if(this.apex&&u.shield<u.shieldMax)u.shield=min(u.shieldMax,u.shield+dt*16)
    }
    if(this.apex){
     u.ult=min(100,(u.ult||0)+dt*2.25);
     if(m.charges)m.charges.forEach((c,idx)=>{
      if(this.chargeCd[idx]<=0&&hypot(u.x-c.x,u.z-c.z)<2.35&&abs(u.y-c.y)<2.2){
       this.chargeCd[idx]=14;u.ult=min(100,u.ult+35);u.shield=min(u.shieldMax,u.shield+25);
       if(!u.bot)this.emit('charge',{from:u.id,idx,x:c.x,y:c.y,z:c.z})
      }
     });
     if(this.drop?.open&&hypot(u.x-this.drop.x,u.z-this.drop.z)<2.6&&abs(u.y-this.drop.y)<2.5){
      this.drop.hold=(this.drop.hold||0)+dt*(u.bot?.75:1.5);
      if(this.drop.hold>=.7)this.claimDrop(u)
     }
    }
    if(u.bot&&dt>0)this.bot(u,dt);
    if(hypot(u.x-goal[0],u.z-goal[1])<6&&u.y<3){
     if(m.rule===1)upload(this,u);
     if(m.rule===0||m.rule===2)count[u.team]+=u.bot?1:2
    }
  }
  this.owner=count[0]===count[1]?-1:count[0]>count[1]?0:1;
  if(this.owner!==-1){
   const side=this.owner;
   this.pts[side]+=dt*(m.rule===2?1.45:1);
   if(this.pts[side]>=.8){
    this.scores[side]++;this.pts[side]-=.8;
    if(this.apex)for(const u of this.units)if(u.team===side&&u.hp>0&&!u.standby&&hypot(u.x-goal[0],u.z-goal[1])<6){
     u.ult=min(100,(u.ult||0)+2.5);addEvo(this,u,8)
    }
   }
  }
  if(this.scores.some(s=>s>=100)||this.time>=240){
   this.win=this.scores[0]===this.scores[1]?2:this.scores[0]>this.scores[1]?0:1;
   this.emit('over',{team:this.win})
  }
 }
}
