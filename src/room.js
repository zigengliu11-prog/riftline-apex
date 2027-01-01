import {connect,token} from './net.js';
import {world,Match,profiles} from './match.js';
export const parseInvite=()=>{const arr=location.hash.match(/^#([a-f0-9]{24})-([0-9]|1[0-5])$/);return arr&&{room:arr[1],map:+arr[2]}};
const pack=['x','y','z','yaw','pitch','speed','slide'],props=[...pack,'hp','shoot','life','chips','k','d','cd','guard','inv','wait','footing','moveTick','ack','closed','fired','shield','shieldMax','evoTier','ult','ultOn','arc','standby'];
const sendPos=u=>pack.map(k=>typeof u[k]==='number'?+u[k].toFixed(4):!!u[k]);
function encode(u){
 return [u.id,u.team,u.name,u.hero,...props.map(k=>typeof u[k]==='number'?+u[k].toFixed(3):!!u[k])]
}
function read(row){
 let [id,team,name,hero]=row,v={id,team,name:String(name).slice(0,10),hero,bot:/^b\d{1,2}$/.test(id)};
 props.forEach((k,n)=>v[k]=n<22?row[4+n]:row[4+n]??(k==='standby'?false:0));return v
}
const good=v=>Array.isArray(v)&&v.length===7&&v.slice(0,6).every(Number.isFinite)&&Math.abs(v[3])<200000&&Math.abs(v[4])<1.7;
const inputWindow=550,fireWindow=1100,retryWindow=1450,maxInflight=20,stall=950;
const resumeWindow=200,normalFeedback=2800,lateFeedback=5000;
const burstLimit=450,clockSlack=50;
const ttl=kind=>kind==='f'?fireWindow:inputWindow;
// ack stays at slot 23 for older clients and the relay. closed says that every
// earlier CID has a final disposition. Only an actual host ray sets a bit.
function closeThrough(peer,cid){
 const u=peer.u,delta=cid-peer.last;
 if(delta<=0)return;
 u.fired=((delta<32?u.fired<<delta:0)|+(peer.ray===cid))>>>0;
 u.closed=peer.last=cid
}
// Optional command origin is for this action only. Never teleport to it.
// Sweep the player bounds against the current walls, including above ground.
function nearbyPose(map,u,pos,age){
 if(!Array.isArray(pos)||pos.length!==4||!Number.isFinite(age)||age<0||age>inputWindow)return false;
 const [x,y,z,slide]=pos;
 if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z)||typeof slide!=='boolean')return false;
 if(x<.34||x>map.w-.34||z<.34||z>map.d-.34||y<-.05||y>50)return false;
 const dx=x-u.x,dy=y-u.y,dz=z-u.z;
 if(Math.hypot(dx,dy,dz)>Math.min(4.2,.65+.024*age))return false;
 const head=slide&&u.slide?1.12:1.76;
 for(const b of map.boxes){
   const ax=(b.l-.33-u.x)/(dx||1e-10),bx=(b.r+.33-u.x)/(dx||1e-10);
   const az=(b.f-.33-u.z)/(dz||1e-10),bz=(b.b+.33-u.z)/(dz||1e-10);
   const ay=(b.y-head-u.y)/(dy||1e-10),by=(b.t-.02-u.y)/(dy||1e-10);
   if(Math.max(0,Math.min(ax,bx),Math.min(az,bz),Math.min(ay,by))<=Math.min(1,Math.max(ax,bx),Math.max(az,bz),Math.max(ay,by)))return false
 }
 return true
}
export function roomSession({id,map,hero,name,remote,event,ready,status,origin,inviteKey,apex,teamSize,fillBots}){
 let lead=!id;
 const room=id||token(),network={rtt:0,loss:0};
 const matchOpts={apex:!!apex,teamSize:teamSize||6,fillBots:fillBots!==false};
 const peers=new Map(),awaiting=new Map(),reported=new Set(),hitTimes=new WeakMap();
 let selective=false,hitTop=0,hitBits=0,resume=0,nextReport=0;
 let downOffset=Infinity,syncAt=0,syncStamp=0,lastNudge=-Infinity,ask=0;
 let round=1,armed=!remote;let m=world(map),match=lead?new Match(m,hero,name,record,matchOpts):null,link=null,serial=0,seq=0,lastEv=0,cmds=[],myId='lead',lastGuest=-1,lastLive=0,pausedThrough=0;
 // A brief stall may straddle an input made just before the trigger lock.
 // Keep at most one such input, with a separate, shorter age limit.
 function pause(now){
  if(now-lastLive<=stall)return;
  pausedThrough=seq;
  const c=cmds.at(-1);
  resume=selective&&c?.[0]===seq&&c[1]==='f'&&c[7]<=lastLive+stall&&now-c[7]<=resumeWindow?seq:0
 }
 // Match event seq is shared by all players and can jump when tracers
 // expire. A shooter's damage receipts have their own selective cursor.
 // Track individual hits rather than CIDs because pellets share a CID.
 function ownHit(e,me,same){
  if(e.type!=='hit'||e.from!==myId||!Number.isSafeInteger(e.hs)||e.hs<1)return false;
  if(!same||e.life!==me.life)return true;
  const gap=e.hs-hitTop;
  if(gap>0){
   hitBits=((gap>=32?0:hitBits<<gap)|1)>>>0;hitTop=e.hs
  }else{
   if(gap<=-32||hitBits>>>-gap&1)return true;
   hitBits=(hitBits|1<<-gap)>>>0
  }
  // A real host damage record is conclusive even when its CID has rolled
  // off the independent 32-bit execution mask.
  awaiting.delete(e.cid);reported.delete(e.cid);
  event(e);return true
 }
 function record(e){
  if(e.cid!=null){
   const p=peers.get(e.from);
   if(p&&e.type==='ray')p.ray=e.cid;
   if(p?.receipts&&e.type==='hit'){
    e.life=p.u.life;
    const at=performance.now();
    if(p.selective){e.hs=++p.hitSerial;hitTimes.set(e,at)}
    p.hits.push({e,life:p.u.life,at});
    if(p.hits.length>(p.selective?32:8))p.hits.shift()
   }
  }
  event(e)
 }
 // High fire rates can evict a real hit from Match's 48-event ring before
 // the shooter receives it. Resend only evicted, recent, unobserved results.
 function recoverHits(snapshot,now){
  const first=match.events[0]?.seq;
  if(!first)return;
  let more;
  for(const p of peers.values()){
   const lifetime=p.selective?lateFeedback:normalFeedback;
   while(p.hits.length&&(p.hits[0].life!==p.u.life||now-p.hits[0].at>lifetime))p.hits.shift();
   for(const {e,at} of p.hits){
    const delayed=now-at>normalFeedback;
    if(e.seq>=first&&!delayed)break;
    (more??=[]).push(delayed?{...e,delayed:true}:e)
   }
  }
  if(!more)return;
  // Prioritize the most recent feedback when close to 24 KB.
  more.sort((a,b)=>a.seq-b.seq);
  let budget=23800-JSON.stringify(snapshot).length;
  for(let i=more.length-1;i>=0;i--){
   budget-=JSON.stringify(more[i]).length+1;
   if(budget<0){more.splice(0,i+1);break}
  }
  for(const e of more){
   if(e.delayed)(snapshot.receipts??=[]).push(e);
   else (snapshot.more??=[]).push(e)
  }
 }
 function resolveShots(me,now,finish=false){
  let rejectedIds,shotUnconfirmed=0;
  for(const [cid,at] of awaiting){
   if(me&&Number.isSafeInteger(me.closed)&&me.closed>=cid){
    const bit=me.closed-cid;
    if(bit>=32||!Number.isInteger(me.fired)){if(!reported.has(cid))shotUnconfirmed++}
    else if(!(me.fired>>>bit&1))(rejectedIds??=[]).push(cid)
   }else if(finish||now-at>3500){
    if(!reported.has(cid)){reported.add(cid);shotUnconfirmed++}
    // A missing reply is never evidence of rejection. Retain its ID until
    // a definitive host result, a life change or the connection timeout.
    if(!finish&&now-at<=6500)continue
   }
   else continue;
   awaiting.delete(cid);reported.delete(cid)
  }
  if(rejectedIds)status({shotRejected:rejectedIds.length,shotUnconfirmed,rejectedIds});
  else if(shotUnconfirmed)status({shotRejected:0,shotUnconfirmed})
 }
 // Interpolate only positions this host actually sent. Bots and players have
 // separate playback clocks. Never substitute a pose from another life.
 const sent=[];
 function hitPoses(view,playerTime){
  if(!sent.length)return;
  let result;
  function add(t,bot){
   if(!Number.isFinite(t)||t<match.time-.5||t<sent[0].t||t>sent.at(-1).t)return;
   const i=sent.findIndex(f=>f.t>=t),b=sent[i],a=b.t===t?b:sent[i-1]||b;
   const f=a===b?1:(t-a.t)/(b.t-a.t);
   for(let j=0;j<match.units.length;j++){
     const u=match.units[j],p=a.poses[j],q=b.poses[j];
     if(!!u.bot!==bot||p?.unit!==u||q?.unit!==u||p.life!==u.life||q.life!==u.life||!p.alive||!q.alive)continue;
     if(Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)>6)continue;
     result??=new Map();
     result.set(u,{x:p.x+(q.x-p.x)*f,y:p.y+(q.y-p.y)*f,z:p.z+(q.z-p.z)*f,slide:f<.5?p.slide:q.slide})
   }
  }
  add(view,true);add(playerTime,false);
  return result
 }
 function data(){
  const now=performance.now();
  if(lead){
   const t=+match.time.toFixed(3);
   match.units[0].moveTick=Math.round(now);
   if(t!==sent.at(-1)?.t){
     sent.push({t,poses:match.units.map(u=>({unit:u,life:u.life,alive:u.hp>0,x:u.x,y:u.y,z:u.z,slide:u.slide}))});
     while(sent.length>48||sent.length>2&&sent[1].t<t-.51)sent.shift()
   }
   const snapshot={proto:12,hr:1,round,n:++serial,a:match.units.map(encode),f:match.flags,s:match.scores,t,o:match.owner,z:match.zone,v:match.vips,w:match.win,e:match.events.filter(e=>e.type==='ray'?t-e.at<.6:!e.hs||now-hitTimes.get(e)<=normalFeedback),r:match.radar};
   if(map===4&&match.flags.length===6){
     // Older clients discard any snapshot whose f field isn't a triple.
     snapshot.f18=match.flags;snapshot.f=match.flags.slice(0,3)
   }
   if(match.apex)snapshot.ax=[match.fields,match.drop,match.teamSize,match.fillBots?1:0];
   snapshot.backup=[match.eid,match.pts,match.panes,match.units.map(u=>+u.heal.toFixed(2))];
   recoverHits(snapshot,now);return snapshot
  }
  const me=match?.units.find(u=>u.id===myId);
  // Every packet is self-contained, even if a relay overwrites an earlier
  // request or direct messages arrive out of order. The host echoes its cursor.
  const modern=Number.isSafeInteger(me?.closed),cursor=modern?me.closed:me?.ack||0;
  pause(now);
  const packet={proto:12,n:++serial,r:round,h:hero,name,p:me?sendPos(me):null,life:me?.life,g:me?.footing??0,c:[],tick:Math.round(now)};
  // A complete batch seals gaps (expired actions included). Missing actions
  // are never silently credited just because a later command got through.
  if(modern){packet.through=seq;packet.seen=lastEv;if(selective)packet.hr=[hitTop,hitBits]}
  // Carry a single overdue receipt request across the short duplicate
  // window. It has no authority to add a command or extend its lifetime.
  if(ask&&selective&&now-lastNudge<85&&awaiting.has(ask))packet.ask=ask;
  cmds=cmds.filter(c=>{
   const age=Math.floor(now-c[7]),cid=c[0];
   if(cid<=cursor||c[5]!==me?.life||!me?.hp)return false;
   if(c[1]==='f'&&cid<=pausedThrough){
    if(cid!==resume||age>resumeWindow||cid!==seq)return false;
    packet.resume=cid
   }
   const retry=age>ttl(c[1]);
   // Only the final isolated shot can be retried, on a still-live downlink.
   // Never extend the lifetime of an in-flight packet or replay a frozen burst.
   if(retry&&(!modern||cid!==seq||c[1]!=='f'||age>retryWindow||now-lastLive>350))return false;
   const item=[...c.slice(0,7),age,c[8],c[9]];
   if(retry)packet.retry=item;else packet.c.push(item);
   return true
  });
  // A one-way interruption can end just before the last shot qualifies
  // for retry. Only offer the same tightly validated, isolated shot.
  if(selective&&packet.c.length===1&&packet.c[0][0]===seq&&packet.c[0][1]==='f'&&
     packet.c[0][7]>burstLimit&&now-lastLive<=350)packet.solo=seq;
  return packet
 }
 function execute(u,kind,value,view,playerTime,cid){
  if(!u||u.hp<=0||match.win>=0)return;
  if(kind==='e'&&value===99)match.claimDrop?.(u);
  else if(kind==='e'&&Number.isInteger(value)&&value>=0&&value<(map===4?6:3)&&match.map.triggers[value]?.some(([x,z])=>Math.hypot(u.x-x,u.z-z)<6.3))match.change(value,u);
  if(kind==='q')match.skill(u);
  if(kind==='x')match.ult?.(u);
  if(kind==='f')match.fire(u,!!value,false,hitPoses(view,playerTime),cid);
 }
 function atPose(u,k,v,yaw,pitch,pos,age,view,playerTime,cid){
  const {x,y,z,slide,yaw:heading,pitch:tilt}=u;
  try{
   if(nearbyPose(match.map,u,pos,age))[u.x,u.y,u.z,u.slide]=pos;
   u.yaw=yaw;u.pitch=pitch;execute(u,k,v,view,playerTime,cid)
  }finally{
   Object.assign(u,{x,y,z,slide,yaw:heading,pitch:tilt})
  }
 }
 function accept(uid,packet){
  if(!packet||!Number.isSafeInteger(packet.n))return;
  if(lead){
   if(!Number.isInteger(packet.h)||!profiles[packet.h])return;
   let peer=peers.get(uid);
   if(!peer){
     const u=match.join(uid,packet.h,String(packet.name||'队员').slice(0,9));
     if(!u)return;
     // A timed-out page can rejoin with a cached pose. Force a fresh life
     // before accepting its next movement or fire command.
     if(Number.isSafeInteger(packet.life)&&packet.life>0&&packet.life<1000000)u.life=packet.life+1;
     u.closed=u.fired=0;
     peers.set(uid,peer={u,n:0,t:0,last:0,hits:[],hitSerial:0,offset:Infinity});armed=true
   }
   if(peer.n>=packet.n)return;
   const previous=peer.live??peer.t;
   peer.n=packet.n;peer.t=performance.now();
   const tick=Number.isSafeInteger(packet.tick)&&packet.tick>=0?packet.tick:null;
   let extra=0;
   if(tick!==null){
    // Distinct browser clock origins cancel against the lowest observed
    // transit time. Reject a stale in-flight batch after a transport stall.
    const skew=peer.t-tick;
    peer.offset=Math.min(peer.offset,skew);
    extra=Math.max(0,skew-peer.offset-clockSlack)
   }
   // A queue draining after an outage is not a succession of healthy
   // packets. Don't let it reset the gap timer, seal fresh retries or move
   // the avatar back to an old position.
   const interrupted=peer.t-previous>fireWindow;
   if(extra>(interrupted?burstLimit:stall))return;
   if(interrupted&&tick!==null)peer.cutoff=tick+extra-burstLimit;
   peer.live=peer.t;
   const u=peer.u;
   if(packet.r===round&&u.hp>0&&packet.life===u.life&&good(packet.p)){
    const [x,y,z]=packet.p;
    if(x<0||x>m.w||z<0||z>m.d||y< -4||y>50)return;
    pack.forEach((k,n)=>u[k]=packet.p[n]);
    u.moveTick=tick??Math.round(peer.t);
    u.footing=packet.g===1||packet.g===2?packet.g:0;
    if(!Array.isArray(packet.c))return;
    const modern=peer.receipts=packet.proto===12&&Number.isSafeInteger(packet.through)&&packet.through>=0&&tick!==null;
    const hr=packet.hr;
    peer.selective=modern&&Array.isArray(hr)&&Number.isSafeInteger(hr[0])&&hr[0]>=0&&hr[0]<=peer.hitSerial&&Number.isInteger(hr[1])&&hr[1]>=0&&hr[1]<=0xffffffff;
    if(peer.selective){
     for(let j=peer.hits.length-1;j>=0;j--){
      const bit=hr[0]-peer.hits[j].e.hs;
      if(bit>=0&&bit<32&&(hr[1]>>>bit&1))peer.hits.splice(j,1)
     }
    }else if(modern&&Number.isSafeInteger(packet.seen)&&packet.seen<=match.eid){
     while(peer.hits.length&&peer.hits[0].e.seq<=packet.seen)peer.hits.shift()
    }
    const late=modern&&!packet.c.length&&Array.isArray(packet.retry);
    const batch=late?[packet.retry]:packet.c.slice(-maxInflight);
    const before=peer.last;
    // The first good packet after a stall may also contain a switch or
    // skill input. The most recent trigger is still the most recent shot.
    let lastFire;
    if(interrupted&&peer.selective&&batch.length>1){
     for(let j=batch.length-1;j>=0;j--){
      if(batch[j]?.[1]==='f'){lastFire=batch[j];break}
     }
    }
    for(const cmd of batch){
     if(!Array.isArray(cmd))continue;
     const [cid,k,val,ang,pt,life,pos,age,view,playerTime]=cmd;
     if(!Number.isSafeInteger(cid)||cid<=peer.last||life!==u.life||!Number.isFinite(ang)||!Number.isFinite(pt)||Math.abs(ang)>=200000||Math.abs(pt)>=1.7)continue;
     if(age!==undefined&&(!Number.isFinite(age)||age<0))continue;
     const elapsed=(age??0)+extra;
     const resumed=peer.selective&&packet.resume===cid;
     // A later packet can contain the very same pre-gap actions. Keep the
     // cutoff in the guest's clock domain, even after the first packet.
     const old=peer.cutoff!=null&&tick!==null&&tick-(age??0)<peer.cutoff;
     const solo=interrupted&&old&&peer.selective&&batch.length===1&&packet.solo===cid;
     const followed=cmd===lastFire&&cmd!==batch.at(-1);
     const replay=late||resumed||solo||followed;
     if(replay){
      // A single new retry cannot move the muzzle, turn the shooter, rewind
      // stale opponents or grant a fresh TTL to a delayed network packet.
      if(k!=='f'||!Number.isFinite(age))continue;
      if(followed){
       if(resumed||old||elapsed>burstLimit||extra>100||cid>=packet.through)continue
      }else if(cid!==packet.through)continue;
      if(resumed&&(elapsed>resumeWindow||old))continue;
      if(late&&(age<=fireWindow||elapsed>retryWindow||extra>100))continue;
      if(solo&&(age<=burstLimit||elapsed>fireWindow||extra>100))continue;
      if(!nearbyPose(match.map,u,pos,inputWindow)||Math.hypot(pos[0]-x,pos[1]-y,pos[2]-z)>.35||
         pos[3]!==!!u.slide||Math.abs(ang-u.yaw)>.08||Math.abs(pt-u.pitch)>.06)continue
     }else if(elapsed>(packet.proto===12?ttl(k):inputWindow)||
       k==='f'&&(old||interrupted&&(cmd!==batch.at(-1)||elapsed>burstLimit)))continue;
     if(k!=='f'&&k!=='e'&&k!=='q'&&k!=='x')continue;
     atPose(u,k,val,ang,pt,solo||followed?null:pos,age,replay?undefined:view,replay?undefined:playerTime,cid);
     closeThrough(peer,cid);
     if(k!=='f'||peer.ray===cid)u.ack=cid
    }
    if(modern)closeThrough(peer,packet.through);
    const request=packet.ask;
    const update=peer.last!==before;
    let reply=false;
    if(peer.selective&&Number.isSafeInteger(request)&&request>(peer.answered||0)&&
      request<=peer.last&&peer.last-request<32&&(update||peer.t-(peer.replyAt??-Infinity)>=260)){
     // Lost return path: send the existing authoritative result sooner.
     // Never repeat a ray or prioritize the same receipt twice.
     peer.answered=request;peer.replyAt=peer.t;reply=true
    }
    if(update||reply)link?.prioritize(uid)
   }
  }else{
   if(uid!=='lead'||packet.n<=lastGuest||!packet.a?.some(r=>r[0]===myId))return;
   let flags=map===4?packet.f18??packet.f:packet.f;
   if(!Array.isArray(flags)||!(flags.length===3||map===4&&flags.length===6)||!flags.every(t=>typeof t==='boolean'))return;
   if(map===4&&flags.length===3)flags=flags.concat(false,false,false);
   const now=performance.now(),gap=now-lastLive,recovered=gap>stall;
   // The leader stamps every sample with its own monotonic clock (row
   // slot 22). Compare elapsed time only; browser time origins may differ.
   // An old, queued snapshot must not unlock the trigger after a blackout.
   const stamp=packet.a.find(r=>r[0]==='lead')?.[22];
   if(Number.isSafeInteger(stamp)&&stamp>=0){
    const offset=now-stamp;
    downOffset=Math.min(downOffset,offset);
    const age=offset-downOffset;
    if(age>stall+clockSlack)return;
    if(recovered&&age>burstLimit){
     // After switching to a genuinely slower path, require its clock to
     // make steady progress. A single queued frame can't unlock firing.
     const dt=now-syncAt;
     if(!syncAt||dt>1250){syncAt=now;syncStamp=stamp;return}
     if(dt<220||Math.abs(stamp-syncStamp-dt)>90)return
    }
   }
   syncAt=0;
   pause(now);selective=packet.hr===1;
   lastLive=now;lastGuest=packet.n;
   const fresh=!match||round!==packet.round;round=packet.round;
   if(fresh){lastEv=0;cmds=[]}
   const old=match?.units.find(u=>u.id===myId);
   m=world(map,flags);
   const [fields=[],drop=null,ts=6,fb=1]=Array.isArray(packet.ax)?packet.ax:[];
   match={zone:packet.z||0,vips:packet.v||[],units:packet.a.map(read),time:packet.t,owner:packet.o,win:packet.w,scores:packet.s,radar:packet.r,flags,map:m,backup:packet.backup,apex:!!packet.ax,fields,drop,teamSize:ts,fillBots:!!fb};
   let me=match.units.find(u=>u.id===myId);
   const same=!fresh&&old&&old.life===me.life;
   if(same){for(let k of pack)me[k]=old[k];me.footing=old.footing}
   else {cmds=[];hitTop=hitBits=0}
   if(fresh)ready();
   if(same&&Array.isArray(packet.receipts))for(const e of packet.receipts)ownHit(e,me,same);
   if(same&&Array.isArray(packet.more))for(const e of packet.more){
    if(!ownHit(e,me,same)&&e.type==='hit'&&e.from===myId&&e.seq>lastEv){lastEv=e.seq;event(e)}
   }
   for(const e of packet.e||[]){
    const own=ownHit(e,me,same);
    if(e.seq<=lastEv)continue;
    lastEv=e.seq;
    if(!fresh&&!own&&!(e.type==='hit'&&e.from===myId&&e.life!=null&&e.life!==me.life))event(e)
   }
   if(awaiting.size)resolveShots(fresh?null:me,now,!same||me.hp<=0||match.win>=0)
   // Flush a pending resume or the expiry cursor on the first fresh
   // snapshot. Don't wait for the next trigger or normal relay poll.
   if(same&&awaiting.size&&me.hp>0&&match.win<0){
    // A live downlink may keep advancing even though an uplink or just
    // the host's reply went missing. Reuse the same CID, at most once
    // per outstanding head, without raising the steady-state tick rate.
    const due=Math.max(180,network.rtt+70);
    if(recovered||selective&&now-lastNudge>=260){
     const cid=awaiting.keys().next().value,at=awaiting.get(cid);
     if(recovered||at>lastNudge&&now-at<=fireWindow&&(gap>=due||now-at>=due)){
      lastNudge=now;ask=cid;link?.prioritize()
     }
    }
   }
  }
 }
 function open(lease={}){
   link=connect(room,lead,data,accept,status,()=>lead?[...peers.keys()]:['lead'],origin,{...lease,stats:network,change,inviteKey});
   myId=link.id;lastLive=performance.now()
 }
 // Only an authenticated, successful D1 seat transfer reaches this branch.
 // Restore the latest known world without calling ready() or respawning the
 // surviving players. The former leader's slot becomes a same-team bot.
 function change({promoted,migrated,replaced,key,id,host,snapshot}){
   if(replaced){armed=false;status({replaced:true});return}
   hitTop=hitBits=resume=ask=0;lastNudge=-Infinity;network.rtt=network.loss=0;
   if(migrated){
     lastGuest=-1;downOffset=Infinity;syncAt=0;cmds=[];pausedThrough=seq;
     open({id,key,host});
     accept('lead',snapshot);
     status({migrated:true});return
   }
   if(!promoted)return;
   if(snapshot.n>lastGuest)accept('lead',snapshot);
   const now=performance.now(),seat=match.units.findIndex(u=>u.id===myId);
   const opts=match.apex?{apex:true,teamSize:match.teamSize||6,fillBots:match.fillBots!==false}:matchOpts;
   const next=new Match(m,hero,name,record,opts),[eid,pts,panes,heals]=match.backup||[];
   for(const k of ['zone','time','owner','win','scores','radar','flags'])next[k]=match[k];
   if(match.fields)next.fields=match.fields;
   if(match.drop)next.drop=match.drop;
   if(Array.isArray(pts)&&pts.length===2&&pts.every(Number.isFinite))next.pts=pts;
   if(panes&&typeof panes==='object')next.panes=panes;
   next.eid=Math.max(lastEv,Number.isSafeInteger(eid)?eid:0)+4096;
   next.vips=match.vips.map(who=>who===myId?'lead':who==='lead'?'b'+seat:who);
   for(let i=1;i<match.units.length;i++){
     const u=match.units[i];
     u.heal=Number.isFinite(heals?.[i])?heals[i]:0;
     if(i===seat){
       next.units[0]=Object.assign(u,{id:'lead'});
       next.units[i]={id:'former',team:match.units[0].team};
       next.remove('former')
     }else if(u.bot){
       Object.assign(next.units[i],u,{reroute:!u.standby})
     }else{
       next.units[i]=u;
       peers.set(u.id,{u,n:0,t:now,last:u.closed||u.ack||0,hits:[],hitSerial:0,offset:Infinity})
     }
   }
   cmds=[];awaiting.clear();reported.clear();sent.length=0;
   match=next;api.lead=lead=armed=true;
   serial=Math.max(lastGuest,snapshot.n)+4096;
   open({key});status({promoted:true})
 }
 const api={room,lead,network,get interrupted(){return !lead&&!!link&&performance.now()-lastLive>stall},get armed(){return armed||!lead},engage(){armed=true},
 restart(){
   round++;armed=true;sent.length=0;
   match=new Match(world(map),hero,name,record,matchOpts);
   for(const [id,p] of peers){
    p.u=match.join(id,p.u.hero,p.u.name);p.u.closed=p.last;p.u.fired=0;
    p.hits.length=0;p.ray=p.hitSerial=0
   }
   ready()
 },
 get match(){return match},get me(){return match?.units.find(u=>u.id===myId)},get online(){return !!link},
 start(){
  if(!remote||link)return;
  open()
 },
 command(k,v,pose,view,playerTime){
  const u=api.me;if(!u||u.hp<=0||match.win>=0)return;
  const p=pose||u,pos=[p.x,p.y,p.z,!!(p.slide??u.slide)],cid=++seq;
  if(lead){
   if(p===u)execute(u,k,v,view,playerTime,cid);
   else atPose(u,k,v,p.yaw,p.pitch,pos,0,view,playerTime,cid)
  }
  else{
   // Preserve the first six fields for hosts running the previous protocol.
   const modern=Number.isSafeInteger(u.closed),now=performance.now();
   if(k==='f'&&modern)awaiting.set(cid,now);
   cmds.push([cid,k,v,p.yaw,p.pitch,u.life,pos,now,view,playerTime]);
   if(cmds.length>(modern?maxInflight:16)){
    const i=cmds.findIndex(c=>c[1]!=='f');
    cmds.splice(Math.max(0,i),1)
   }
  }
  link?.prioritize();return cid
 },
 step(dt){
  const now=performance.now();
  if(lead){
    for(const [uid,p]of peers)if(now-p.t>15000){match.remove(uid);peers.delete(uid)}
    if(armed)match.step(dt);else {const u=api.me;u.cd=Math.max(0,u.cd-dt);u.guard=Math.max(0,u.guard-dt)}
  }else if(match){
    for(let u of match.units)u.shoot=Math.max(0,u.shoot-dt);
    if(awaiting.size&&now>=nextReport&&now-awaiting.values().next().value>3500){
     resolveShots(null,now);nextReport=now+100
    }
    if(now-lastLive>6500)status({lost:true})
  }
  link?.pump(now)
 },
 stop(){link?.stop();link=null}};
 return api
}
