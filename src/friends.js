import {rescue} from './rescue.js'
// PeerJS is loaded only for a direct room or a direct invite.
// The public service handles signaling, never the game or authoritative hits.
export function readCode(value){
 const next=String(value).trim().match(/^(?:https?:\/\/[^\s#]+)?#p23-([a-f0-9]{24})-([0-9]|1[0-5])-([a-f0-9]{32})$/i);
 if(next)return {room:next[1].toLowerCase(),map:+next[2],peer:true,secret:next[3].toLowerCase()};
 const m=String(value).trim().match(/^(?:RF21-|#p2[12]-|https?:\/\/[^\s#]+#p2[12]-)([a-f0-9]{24})-([0-9]|1[0-5])$/i);
 return m&&{room:m[1].toLowerCase(),map:+m[2],peer:true}
}
export function friends({room,lead,sample,receive,status,stats,secret,token,broadcast,unpack}){
 const id=lead?'lead':token(),server='rf21-'+room,who=lead?server:'guest21-'+id;
 const links=new Map(),now=()=>performance.now();
 let closed=false,peer,started=now(),next=0,failures=0,announced=false,notified='',lastCount=-1;
 let sent=-Infinity,urgent=true,repeat=0,lastCheck=0,received=0,lastReport=-Infinity;
 const seen=new Map(),ice=[{urls:'stun:stun.cloudflare.com:3478'},{urls:'stun:stun.l.google.com:19302'}];
 const canRTC=typeof RTCPeerConnection==='function',primary=(uid,t)=>{const a=links.get(uid);return !!(a?.c.open&&a.at&&t-a.at<830)};
 let lastRoute='',back;
 const ready=()=>{if(lead&&!announced){announced=true;status({peerReady:true})}};
 const report=(notice='',err=false,traffic=false)=>{
   if(closed)return;
   const t=now();
   if(traffic&&t-lastReport<250&&lastCount>0&&!notified)return;
   lastReport=t;
   let count=0,relay=0;
   for(const a of seen.values())if(t-a.at<1750){count++;if(a.path==='ws')relay++}
   if(count&&err){notice='';err=false}
   if(notice===notified&&count===lastCount&&relay===lastRoute)return;
   notified=notice;lastCount=count;lastRoute=relay;
   status({online:count,live:count-relay,relay,notice,err,peerRoom:true})
 };
 function retire(uid,a){
   if(links.get(uid)!==a)return;
   links.delete(uid);
   try{a.c.close()}catch{}
   if(!lead&&!closed){next=now()+Math.min(6000,700*2**Math.min(3,failures++));report('直连中断，正在重新连接房主',true)}
 }
 function deliver(uid,s,path){
   if(closed||typeof s!=='string'||s.length>(lead?5500:34000))return false;
   try{
     const data=JSON.parse(s),prev=seen.get(uid);
     if(data?.proto!==12||!Number.isSafeInteger(data.n)||data.n<1||prev&&data.n<=prev.serial)return false;
     if(lead&&(!Array.isArray(data.c)||!prev&&seen.size>=11))return false;
     const t=now();
     if(!lead){
       if(!Array.isArray(data.a))return false;
       const mine=data.a.find(u=>u[0]===id);
       if(!mine){if(data.a.every(u=>!/^b\d+$/.test(u[0])))status({full:true});return false}
       const echo=mine[22];
       if(stats&&Number.isSafeInteger(echo)&&echo>received&&t>=echo&&t-echo<5000){
         received=echo;stats.rtt=Math.round(stats.rtt&&stats.path===path?stats.rtt*.7+(t-echo)*.3:t-echo)
       }
     }
     const rec=prev||{};rec.serial=data.n;rec.at=t;rec.path=path;
     if(!prev)seen.set(uid,rec);
     if(stats)stats.ingress=stats.path=path;
     receive(uid,lead?data:unpack(data));report('',false,true);
     return true
   }catch{return false}
 }
 back=rescue({secret,room,id,lead,ice,primary,deliver,ready,notice:msg=>report(msg,true)});
 function bind(c){
   if(closed||!c)return;
   const uid=lead?c.peer.slice(8):'lead';
   if((lead&&(!/^guest21-[a-f0-9]{24}$/.test(c.peer)||c.label!=='rf21'||c.serialization!=='raw'))||
      (!lead&&c.peer!==server)||links.has(uid)||links.size>=(lead?11:1)){
     c.on('error',()=>{});c.on('open',()=>{try{c.send('full')}catch{}setTimeout(()=>c.close(),180)});return
   }
   const a={c,created:now(),at:0,serial:0};links.set(uid,a);
   c.on('open',()=>{urgent=true;failures=0;report()});
   c.on('error',()=>retire(uid,a));c.on('close',()=>retire(uid,a));
   c.on('data',s=>{
     if(closed||links.get(uid)!==a||typeof s!=='string'||s.length>(lead?5500:34000))return;
     if(!lead&&s==='full'){status({full:true});next=now()+5000;return}
     if(deliver(uid,s,'direct'))a.at=now()
   })
 }
 function dial(t){
   if(closed||!peer?.open||lead||links.size||t<next)return;
   next=t+4500;
   try{bind(peer.connect(server,{label:'rf21',serialization:'raw',reliable:false}))}
   catch{report('直连未建立，正在重试',true)}
 }
 function init(){
   if(closed||!canRTC)return;
   try{
     const {Peer}=require('peerjs');
     const client=peer=new Peer(who,{host:'0.peerjs.com',port:443,path:'/',secure:true,debug:0,
       config:{iceServers:ice}});
     client.on('open',()=>{
       if(closed||peer!==client)return;
       next=0;failures=0;
       ready();
       report(lead?'':'正在直连房主…');dial(now())
     });
     client.on('connection',c=>{if(!lead||closed||peer!==client)c.close();else bind(c)});
     client.on('call',c=>c.close());
     client.on('error',e=>{
       if(closed||peer!==client)return;
       const missing=e.type==='peer-unavailable';
       if(missing&&!lead&&links.has('lead'))retire('lead',links.get('lead'));
       if(!lastCount||lastCount===-1)report(missing?'房主暂时不在线，正在重连':'配对服务暂不可用，正在重试',true);
       next=now()+Math.min(10000,1400*2**Math.min(3,failures++))
     });
     client.on('disconnected',()=>{if(!closed&&peer===client)next=now()+2000})
   }catch{next=now()+8000;report('无法启用直连，请使用新版 Chrome 或 Edge',true)}
 }
 function send(t){
   if(closed||t-sent<(urgent?(lead?6:0):36))return;
   let msg;const immediate=urgent;
   for(const a of links.values()){
     if(!a.c.open||a.c.dataChannel?.bufferedAmount>30000)continue;
     try{
       if(!msg){const packet=sample();msg=lead?broadcast(packet):JSON.stringify(packet);sent=t;urgent=false}
       a.c.send(msg)
     }catch{}
   }
   if(back?.wants(t,immediate)){
     if(!msg){const packet=sample();msg=lead?broadcast(packet):JSON.stringify(packet);sent=t;urgent=false}
     back.transmit(t,msg,immediate)
   }
 }
 function prioritize(uid){
   const t=now();
   // Fire receipts must not wait behind another player's broadcast. Within
   // the same burst, return the current state only to the shooter. Other
   // clients still get the coalesced world on the normal pump.
   if(lead&&uid&&t-sent<18){
     const a=links.get(uid);
     if(a?.c.open&&a.c.dataChannel?.bufferedAmount<=30000&&t-(a.replied??-Infinity)>=4){
       try{a.c.send(broadcast(sample()));a.replied=t;return}catch{}
     }
   }
   urgent=true;send(t);
   if(!lead)repeat=t+19
 }
 function pump(t){
   if(closed)return;
   if(repeat&&t>=repeat){repeat=0;if(t-sent>=15)urgent=true}
   back?.control(t);
   if(t-lastCheck>290){
     back?.update(t);
     for(const [uid,a] of seen)if(t-a.at>15000)seen.delete(uid);
     lastCheck=t;
     for(const [uid,a] of links)if(t-(a.at||a.created)>(a.at?5600:14500))retire(uid,a);
     if(canRTC&&t>=next){
       if(!peer||peer.destroyed){next=t+12000;init()}
       else if(peer.disconnected){next=t+5500;try{peer.reconnect()}catch{}}
       else dial(t)
     }
     if(!back&&!lead&&t-started>15000&&!received&&!links.get('lead')?.at)
       report('暂时无法直连。请确认房主仍在游戏中，部分网络限制点对点连接。',true)
   }
   send(t)
 }
 function stop(){
   if(closed)return;
   closed=true;back?.stop();for(const [uid,a] of links)retire(uid,a);
   try{peer?.destroy()}catch{}
 }
 queueMicrotask(init);
 return {id,stop,pump,prioritize}
}
