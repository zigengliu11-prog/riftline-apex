// One encrypted side channel per room. Guests dial it only if the first
// peer path is missing. No room secret, names or SDP go into the socket URL.
const time=()=>performance.now(), encoder=new TextEncoder(),decoder=new TextDecoder();
function encode(bytes){
 let raw='';
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(raw)
}
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export function rescue({secret,room,id,lead,ice,primary,deliver,ready,notice}){
 if(!secret||!globalThis.crypto?.subtle||!globalThis.WebSocket)return null;
 const birth=time(), members=new Map(), ctrl=[],limit=lead?11:1;
 let stop=false,ws,key,url,available=false,attempts=0,next=0,started=0;
 let last=-Infinity,lastWS=-Infinity,activeUntil=0,lastReply=0,urgent=false,lastIce=-Infinity;
 let generating=false,busy=false,initWait=0,accepted=0;
 const useRTC=typeof RTCPeerConnection==='function';
 const remote=lead?'i':'s';
 function entry(uid){
  if(members.has(uid))return members.get(uid);
  if(members.size>=limit)return;
  const a={uid,last:time(),rtcAt:-Infinity,queue:[]};members.set(uid,a);return a
 }
 function cancel(a){
  const {dc,pc}=a;a.dc=a.pc=null;a.queue.length=0;a.rtcAt=-Infinity;
  try{dc?.close();pc?.close()}catch{}
 }
 function send(t,d,to){
  if(!available||!key||stop||ws?.readyState!==1||ws.bufferedAmount>60000)return false;
  const now=time();
  // Hard budget of <= 33 outgoing frames per second per socket, control
  // and gameplay combined. Discard old snapshots, never drain a backlog.
  if(now-last<31||busy)return false;
  const socket=ws,iv=crypto.getRandomValues(new Uint8Array(12));
  const plain=encoder.encode(JSON.stringify({from:id,t,d,to}));
  if(plain.byteLength>68000)return false;
  last=now;busy=true;
  crypto.subtle.encrypt({name:'AES-GCM',iv},key,plain).then(buf=>{
   if(stop||ws!==socket||socket.readyState!==1||socket.bufferedAmount>60000)return;
   const bytes=new Uint8Array(buf.byteLength+12);
   bytes.set(iv);bytes.set(new Uint8Array(buf),12);
   socket.send(JSON.stringify({v:23,t,d:encode(bytes)}))
  }).catch(()=>{}).finally(()=>{busy=false});
  return true
 }
 function signal(a,d){
  if(!stop&&a.pc&&ctrl.length<72)ctrl.push({a,pc:a.pc,d,at:time()})
 }
 function channel(a,pc,dc){
  if(stop||a.pc!==pc||dc.label!=='rf23'||a.dc){dc.close();return}
  a.dc=dc;
  dc.onmessage=e=>{
   if(stop||a.dc!==dc||typeof e.data!=='string')return;
   if(deliver(a.uid,e.data,'direct')){a.rtcAt=a.last=time();if(!lead)accepted=a.rtcAt}
  };
  dc.onclose=dc.onerror=()=>{if(a.pc===pc)cancel(a)};
  dc.onopen=()=>{if(a.pc===pc){a.last=time();urgent=true}}
 }
 function make(a){
  cancel(a);
  const pc=a.pc=new RTCPeerConnection({iceServers:ice});
  a.created=time();
  pc.onicecandidate=e=>{if(a.pc===pc&&e.candidate)signal(a,{k:'ice',v:e.candidate.toJSON()})};
  pc.onconnectionstatechange=()=>{if(a.pc===pc&&['failed','closed'].includes(pc.connectionState))cancel(a)};
  if(lead)pc.ondatachannel=e=>channel(a,pc,e.channel);
  return pc
 }
 async function offer(t){
  if(!useRTC||lead||!available||t-lastIce<14000||primary('lead',t))return;
  const a=entry('lead');if(!a||a.dc?.readyState==='open'&&t-a.rtcAt<2000)return;
  lastIce=t;
  try{
   const pc=make(a);
   channel(a,pc,pc.createDataChannel('rf23',{ordered:false,maxRetransmits:0}));
   await pc.setLocalDescription(await pc.createOffer());
   if(a.pc===pc)signal(a,{k:'offer',v:pc.localDescription.toJSON()})
  }catch{}
 }
 async function handshake(a,m){
  if(!useRTC||!m||!m.v||stop||primary(a.uid,time()))return;
  if(m.k==='ice'){
   if(!a.pc?.remoteDescription){if(a.queue.length<18)a.queue.push(m.v);return}
   await a.pc.addIceCandidate(m.v);return
  }
  if(m.k!==(lead?'offer':'answer')||m.v.type!==m.k||typeof m.v.sdp!=='string'||m.v.sdp.length>13000||
     /(?:^|\n)m=(audio|video)/.test(m.v.sdp))return;
  if(lead&&a.pc&&time()-a.created<5000)return;
  const q=a.queue.splice(0),pc=lead?make(a):a.pc;
  if(!pc)return;
  await pc.setRemoteDescription(m.v);
  if(stop||a.pc!==pc)return;
  if(lead){
   await pc.setLocalDescription(await pc.createAnswer());
   if(a.pc===pc)signal(a,{k:'answer',v:pc.localDescription.toJSON()})
  }
  for(const c of [...q,...a.queue.splice(0)])await pc.addIceCandidate(c).catch(()=>{})
 }
 async function incoming(socket,ev){
  if(stop||ws!==socket||typeof ev.data!=='string'||ev.data.length>99000)return;
  const m=JSON.parse(ev.data)?.message;
  if(m?.v!==23||m.t!==remote&&m.t!=='g'||typeof m.d!=='string'||m.d.length<40||lead&&m.d.length>26000)return;
  const bytes=decode(m.d);
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12)},key,bytes.subarray(12));
  if(stop||socket!==ws)return;
  const {from,t,d,to}=JSON.parse(decoder.decode(raw));
  if(t!==m.t||to&&to!==id||(lead?!/^[a-f0-9]{24}$/.test(from):from!=='lead'))return;
  const a=entry(from);if(!a)return;
  a.last=time();
  if(t==='g'){await handshake(a,d);return}
  if(typeof d!=='string')return;
  if(lead)activeUntil=a.last+1300;
  if(deliver(from,d,'ws')){
   if(!lead)accepted=a.last;
   lastReply=a.last
  }
 }
 async function setup(){
  const input=Uint8Array.from(secret.match(/../g),v=>parseInt(v,16));
  key=await crypto.subtle.importKey('raw',input,'AES-GCM',false,['encrypt','decrypt']);
  const hash=await crypto.subtle.digest('SHA-256',encoder.encode('riftline-v23/'+room+'/'+secret));
  url='wss://itty.ws/c/riftline-'+Array.from(new Uint8Array(hash).subarray(0,16),b=>b.toString(16).padStart(2,'0')).join('')
 }
 function reset(){
  const socket=ws;ws=null;available=false;ctrl.length=0;
  try{socket?.close()}catch{}
 }
 function connect(t){
  if(stop||!url||ws||t<next)return;
  started=t;next=t+3000;
  try{
   const socket=ws=new WebSocket(url);
   socket.onopen=()=>{
    if(ws!==socket||stop){socket.close();return}
    attempts=0;available=true;ready();offer(time())
   };
   socket.onmessage=ev=>{incoming(socket,ev).catch(()=>{})};
   socket.onerror=()=>{};
   socket.onclose=()=>{
    if(socket!==ws)return;
    reset();next=time()+Math.min(15000,1000*2**Math.min(4,attempts++))+Math.random()*600
   }
  }catch{reset()}
 }
 const healthy=t=>primary('lead',t)||t-(members.get('lead')?.rtcAt??-Infinity)<850;
 function update(t){
  if(stop)return;
  if(!lead&&healthy(t)){
   if(!initWait)initWait=t;
   if(ws&&t-initWait>2400)reset();
   return
  }
  initWait=0;
  if(!lead&&useRTC&&t-birth<2700)return;
  if(!url&&!generating){
   generating=true;setup().then(()=>{if(!stop)connect(time())}).catch(()=>{stop=true})
  }
  if(!ws)connect(t);
  if(ws&&!available&&t-started>14000)reset();
  if(available)offer(t);
  for(const [uid,a] of members)if(t-a.last>16000){cancel(a);members.delete(uid)}
  if(!lead&&t-Math.max(birth,accepted)>11000)notice('正在重连，请确认房主仍在游戏中')
 }
 function wants(t,immediate){
  if(stop)return false;
  if(available&&(lead?t<activeUntil:!healthy(t))&&t-lastWS>=(immediate||urgent?31:74))return true;
  for(const a of members.values())if(a.dc?.readyState==='open'&&!primary(a.uid,t))return true;
  return false
 }
 function control(t){
  if(!available||!ctrl.length||t-last<31)return;
  while(ctrl.length){
   const m=ctrl[0];
   if(t-m.at>7500||m.a.pc!==m.pc){ctrl.shift();continue}
   if(send('g',m.d,m.a.uid))ctrl.shift();
   return
  }
 }
 function transmit(t,s,immediate,only){
  if(stop)return;
  for(const a of members.values()){
   if(only&&a.uid!==only||primary(a.uid,t)||a.dc?.readyState!=='open'||a.dc.bufferedAmount>30000)continue;
   try{a.dc.send(s)}catch{}
  }
  if(!available||!(lead?t<activeUntil:!healthy(t)))return;
  if(immediate)urgent=true;
  if(t-lastWS<(urgent?31:74))return;
  if(send(lead?'s':'i',s)){lastWS=t;urgent=false}
 }
 return {update,control,wants,transmit,get active(){return available},
  get relayRecent(){return available&&time()-lastReply<1800&&lastReply>0},
  stop(){stop=true;reset();for(const a of members.values())cancel(a);members.clear()}}
}
