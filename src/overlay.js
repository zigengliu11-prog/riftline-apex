import * as T from 'three';
import {follow,tags,nextZone,playlists} from './rules.js';
import {profiles,visible} from './match.js';
const {floor,min,max,cos,sin,ceil,hypot}=Math;
export const aqua='#76f4ff',red='#ff7662',white='#f3fcff',gold='#ffd36e';
export function sketch(c,m,w,h,detail=0){
 c.save();const s=min(w/m.w,h/m.d);c.translate((w-m.w*s)/2,(h-m.d*s)/2);c.scale(s,s);
 c.fillStyle='#162a36';c.fillRect(0,0,m.w,m.d);
 for(let a of m.tiles){
 c.fillStyle=({room:'#2b424e',road:'#46636d',paint:'#344d60',stripe:'#758493',zone:'#336762',track:'#daa455',void:'#121e2a'})[a.kind]||'#324351';
 c.fillRect(a.x-a.w/2,a.z-a.d/2,a.w,a.d)
 }
 for(const a of m.boxes)if(a.y<1.8){
  c.fillStyle=a.kind==='door'||a.kind==='break'||a.kind==='glass'?gold:a.kind==='block'?'#5d7587':a.h>2?'#a6bac6':'#627e8d';
  c.fillRect(a.x-a.w/2,a.z-a.d/2,max(1/s,a.w),max(1/s,a.d))
 }
 if(detail)for(let j=0;j<2;j++){
  const points=m.paths[j].route;
  c.strokeStyle=j?red:aqua;c.lineWidth=1.9/s;c.setLineDash([5/s,3/s]);c.beginPath();
  for(let [x,z] of points)c.lineTo(x,z);c.stroke();
  const p=points[0];c.fillStyle=c.strokeStyle;c.beginPath();c.arc(...p,3.6/s,0,7);c.fill()
 }
 c.fillStyle=aqua;c.translate(...m.goal);c.rotate(Math.PI/4);c.fillRect(-4/s,-4/s,8/s,8/s);c.restore()
}
export function overlay(el){
 const shade=document.createElement('canvas');shade.width=shade.height=256;
 const paint=shade.getContext('2d'),edge=paint.createRadialGradient(128,128,40,128,128,147);
 edge.addColorStop(0,'#e51c0400');edge.addColorStop(1,'#e51c04ff');paint.fillStyle=edge;paint.fillRect(0,0,256,256);
 const c=el.getContext('2d');let w,h,scale=1,m=null,base=document.createElement('canvas'),vision=new Map(),nextVision=0;
 const v=new T.Vector3(),q=new T.Vector3();
 function size(){
  const d=Math.min(1.5,devicePixelRatio||1);scale=Math.min(1.6,Math.max(.72,Math.min(innerWidth/1260,innerHeight/700)));w=innerWidth/scale;h=innerHeight/scale;
  el.width=innerWidth*d;el.height=innerHeight*d;c.setTransform(d*scale,0,0,d*scale,0,0);c.lineJoin='round'
 }
 window.addEventListener('resize',size);size();
 function rect(x,y,w,h,co){c.fillStyle=co;c.fillRect(x,y,w,h)}
 function line(x,y,u,v,col,n=1.6){c.strokeStyle=col;c.lineWidth=n;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()}
 function text(t,x,y,s=16,col=white,a='center',stroke=true){
  c.font='800 '+s+'px "Segoe UI", "Microsoft YaHei", sans-serif';c.textAlign=a;c.textBaseline='middle';
  if(stroke){c.strokeStyle='#081724bd';c.lineWidth=2.6;c.strokeText(t,x,y)}
  c.fillStyle=col;c.fillText(t,x,y)
 }
 function tag(x,y,t,col,s=15){
   c.save();c.translate(x,y);c.rotate(Math.PI/4);rect(-s/2,-s/2,s,s,'#081622de');c.lineWidth=2;c.strokeStyle=col;c.strokeRect(-s/2,-s/2,s,s);c.restore();text(t,x,y,13,col)
 }
 const symbols=[
  'M-10 -9 L-2 0 L-10 9 M2 -9 L10 0 L2 9',
  'M0 -12 L10 -8 V-1 Q10 7 0 12 Q-10 7 -10 -1 V-8Z M0 -6V5',
  'M-13 0 Q0 -18 13 0 Q0 18 -13 0Z M4 0 A4 4 0 1 1 -4 0 A4 4 0 1 1 4 0',
  'M-4 -11H4V-4H11V4H4V11H-4V4H-11V-4H-4Z',
  'M-13 7L-6 1L-10 -8L-1 -4L4 -13L6 -3L12 -4L8 4L12 11L2 8L-2 12L-4 6Z',
  'M0 -12 A12 12 0 1 1 -0.1 -12 M0 -5 A5 5 0 1 0 0.1 -5',
  'M-12 6 L-3 -10 L0 -4 L3 -10 L12 6 M-5 9 L0 1 L5 9',
  'M2 -12 L-8 1 H1 L-3 12 L9 -2 H0 Z',
  'M-9 -7 L0 -12 L9 -7 V7 L0 12 L-9 7 Z M0 -6 L5 0 L0 6 L-5 0 Z',
  'M-11 -4 L0 -13 L11 -4 L7 11 H-7 Z M-5 -1 H5 M0 -6 V6',
  'M-10 10L5 -5L0 -10L11 -11L10 0L5 -5 M-9 1L-1 9 M-12 5L-5 12',
  'M-10 -5V-10H-5 M5 -10H10V-5 M10 5V10H5 M-5 10H-10V5 M0 -5L5 0L0 5L-5 0Z',
  'M0 -13 L3.6 -4 L13 -4 L5.4 2 L8.4 11.5 L0 5.8 L-8.4 11.5 L-5.4 2 L-13 -4 L-3.6 -4 Z'
 ].map(t=>new Path2D(t));
 const evoPalette=['#dce9f6','#38c9ff','#bf75ff','#ff385c'],evoNames=['白甲 LV1','蓝甲 LV2','紫甲 LV3','红甲神话'];
 const evoReq=[150,350,650];
 const edgeFade=document.createElement('canvas');edgeFade.width=1;edgeFade.height=256;
 const gs=edgeFade.getContext('2d'),gradient=gs.createLinearGradient(0,0,0,256);
 gradient.addColorStop(0,'rgba(4,16,39,.38)');gradient.addColorStop(.11,'rgba(4,16,39,0)');
 gradient.addColorStop(.79,'rgba(4,16,39,0)');gradient.addColorStop(1,'rgba(5,13,32,.56)');
 gs.fillStyle=gradient;gs.fillRect(0,0,1,256);
 function italic(t,x,y,s,col=white,align='left'){
   c.save();c.translate(x,y);c.transform(1,0,-.18,1,0,0);
   c.font='900 '+s+'px "Segoe UI Black", "Arial Black", sans-serif';c.textAlign=align;c.textBaseline='middle';
   c.fillStyle='#0d1a2cc0';c.fillText(t,1,2);c.fillStyle=col;c.fillText(t,0,0);c.restore()
 }
 function slat(x,y,width,height,color){
   c.save();c.translate(x,y);c.transform(1,0,-.25,1,0,0);rect(0,0,width,height,color);c.restore()
 }
 function medallion(x,y,i,co,cool,key,caption){
   c.save();c.translate(x,y);c.lineCap='round';c.lineJoin='round';
   c.beginPath();c.arc(0,0,24,0,Math.PI*2);c.fillStyle='#0a2033e8';c.fill();
   c.lineWidth=5;c.strokeStyle='#0a122659';c.stroke();
   c.lineWidth=2.5;c.strokeStyle=co;c.stroke();
   if(cool<=0){c.lineWidth=2.7;c.strokeStyle=co;c.stroke(symbols[i]||symbols[0])}
   else text(ceil(cool)+' s',0,0,14,co);
   c.restore();
   text(key+'  '+caption,x,y+38,12)
 }
 function ultMedallion(x,y,pct,activeLeft,accent,caption){
   const ready=pct>=100,live=activeLeft>0;
   const co=live?'#59ffba':ready?gold:accent;
   c.save();c.translate(x,y);c.lineCap='round';c.lineJoin='round';
   c.beginPath();c.arc(0,0,29,0,Math.PI*2);c.fillStyle=ready?'#231b08eb':'#091d2feb';c.fill();
   c.lineWidth=5.5;c.strokeStyle='#152b3f99';c.stroke();
   c.beginPath();c.arc(0,0,29,-Math.PI/2,-Math.PI/2+Math.PI*2*min(1,max(0,live?activeLeft/9:pct/100)));
   c.lineWidth=3.6;c.strokeStyle=co;c.stroke();
   if(ready||live){
    c.lineWidth=2.6;c.strokeStyle=co;c.stroke(symbols[12]);
   }else text(floor(pct)+'%',0,1,14,white);
   c.restore();
   text('X  '+(live?'超载 '+ceil(activeLeft)+'s':ready?caption+' · 就绪':caption),x,y+42,12,ready||live?co:white)
 }
 function draw(g){
  const {me,ms,walk,ads}=g,p=walk.player,U=g.people||ms.units,cam=walk.camera,X=w*.5,Y=h*.5;
  c.clearRect(0,0,w,h);c.drawImage(edgeFade,0,0,w,h);
  if(m!==ms.map){
   m=ms.map;base.width=m.w*3;base.height=m.d*3;sketch(base.getContext('2d'),m,base.width,base.height);nextVision=0;vision.clear()
  }
  const blue=me.team===0,c1=blue?aqua:red,c2=blue?red:aqua;
  const dist=(x,z)=>Math.hypot(x-p.x,z-p.z);
  function project(x,y,z){
    q.set(x-cam.position.x,y-cam.position.y,z-cam.position.z);v.set(x,y,z).project(cam);
    return v.z<1&&v.z> -1&&Math.abs(v.x)<1&&Math.abs(v.y)<1?[X+X*v.x,Y-Y*v.y]:null
  }
  const rule=m.rule,ace=rule===3&&U.find(u=>u.id===ms.vips?.[1-me.team]&&u.hp>0&&!u.standby);
  const goal=ace?[ace.x,ace.z]:follow(ms,me.team),label=rule===3?'★':tags[ms.zone],ttl=32-ms.time%32;
  const tgt=rule===3&&!ace?null:project(goal[0],ace?ace.y+3.45:3,goal[1]),tc=rule===3?c2:rule===1&&me.chips?gold:ms.owner<0?white:ms.owner?red:aqua;
  if(rule===2&&ttl<8){
   const [nx,nz]=nextZone(ms),pos=project(nx,3,nz);
   if(pos){tag(...pos,tags[(ms.zone+1)%3],gold,21);text('下个据点',pos[0],pos[1]+23,14,gold)}
  }
  const center=hypot(goal[0]-p.x,goal[1]-p.z);
  if(tgt&&center>6){
   if(hypot(tgt[0]-X,tgt[1]-Y)<75)tgt[1]=Y-76;const [x,y]=tgt;
   tag(x,y,label,tc,23);text(round(center)+' m',x,y+30,14)
  }
  if(ms.apex&&ms.drop){
   const dp=ms.drop,dd=dist(dp.x,dp.z),dpos=project(dp.x,(dp.y||0)+2.9,dp.z);
   if(dpos&&dd>4.5){
    let [dx,dy]=dpos;if(hypot(dx-X,dy-Y)<62)dy=Y-88;
    tag(dx,dy,'空',gold,21);
    text((dp.open?'裂境空投 ':'空投降落 '+ceil(dp.eta)+'s ')+round(dd)+' m',dx,dy+25,13,gold)
   }
  }
  let prev=[];
  for(let i=0;i<m.actions.length;i++)if(!m.flags[i]){
    let [x,z]=g.closest(i),d=dist(x,z);
    if(d>52||ads||d<4.7)continue;
    const loc=project(x,2.55,z);if(loc){
      let [sx,sy]=loc;if(hypot(sx-X,sy-Y)<52)sy=Y-52;
      if(tgt&&hypot(sx-tgt[0],sy-tgt[1])<65)continue;
      if(prev.some(a=>hypot(a[0]-sx,a[1]-sy)<60))continue;prev.push([sx,sy]);tag(sx,sy,i+1,gold,17);
      if(d<26)text(m.actions[i].label,sx,sy+23,13,gold)
    }
  }
  if(ms.time>nextVision||ms.time<nextVision-1){
   nextVision=ms.time+.115;
   for(const u of U)if(u!==me&&!u.standby&&u.team!==me.team)vision.set(u.id,visible(m,me,u))
  }
  for(const u of U){
   if(u===me||u.hp<=0||u.standby)continue;
   const ally=u.team===me.team,d=dist(u.x,u.z);
   if(!ally&&ms.vips?.[u.team]!==u.id&&!((vision.get(u.id)&&d<56)||(ms.radar[me.team]>0&&d<85)))continue;
   const loc=project(u.x,u.y+(u.slide?1.45:2.17),u.z);if(!loc)continue;
   const [x,y]=loc;
   if(ally){
    if(d>75)continue;line(x-6,y-3,x,y+2,c1,3);line(x,y+2,x+6,y-3,c1,3);
    if(rule===3&&ms.vips?.[me.team]===u.id)text('★ 保护王牌',x,y-15,13,c1);
    else if(!u.bot&&d<35)text(u.name,x,y-14,13)
   }else{
    c.beginPath();c.moveTo(x-5,y-4);c.lineTo(x+5,y-4);c.lineTo(x,y+2);c.fillStyle=c2;c.fill();
    if(u.hp<100||(u.shieldMax>0&&u.shield<u.shieldMax)||d<26){
     if(u.shieldMax>0){
      const scCol=evoPalette[min(3,u.evoTier|0)]||aqua;
      rect(x-19,y-15,38,3.5,'#071521cc');rect(x-18,y-14,36*min(1,(u.shield||0)/u.shieldMax),1.8,scCol);
     }
     rect(x-19,y-10,38,4,'#071521cc');rect(x-18,y-9,36*u.hp/100,2,u.guard>0?aqua:c2)
    }
   }
   if(rule===1&&u.chips>0&&d<44&&!ads)text('情报 ×'+u.chips,x,y-(ally&&!u.bot&&d<35?31:19),12,gold)
  }
  if(g.hurt>0||me.hp<26){c.globalAlpha=min(.86,max(g.hurt*2,0)+(me.hp<26?.23:0));c.drawImage(shade,0,0,w,h);c.globalAlpha=1}
  const mini=g.large,sw=mini?min(w*.86,h*1.45,(h-120)*m.w/m.d):166,sh=mini?sw*m.d/m.w:m.id===4?84:127 ;
  const x=mini?X-sw*.5:22,y=mini?Y-sh*.5:59,sc=mini?sw/m.w:1.39;
  if(mini)rect(0,0,w,h,'#04121bd4');
  c.save();rect(x-2,y-2,sw+4,sh+4,'#bedbe854');rect(x,y,sw,sh,'#04152386');// Crop the radar at source. Avoid a clipped, rotating stroke on the accelerated HUD.
  const sx=mini?0:p.x*sc-sw/2,sy=mini?0:(m.id===4?29:p.z)*sc-sh/2;
  c.translate(x-sx,y-sy);
  const inMap=(x,z,pad=5)=>mini||x*sc>sx+pad&&x*sc<sx+sw-pad&&z*sc>sy+pad&&z*sc<sy+sh-pad;
  c.globalAlpha=mini?1:.77;
  c.drawImage(base,sx*3/sc,sy*3/sc,sw*3/sc,sh*3/sc,sx,sy,sw,sh);
  c.globalAlpha=1;
  if(mini){
    for(let j=0;j<2;j++){
     c.strokeStyle=j?red:aqua;c.lineWidth=2.3;c.setLineDash([6,5]);c.beginPath();
     for(let pt of m.paths[j].route)c.lineTo(pt[0]*sc,pt[1]*sc);c.stroke();c.setLineDash([])
    }
    for(let t of m.points)text(t.text,t.x*sc,t.z*sc,15)
  }
  if(ms.apex&&m.pads)for(const pd of m.pads)if(inMap(pd.x,pd.z,3)){
    c.fillStyle='#28f7b2';c.beginPath();c.arc(pd.x*sc,pd.z*sc,mini?4.2:2.4,0,7);c.fill();
    if(mini)text('跳板',pd.x*sc,pd.z*sc-12,11,'#28f7b2')
  }
  if(ms.apex&&ms.drop&&inMap(ms.drop.x,ms.drop.z,8)){
    tag(ms.drop.x*sc,ms.drop.z*sc,'空',gold,mini?22:13);
    if(mini)text(ms.drop.open?'裂境空投已降落':'空投降落中',ms.drop.x*sc,ms.drop.z*sc+20,12,gold)
  }
  for(let i=0;i<m.actions.length;i++)if(!m.flags[i])for(const [a,b] of m.triggers[i]){
    if(mini){
      // The route selector is inside B. Keep its legend clear of the flag.
      const offset=m.id===4&&i===5?40:0;
      if(offset)line(a*sc+14,b*sc+1,a*sc+31,b*sc+1,gold,1.4);
      tag(a*sc+offset,b*sc,i+1,gold,22);
      text(m.actions[i].label,a*sc+offset,b*sc+(m.id===4&&i===4?-24:24),13,gold)
    }
    else if(inMap(a,b,2))rect(a*sc-2,b*sc-2,4,4,gold)
  }
  if(rule!==3&&inMap(...goal,12))tag(goal[0]*sc,goal[1]*sc,label,tc,mini?25:15);
  if(rule===2&&ttl<8){
    let [nx,nz]=nextZone(ms);if(inMap(nx,nz,12))tag(nx*sc,nz*sc,tags[(ms.zone+1)%3],gold,mini?22:14)
  }
  if(rule===3)for(const t of U)if(t.hp>0&&!t.standby&&t.id===ms.vips[t.team]&&inMap(t.x,t.z,12))tag(t.x*sc,t.z*sc,'★',t.team?red:aqua,mini?22:14);
  for(let u of U)if(u!==me&&u.hp>0&&!u.standby&&inMap(u.x,u.z,3)&&(u.team===me.team||ms.radar[me.team]>0||u.shoot&&dist(u.x,u.z)<45)){
    c.fillStyle=u.team?red:aqua;c.beginPath();c.arc(u.x*sc,u.z*sc,mini?4:2.7,0,7);c.fill()
  }
  c.translate(p.x*sc,p.z*sc);c.rotate(p.yaw);c.beginPath();c.moveTo(0,-9);c.lineTo(6,7);c.lineTo(0,4);c.lineTo(-6,7);c.closePath();c.strokeStyle='#09161f';c.lineWidth=2;c.stroke();c.fillStyle='white';c.fill();c.restore();
  if(mini){
    text(m.name+'    '+m.w+' × '+m.d+' 米',X,y-33,24);
    text(playlists[rule].short+'    ·    M 收起',X,y+sh+33,16);
    if(m.id===4&&y>97){
      const labels=[m.flags[4]?'货运平台已展开':'货运车钩锁定',m.flags[0]?'跳板已展开':'跳板收起',m.flags[5]?'支线已接通':'主线行驶',m.flags[3]?'尾桥已断':'尾桥畅通'];
      text(labels.join('     /     '),X,y+sh+65,14,aqua)
    }
    return
  }
  text('ESC   暂停',23,23,13,white,'left');text((g.fps||'—')+' FPS',179,23,13,'#90ffd4','right');
  const sqSize=ms.teamSize||6;
  text(m.name+'  ·  '+sqSize+'v'+sqSize+' '+playlists[rule].title,23,44,12,white,'left');
  if(g.online)text(g.net,23,59+sh+16,12,g.netColor,'left');
  if(g.online&&g.diag)text(g.diag,23,59+sh+34,11,g.netColor,'left');
  if(m.id===4&&g.portal>=7&&g.portal<21&&!ads){
    const dark=g.portal>=12,seconds=ceil((dark?21:12)-g.portal);
    slat(X-68,83,136,20,'#071421ba');
    text((dark?'出隧道':'前方隧道')+'   '+seconds+' s',X,93,12,dark?aqua:gold)
  }
  if(g.isNew&&!ads&&me.hp>0){
    // Brief key feedback under the radar makes diagonals visible at spawn.
    const cy=59+sh+(g.online?g.diag?59:42:21);
    for(let i=0;i<4;i++){
      const down=walk.held('Key'+'WASD'[i]),cx=41+42*i;
      slat(cx-16,cy-10,36,21,down?aqua:'#081828bb');
      text(i===2?walk.backKey:'WASD'[i],cx,cy,12,down?'#05202b':white,'center',false)
    }
  }
  for(let j=0;j<2;j++){
    const co=j?red:aqua,d=j?1:-1;
    for(let b=0;b<12;b++){
      c.globalAlpha=(1-b/12)*.9;rect(X+d*(87+b*11),30,d*11,2.25,co)
    }
    c.globalAlpha=1;
    rect(X+d*87,29,d*min(132,18+ms.scores[j]*1.14),4,co);
    text(ms.scores[j],X+d*56,30,29,co)
  }
  tag(X,31,label,tc,29);
  const s=max(0,ceil(240-ms.time));
  const job=rule===1?(me.chips?'上传可得 '+me.chips*5+' 分':'击倒夺情报'):rule===3?(!ace?'等待对方复活':ms.vips[me.team]===me.id?'你是王牌':'追击 '+(ace.name||'王牌').slice(0,6)):(ms.owner<0?'争夺中':ms.owner===me.team?'我方占领':'敌方占领');
  const info=floor(s/60)+':'+String(s%60).padStart(2,0)+'     '+job+(rule===3&&!ace?'':'     '+round(center)+' m')+(rule===2?'    '+ceil(ttl)+'s → '+tags[(ms.zone+1)%3]:'');
  const tw=rule===2?228:rule===3?235:rule===1?211:164;
  slat(X-tw/2+3,56,tw,21,'#071421a8');text(info,X,66,13,white);
  text('击倒 '+me.k+'    /    阵亡 '+me.d,w-25,25,14,white,'right');
  g.feed.filter(f=>f.end>performance.now()).slice(-4).forEach((a,i)=>text(a.t,w-25,52+i*21,14,a.c,'right'));
  const hp=max(0,me.hp),spec=profiles[me.hero]||profiles[0],hc=hp<31?red:me.guard>0?'#59adff':c1;
  const shVal=max(0,me.shield||0),shMax=me.shieldMax||0,tier=min(3,me.evoTier|0),shCol=evoPalette[tier];
  if(ms.apex&&shMax>0){
    const nextNeed=tier<3?max(0,ceil(evoReq[tier]-(me.evoDmg||0))):0;
    text(spec[0]+'  ·  '+evoNames[tier]+(tier<3?'  (进化差 '+nextNeed+')':'  ·  满阶')+(me.arc>0?'  ⚡电弧弹':''),29,h-104,12,shCol,'left');
    italic(ceil(hp+shVal),24,h-58,38,hp<31&&shVal<=0?red:shVal>0?shCol:white);
    const cells=max(2,round(shMax/25)),cellW=(170-(cells-1)*3)/cells;
    for(let j=0;j<cells;j++){
      const fill=min(1,max(0,(shVal-j*25)/25));
      slat(122+j*(cellW+3),h-81,cellW,11,'#091728e6');
      if(fill>0)slat(122+j*(cellW+3),h-81,cellW*fill,11,shCol);
    }
    slat(117,h-63,170,13,'#0c182ce0');slat(119,h-61,166*hp/100,9,hc);
    slat(113,h-45,170,7,'#0c182ce0');
    const evoPct=tier>=3?1:min(1,((me.evoDmg||0)-(tier?evoReq[tier-1]:0))/(evoReq[tier]-(tier?evoReq[tier-1]:0)));
    slat(114,h-44,168*evoPct,5,shCol);
  }else{
    text(spec[0]+'    /    '+me.name,31,h-90,13,white,'left');
    italic(ceil(hp),26,h-54,40,hp<31?red:white);
    slat(119,h-71,170,15,'#0c182ce0');slat(121,h-69,166*hp/100,11,hc);
    slat(114,h-52,170,12,'#0c182ce0');
    for(let j=0;j<5;j++)slat(116+33.6*j,h-50,31,8,me.guard>0?aqua:j<ceil(hp/20)?white:'#597187');
  }
  text(spec[2],w-32,h-90,13,me.arc>0?aqua:white,'right');
  italic(g.ammo,w-105,h-54,41,g.ammo<6?gold:white,'right');
  italic(g.reload?'换弹中':'/  '+spec[3]*5,w-33,h-51,21,white,'right');
  const rounds=min(32,spec[3]);
  for(let j=0;j<rounds;j++)slat(w-182+150*j/rounds,h-27,150/rounds-1.5,5,j<Math.ceil(g.ammo*rounds/spec[3])?(me.arc>0?aqua:white):'#081829bb');
  if(g.reload)slat(w-182,h-27,150*g.reload,5,gold);
  const act=g.near(),nearDrop=ms.apex&&ms.drop?.open&&dist(ms.drop.x,ms.drop.z)<5.1&&Math.abs(p.y-(ms.drop.y||0))<3.2;
  if(ms.apex){
    medallion(X-132,h-74,10,g.hook>0?'#afc7df':aqua,g.hook,walk.hookKey,'钩爪');
    medallion(X-46,h-74,me.hero,me.cd>0?'#afc7df':spec[9]||aqua,me.cd,'Q',spec[1]);
    ultMedallion(X+46,h-76,me.ult||0,me.ultOn||0,spec[9]||gold,spec[10]||'终极技');
    medallion(X+134,h-74,11,nearDrop||act>=0?gold:aqua,0,'E',nearDrop?'空投':'交互');
  }else{
    medallion(X-94,h-74,10,g.hook>0?'#afc7df':aqua,g.hook,walk.hookKey,'钩爪');
    medallion(X,h-74,me.hero,me.cd>0?'#afc7df':aqua,me.cd,'Q',spec[1]);
    medallion(X+94,h-74,11,act>=0?gold:aqua,0,'E','交互');
  }
  if(me.hp>0){
    const recover= Math.max(Math.min(1,Math.max(0,(-p.y-.1)/2.8)),Math.min(1,p.returnTime/.27));
    if(recover>0){
      c.globalAlpha=recover;rect(0,0,w,h,'#091624');text('安全索回收　·　返回车顶或车厢',X,Y,18,aqua);c.globalAlpha=1;return
    }
    if(walk.climbable&&!ads)text('按住 W 攀上车顶',X,Y+74,15,aqua);
    else if(nearDrop&&!ads){
      slat(X-152,Y+61,304,34,'#1a1406db');
      text('[ E ]  夺取裂境空投　·　全队进化护甲 +12 分',X,Y+78,16,gold);
    }
    else if(act>=0&&!ads){
      const a=m.actions[act],bonus=rule===1&&me.chips?'    /    同时上传 +'+me.chips*5:'';
      if(m.id===4)slat(X-142,Y+61,284,h>555?55:33,'#071421bc');
      text('[ E ]  '+a.label+bonus,X,Y+78,18,gold);
      if(a.note&&h>555)text(m.id===4&&act>=2?['也可疾跑正面撞碎玻璃','射击桥头爆破箱也能切断追兵','解锁后展开货运联接平台','列车转入支线并打开指挥车直通桥'][act-2]:a.note,X,Y+102,13,white)
    }
    else if(g.wait&&!ads)text('等待好友加入后自动开战   ·   回车可提前开始',X,h-128,14,gold);
    else if(g.isNew&&!ads)text(rule===0?'守住 B 点   ·   '+walk.hookKey+' 钩爪   ·   Q 战技   ·   X 终极绝招   ·   C 滑铲':playlists[rule].short,X,h-128,14);
    let ability=walk.mantling?'翻越中':walk.climbing?'攀爬中    /    空格蹬离':me.ultOn>0?(spec[10]||'终极超载')+' '+ceil(me.ultOn)+'s':me.inv>0&&me.hero===5?'虚空潜行 '+me.inv.toFixed(1)+'s':me.guard>0?'偏转护盾 '+ceil(me.guard)+'s':ms.radar[me.team]>0?'脉冲侦察 '+ceil(ms.radar[me.team])+'s':walk.hooked?'摆荡中    /    '+walk.hookKey+' 松绳':walk.runningWall?'沿墙疾行':walk.sliding?'滑铲':'';
    if(ability)text(ability,X,h-149,15,c1);
    if(!ads){
      const e=5+min(7,walk.speed*.4)+(me.hero===4?9:0)+(g.bloom||0);
      for(let a=0;a<6.28;a+=Math.PI/2)for(const [col,b] of [['#162635',3.6],[me.arc>0?aqua:white,1.9]])line(X+cos(a)*e,Y+sin(a)*e,X+cos(a)*(e+7),Y+sin(a)*(e+7),col,b);
      rect(X-1,Y-1,2,2,me.arc>0?aqua:white)
    }
    if(g.reload){
      rect(X-33,Y+30,66,3,'#081624bc');rect(X-33,Y+30,66*g.reload,3,g.ammo?white:gold)
    }
    if(g.interrupted){
      slat(X-129,Y+48,258,29,'#081119ec');
      text('网络中断，恢复连接后可开火',X,Y+62,15,gold)
    }
    if(g.crackFlash>0){
      c.save();c.beginPath();c.arc(X,Y,18+(1-g.crackFlash/.35)*22,0,Math.PI*2);
      c.strokeStyle='#ff4df0';c.lineWidth=2.4;c.globalAlpha=min(1,g.crackFlash*3);c.stroke();c.restore();
      text('⚡ 碎甲!',X,Y-52,15,'#ff66f5');
    }
    if(g.contact>0&&!(g.hit>0)){
      // Thin open brackets are a local intersection cue. The gold cross
      // and damage number below always originate on the host.
      const d=14+g.contact*27;
      for(const sign of [-1,1])for(const y of [-1,1])
        line(X+sign*d,Y,X+sign*(d+4),Y+y*5,aqua,1.7)
    }
    if(g.hit>0){
      const ink=g.fatal?red:g.blocked?aqua:g.crit?'#ffe9b6':g.cracked?'#ff5cf4':g.shieldHit?'#5ce6ff':gold;
      const phase=Math.min(1,g.hit/(g.fatal?.32:.22)),inner=6+6*phase*phase,outer=inner+(g.fatal?12:g.crit?10:7);
      for(let a=.785;a<6.28;a+=Math.PI/2)line(X+cos(a)*inner,Y+sin(a)*inner,X+cos(a)*outer,Y+sin(a)*outer,ink,g.fatal?3.2:2.6);
      const damage=g.hitSum||g.dmg;
      text(g.blocked?'护盾 '+damage:g.crit?'暴击 '+damage:damage,X+(g.blocked||g.crit?51:34),Y-34+phase*10,g.fatal?21:17,ink)
    }
  }else{
    rect(0,0,w,h,'#08111980');text('重新部署   '+max(1,ceil(me.wait)),X,Y,34);text('复活后短暂无敌，开火解除',X,Y+42,16)
  }
 }
 const round=Math.round;
 // Ask the same HUD context to rasterize paths, Chinese glyphs and the two
 // compositing modes during loading. A one-pixel read orders the GPU work.
 function prime(map,walk){
   const me={...walk.player,id:'pre',team:0,hero:0,name:'逐风',hp:21,k:1,d:0,cd:0};
   const ms={units:[me],map,zone:0,owner:-1,time:0,scores:[2,3],radar:[1,0]};
   draw({me,ms,walk,ammo:23,hook:0,hurt:.1,hit:.1,dmg:25,feed:[],near:()=>-1,closest:i=>[map.actions[i].x,map.actions[i].z]});
   text('放下登车跳板   0123456789   复活  /  重新部署',w/2,h/2-100,13,gold);
   c.save();c.translate(w/2,h/2);c.rotate(.921);
   c.beginPath();c.moveTo(-5,-4);c.lineTo(5,-4);c.lineTo(0,2);c.fillStyle=red;c.fill();c.restore();
   c.getImageData(0,0,1,1);c.clearRect(0,0,w,h);m=null
 }
 return {draw,prime,clear:()=>c.clearRect(0,0,w,h)}
}
