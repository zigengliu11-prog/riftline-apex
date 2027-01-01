export const playlists=[
 {title:'机动据点',ids:[4,0,1,2],short:'占领 B 点持续得分　/　击倒 +3　/　操作机关可刷新战技',desc:'抢占 B 点。人在圈内才有分数，真人的占领权重是电脑队员的两倍。'},
 {title:'情报截流',ids:[3,5,6,7],short:'击倒夺取情报　/　在 B 点自动上传　/　每份 +5',desc:'击倒可夺取对方携带的情报，再获得一份。带到 B 点自动上传，或抢先启动任一机关远程上传。'},
 {title:'跃迁前线',ids:[8,9,10,11],short:'每 32 秒切换据点　/　占领持续得分　/　击倒 +1',desc:'争夺区在 B、C、A 三处轮换。提前 8 秒预告，利用钩爪和捷径抢先抵达下个据点。'},
 {title:'王牌猎杀',ids:[12,13,14,15],short:'掩护己方王牌　/　击倒敌方王牌 +12　/　其余 +3',desc:'双方表现最好的存活战员会成为王牌，持续暴露位置。击倒对方王牌可为全队立即刷新战技。'}
];
export const variant=id=>id===4?0:id===3?1:Math.floor(id/4);
export const tags=['B','C','A'];
export function target(ms){return ms.zone?ms.map.zones[ms.zone-1]:ms.map.goal}
export function nextZone(ms){return ms.zone===2?ms.map.goal:ms.map.zones[ms.zone]}
export function mark(ms,side){return ms.units.find(u=>u.id===ms.vips?.[side])}
export function follow(ms,team){
 if(ms.map.rule===3){
   const v=mark(ms,1-team);
   if(v&&v.hp>0)return [v.x,v.z]
 }
 return target(ms)
}
export function ruleScore(ms,killer,fallen){
 let points=3,loot=0,royal=false;
 if(ms.map.rule===1){
   loot=1+fallen.chips;fallen.chips=0;killer.chips+=loot;points=0
 }else if(ms.map.rule===2)points=1;
 else if(ms.map.rule===3&&ms.vips[fallen.team]===fallen.id){
   points=12;royal=true;
   for(const u of ms.units)if(u.team===killer.team)u.cd=0;
 }
 ms.scores[killer.team]+=points;
 return {points,loot,royal}
}
export function upload(ms,u){
 if(!u?.chips||!u.hp)return;
 const value=u.chips*5;ms.scores[u.team]+=value;u.chips=0;
 ms.emit('bank',{from:u.id,value})
}
export function leaders(ms){
 for(let i=0;i<2;i++){
  let best=null;
  for(const u of ms.units)if(u.team===i&&u.hp>0&&(!best||u.k>best.k||u.k===best.k&&best.bot&&!u.bot))best=u;
  ms.vips[i]=best?.id??''
 }
}
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const guides=new WeakMap();

// Join two clear approaches to an existing, collision-checked path. This also
// works in reverse, so a hunter can cross the map without a full grid search.
function join(nav,from,to,guide){
 let entry=-1,exit=-1,d1=Infinity,d2=Infinity;
 for(let i=0;i<guide.length;i++){
   const p=guide[i],a=distance(p,from),b=distance(p,to);
   if(a<d1&&nav.clear(from,p)){entry=i;d1=a}
   if(b<d2&&nav.clear(p,to)){exit=i;d2=b}
 }
 if(entry<0||exit<0)return;
 const via=entry>exit?guide.slice(exit,entry+1).reverse():guide.slice(entry,exit+1);
 while(via.length>1&&nav.clear(from,via[1]))via.shift();
 while(via.length>1&&nav.clear(via.at(-2),to))via.pop();
 const route=[from,...via,to];
 let len=0;
 for(let i=1;i<route.length;i++)len+=distance(route[i-1],route[i]);
 return {route,len,time:len/8}
}

function diversion(ms,from,to){
 const m=ms.map,nav=m.nav;
 if(nav.clear(from,to)){
   const len=distance(from,to);
   return {route:[from,to],len,time:len/8}
 }
 // Keep prior diversions inside this round and invalidate on a terrain change.
 let cache=guides.get(ms);
 if(cache?.map!==m){
   const spine=[...m.paths[0].route,...m.paths[1].route.slice(0,-1).reverse()];
   cache={map:m,paths:[spine]};
   guides.set(ms,cache)
 }
 const {paths}=cache;
 const direct=distance(from,to);
 for(const path of paths){
   const r=join(nav,from,to,path);
   if(r&&r.len<direct*1.55+8)return r
 }
 const route=nav.path(from,to);
 if(route){
   if(paths.length>=6)paths.splice(1,1);
   paths.push(route.route)
 }
 return route
}

// A human on a roof, railing or raised walkway may have no walkable ground
// directly below them. Approach a nearby free grid sample instead.
function approach(nav,u){
 const x=Math.round(u.x*2)*.5,z=Math.round(u.z*2)*.5;
 if(nav.free([x,z]))return [x,z];
 for(const r of [.5,1.5,3,5,8,12,18])for(let i=0;i<8;i++){
   const p=[x+Math.round(2*r*Math.cos(i*Math.PI/4))*.5,z+Math.round(2*r*Math.sin(i*Math.PI/4))*.5];
   if(nav.free(p))return p
 }
}
function planHunt(ms){
 // One escort per side if there are enough bots. The rest hunt, including
 // the ace if it is a bot. Rotate assignments when either ace changes.
 const guards=[null,null],counts=[0,0];
 for(const u of ms.units)if(u.bot&&u.hp>0){
   counts[u.team]++;
   if(u.id!==ms.vips[u.team])guards[u.team]=u
 }
 for(const u of ms.units)if(u.bot&&u.hp>0){
   u.escort=counts[u.team]>=2&&guards[u.team]===u&&!!ms.vips[u.team];
   const v=mark(ms,u.escort?u.team:1-u.team);
   if(!v)continue;
   const changed=v.id!==u.followId||v.life!==u.followLife;
   if(!changed&&ms.time<u.planAt)continue;
   const near=Math.hypot(v.x-u.x,v.z-u.z)<28;
   if(changed||Math.hypot(v.x-u.goalX,v.z-u.goalZ)>(near?2.5:7)){
     u.reroute=true
   }
 }
}
export function order(ms){
 const m=ms.map;
 if(m.rule===2){
   const zone=Math.floor(ms.time/32)%3;
   if(zone!==ms.zone){
     ms.zone=zone;ms.pts.fill(0);
     ms.emit('shift',{zone});
     for(const u of ms.units)if(u.bot)u.reroute=true
   }
   // Send just one scout per side once the next capture point is announced.
   const preposition=ms.time%32>=24;
   for(const u of ms.units)if(u.bot&&(u.id==='b1'||u.id==='b2')&&u.scout!==preposition){
     u.scout=preposition;u.reroute=true
   }
 }
 if(m.rule===3&&ms.time>=ms.nextHunt){
   ms.nextHunt=ms.time+.18;
   planHunt(ms)
 }
 // Do at most one replan per tick; never change the actual position here.
 const bot=ms.units.find(u=>u.bot&&u.hp>0&&u.reroute&&!u.overwatch);
 if(!bot)return;
 bot.reroute=false;
 let goal=bot.scout?nextZone(ms):target(ms);
 if(m.rule===3){
   const ace=mark(ms,bot.escort?bot.team:1-bot.team);
   if(!ace?.hp)return;
   bot.followId=ace.id;bot.followLife=ace.life;
   bot.goalX=ace.x;bot.goalZ=ace.z;
   bot.planAt=ms.time+(Math.hypot(ace.x-bot.x,ace.z-bot.z)<28 ? .65 : 1.85);
   goal=approach(m.nav,ace);
 }
 const from=[bot.x,bot.z];
 const route=goal&&(m.rule>=2?diversion(ms,from,goal):m.nav.path(from,goal));
 if(route?.route.length>1){bot.route=route;bot.steps=0;bot.side=0}
 else if(m.rule===3){
   bot.goalX=Infinity;
   bot.planAt=ms.time+2.5
 }
}
