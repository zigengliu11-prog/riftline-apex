export const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('');
// The authoritative shot uses full precision. Only tracer endpoints sent
// over modern direct channels are compacted. Keep enough redundant samples
// to survive missed datagrams; HTTP retains the longer catch-up window.
function broadcast(snapshot,windowSec=.235){
 if(!Array.isArray(snapshot.e))return JSON.stringify(snapshot);
 const events=[];
 for(const e of snapshot.e){
   if(e.type!=='ray'){events.push(e);continue}
   if(snapshot.t-e.at>windowSec)continue;
   const index=snapshot.a.findIndex(row=>row[0]===e.from);
   if(index<0)continue;
   events.push([e.seq,index,e.life,e.at,Math.round(e.x*100),Math.round(e.y*100),Math.round(e.z*100),e.burst?1:e.trace===false?2:0,e.cid])
 }
 return JSON.stringify({...snapshot,e:events})
}
function unpack(snapshot){
 if(snapshot?.proto!==12||!Array.isArray(snapshot.e)||!Array.isArray(snapshot.a))return snapshot;
 for(let j=0;j<snapshot.e.length;j++){
  const e=snapshot.e[j];if(!Array.isArray(e))continue;
  snapshot.e[j]={type:'ray',seq:e[0],from:snapshot.a[e[1]]?.[0],life:e[2],at:e[3],
   x:e[4]/100,y:e[5]/100,z:e[6]/100,burst:e[7]===1,trace:e[7]!==2,cid:e[8]??undefined}
 }
 return snapshot
}
// Measure elapsed time only on the guest clock. A delayed reply from a
// standby link must still count as a sample, even if the room has already
// applied a newer snapshot. No active ping traffic is needed.
function routePicker(stats){
 const names=['direct','assist','ws','edge','http'];
 const routes=Object.fromEntries(names.map(name=>[name,{tick:0,at:0,avg:0,jitter:0,count:0}]));
 let path='',candidate='',since=0,slowAt=0,healthyAt=0,explore=false,nextRace=0,until=0;
 if(stats){stats.path='';stats.switches=0}
 function note(name,tick,t){
   const r=routes[name],ms=t-tick;
   if(!r||!Number.isSafeInteger(tick)||tick<=r.tick||ms<0||ms>=3600)return;
   if(!r.count||t-r.at>1800){r.avg=ms;r.count=0;r.jitter=0}
   else{
     r.jitter+=.18*(Math.abs(ms-r.avg)-r.jitter);
     r.avg+=(ms>r.avg ? .34 : ms<r.avg*.5 ? .52 : .23)*(ms-r.avg)
   }
   r.tick=tick;r.at=t;r.count++
 }
 const peer=p=>p==='direct'||p==='assist';
 function cost(p,t){
   const r=routes[p];
   if(!r||!r.count)return Infinity;
   const age=t-r.at;
   if(age>(p==='http'?1450:peer(p)?415:640))return Infinity;
   return r.avg+.3*r.jitter+Math.max(0,age-(peer(p)?145:p==='http'?370:190))*1.7
 }
 function tick(t){
   let best=path,score=cost(path,t);
   const prev=score;
   for(const name of names){
     if(routes[name].count<2&&isFinite(prev))continue;
     const v=cost(name,t);
     if(v<score){best=name;score=v}
   }
   const d=cost('direct',t),a=cost('assist',t);
   if(d<85&&d<=score+4&&routes.direct.count>=3){best='direct';score=d}
   // Avoid flip-flops on a fast link. A dead route can be left immediately.
   const prefer=best!==path&&(prev===Infinity||prev-score>Math.max(9,prev*.12)||
      best==='direct'&&score<85&&score<=prev+4);
   if(score===Infinity){path=candidate=''}
   else if(!prefer)candidate='';
   else{
     if(candidate!==best){candidate=best;since=t}
     if(prev===Infinity||t-since>=(prev>180?85:185)){
       if(stats&&path)stats.switches++;
       path=best;candidate=''
     }
   }
   if(d>105){
     healthyAt=0;slowAt||=t;
     if(d===Infinity||t-routes.direct.at>205||t-slowAt>=125)explore=true
   }else if(d<91){
     slowAt=0;healthyAt||=t;
     if(t-healthyAt>410&&path==='direct')explore=false
   }else{slowAt=healthyAt=0}
   // If all RTC links are slow, keep the relays in the race until a
   // stable winner emerges. Recheck periodically even if RTC still wins.
   if(Math.min(d,a)>105){
     if(t>=nextRace){until=t+3100;nextRace=t+14500}
   }else{until=nextRace=0}
   if(stats)stats.path=path
 }
 return {note,tick,get path(){return path},get explore(){return explore},
   relay(t){
     if(!path)return true;
     return !peer(path)||t<until||cost(path,t)===Infinity||t-routes[path].at>215
   },
   standby(t){return !!path&&path!=='direct'&&cost(path,t)<cost('direct',t)&&t-routes[path].at<180},
   probeEdge(t){return path==='edge'||path==='http'||cost('ws',t)>110}
 }
}

// A room member with a working direct route can forward sealed packets for
// two other seats. Only the host and the requesting seat see the random
// session key, exchanged via their private /link signalling rows.
// A relay never gets to author a snapshot, acknowledge a shot, or join a seat.
function bridges({id,lead,peers,hot,ingest,update}){
 const active=new Map(),helping=new Map(),valid=v=>typeof v==='string'&&/^[a-f0-9]{24}$/.test(v);
 const enabled=()=>!!(window.RTCPeerConnection&&globalThis.crypto?.subtle);
 const now=()=>performance.now();
 const send=(c,m)=>{if(c?.readyState==='open'&&c.bufferedAmount<44000)try{c.send(m);return true}catch{}return false};
 const direct=(uid,m)=>send(peers.get(uid)?.channel,JSON.stringify(m));
 const b64=b=>b.toBase64?b.toBase64():btoa(String.fromCharCode(...b));
 const bytes=s=>Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const sym=s=>crypto.subtle.importKey('raw',bytes(s),'AES-GCM',false,['encrypt','decrypt']);
 const text=new TextEncoder(),read=new TextDecoder();
 let closed=false,waiting=0,next=0,tries=0;
 function drop(map,uid){
   const a=map.get(uid);if(!a)return;
   map.delete(uid);clearTimeout(a.timer);a.pc?.close();
   if(map===active){
     if(lead)direct(a.helper,{op:'bye',uid,r:a.r});
     if(!closed)update(uid,null)
   }
 }
 // Authenticated direction prevents reflection. Sequence numbers in the
 // decrypted packet are checked again by the normal room receiver.
 async function decode(uid,a,blob){
   if(!a.key||a.pending>=4||typeof blob!=='string'||blob.length>(lead?7400:36000))return;
   a.pending++;
   try{
     const raw=bytes(blob);
     const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:raw.subarray(0,12),additionalData:text.encode(lead?'up':'down')},a.key,raw.subarray(12));
     if(active.get(uid)!==a)return;
     const data=JSON.parse(read.decode(plain));
     if(!Number.isSafeInteger(data?.n)||data.n<=a.n)return;
     a.n=data.n;a.last=now();tries=0;
     if(lead&&Number.isSafeInteger(data.tick))a.echo=data.tick;
     const tick=lead?data.vEcho:data.viaHeard?.[data.a?.findIndex(u=>u[0]===id)];
     if(Number.isSafeInteger(tick)&&tick>a.last-5000&&tick<=a.last+1)a.heard=Math.max(tick,a.heard||0);
     if(!lead&&Number.isSafeInteger(data.vstamp))a.reply=data.vstamp;
     ingest(uid,lead?data:unpack(data),'assist')
   }catch{}finally{a.pending--}
 }
 async function encode(uid,a,msg){
   if(a.queue>=3)return;
   a.queue++;
   try{
     const iv=crypto.getRandomValues(new Uint8Array(12));
     const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:text.encode(lead?'down':'up')},a.key,text.encode(msg));
     if(active.get(uid)!==a)return;
     const out=new Uint8Array(data.byteLength+12);out.set(iv);out.set(new Uint8Array(data),12);
     const blob=b64(out);
     if(lead)direct(a.helper,{op:'fwd',uid,r:a.r,blob});
     else send(a.c,blob)
   }catch{}finally{a.queue--}
 }
 function pcFor(map,uid,a,ready){
   const pc=a.pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'},{urls:'stun:stun.l.google.com:19302'}]});
   const share=()=>{
     if(map.get(uid)!==a||!pc.localDescription||a.shared)return;
     const s=pc.localDescription.toJSON();
     if(!s.sdp.includes('a=candidate:')||s.sdp.length>4200)return;
     a.shared=true;ready(s)
   };
   pc.onicecandidate=ev=>{if(!ev.candidate)share()};
   a.timer=setTimeout(share,900);
   return pc
 }
 async function start(t){
   const uid='lead',r=token(),a={r,start:t,n:0,last:0,pending:0,queue:0};
   active.set(uid,a);
   const secret=b64(crypto.getRandomValues(new Uint8Array(32)));
   a.key=await sym(secret);
   if(active.get(uid)!==a)return;
   const pc=pcFor(active,uid,a,s=>update(uid,{r,s,secret}));
   const c=a.c=pc.createDataChannel('squad-bridge',{ordered:false,maxRetransmits:0});
   c.onmessage=e=>{if(active.get(uid)===a)decode(uid,a,e.data)};
   await pc.setLocalDescription(await pc.createOffer())
 }
 async function help(uid,r,s){
   const old=helping.get(uid);
   if(old?.r===r){
     if(old.reply)direct('lead',old.reply);
     return
   }
   if(old)drop(helping,uid);
   if(helping.size>=2||s?.type!=='offer'||typeof s.sdp!=='string'||s.sdp.length>4200)return;
   const a={r,start:now()};helping.set(uid,a);
   const pc=pcFor(helping,uid,a,answer=>{
     a.reply={op:'answer',uid,r,s:answer};direct('lead',a.reply)
   });
   pc.ondatachannel=e=>{
     if(e.channel.label!=='squad-bridge'||a.c||helping.get(uid)!==a){e.channel.close();return}
     const c=a.c=e.channel;
     c.onmessage=e=>{
       const blob=e.data,t=now();
       if(helping.get(uid)!==a||typeof blob!=='string'||blob.length>7400||t-(a.prev||0)<4)return;
       a.prev=t;direct('lead',{op:'fwd',uid,r,blob})
     }
   };
   await pc.setRemoteDescription(s);
   await pc.setLocalDescription(await pc.createAnswer())
 }
 function control(from,{op,uid,r,s,blob}){
   if(!valid(uid)||!valid(r)||closed)return;
   if(lead){
     const a=active.get(uid);
     if(a?.helper!==from||a.r!==r)return;
     if(op==='answer'&&!a.answered&&s?.type==='answer'&&typeof s.sdp==='string'&&s.sdp.length<4300){
       a.answered=update(uid,{r,s})
     }else if(op==='fwd')decode(uid,a,blob)
   }else if(from==='lead'){
     if(op==='offer'){help(uid,r,s).catch(()=>{});return}
     const a=helping.get(uid);
     if(a?.r!==r)return;
     if(op==='bye')drop(helping,uid);
     if(op==='fwd'&&typeof blob==='string'&&blob.length<=36000&&send(a.c,blob))a.last=now()
   }
 }
 const previous=new Map();
 function signal(uid,v,t){
   if(closed||!enabled())return;
   let a=active.get(uid);
   if(!lead){
     if(a&&v?.r===a.r&&v.s?.type==='answer'&&a.pc&&!a.busy&&!a.pc.remoteDescription){
       a.busy=true;
       a.pc.setRemoteDescription(v.s).catch(()=>{}).finally(()=>a.busy=false)
     }
     return
   }
   if(!v){if(a)drop(active,uid);return}
   if(!valid(uid)||!valid(v.r)||v.s?.type!=='offer'||typeof v.s.sdp!=='string'||v.s.sdp.length>4200||typeof v.secret!=='string'||v.secret.length!==44)return;
   if(a&&a.r!==v.r){drop(active,uid);a=null}
   if(!a){
     if(hot(peers.get(uid),t)&&!peers.get(uid)?.requested&&!peers.get(uid)?.seeking)return;
     let best,score=Infinity;
     for(const [k,p] of peers){
       if(k===uid||!hot(p,t)||!p.assist||p.requested||p.seeking)continue;
       let used=0;for(const b of active.values())if(b.helper===k)used++;
       // Prefer a nearby helper with a short measured return time and a clear send buffer.
       const cost=used*70+(previous.get(uid)===k?600:0)+Math.min(550,p.turn||120)+p.channel.bufferedAmount*.02;
       if(used<2&&cost<score){score=cost;best=k}
     }
     if(!best)return;
     previous.set(uid,best);
     a={helper:best,r:v.r,start:t,n:0,last:0,pending:0,queue:0,ask:0};
     active.set(uid,a);
     sym(v.secret).then(k=>a.key=k).catch(()=>{})
   }
   if(!a.answered&&(!a.ask||t-a.ask>600)){
     a.ask=t;direct(a.helper,{op:'offer',uid,r:a.r,s:v.s})
   }
 }
 const live=(uid,t)=>{const a=active.get(uid);return !!a?.last&&t-a.last<370&&t-(a.heard||a.start)<540};
 function tick(t,users,explore){
   if(!enabled())return;
   for(const [uid,a] of helping)if(t-(a.last||a.start)>(a.last?4000:12000))drop(helping,uid);
   for(const [uid,a] of active){
     const p=peers.get(uid);
     if(!p||t-(a.last||a.start)>(a.last?2500:9500)||a.heard&&t-a.heard>2200||lead&&!hot(peers.get(a.helper),t)&&t-a.start>2700){
       drop(active,uid);next=t+Math.min(30000,650*2**Math.min(tries++,6))
     }
   }
   if(lead){
     for(const uid of previous.keys())if(!peers.has(uid))previous.delete(uid);
     return
   }
   if(!users||!explore&&hot(peers.get('lead'),t)){
     waiting=0;
     if(active.has('lead'))drop(active,'lead');
     return
   }
   if(!waiting)waiting=t;
   if(!active.size&&t>next&&t-waiting>(hot(peers.get('lead'),t)?320:1100))start(t).catch(()=>{drop(active,'lead');next=t+9000})
 }
 return {tick,signal,control,live,
   heard(uid){return active.get(uid)?.echo||0},
   reply(){return active.get('lead')?.reply||0},
   transmit(getMessage,t){
     for(const [uid,a] of active){
       if(!a.key|| (lead?!a.answered: a.c?.readyState!=='open'))continue;
       encode(uid,a,getMessage())
     }
   },
   close(){
     closed=true;for(const uid of active.keys())drop(active,uid);
     for(const uid of helping.keys())drop(helping,uid)
   }
 }
}

// Only a trusted build setting may select an external socket endpoint.
const regionalSocket=typeof __RIFT_REGION__==='string'?__RIFT_REGION__:'';
// 6v6: the host owns eleven independent links. The HTTP heartbeat may slow
// down only after *every* occupied seat has a working bidirectional channel.
export function connect(room,lead,sample,receive,status,roster,origin,lease={}){
 if(typeof origin==='function')return origin({room,lead,sample,receive,status,stats:lease.stats,secret:lease.inviteKey,token,broadcast,unpack});
 // Resolve the room's endpoint once. Only a host can choose a different
 // configured origin. Guests arrive via that node's own invite URL.
 const remote=lead&&origin&&origin!==location.origin;
 const approved=window.__RIFT_REGIONS__;
 if(remote&&(!approved||![approved.cn,approved.sg,approved.jp].includes(origin)))throw Error('Invalid room endpoint');
 const base=remote?origin:'';
 const dedicated=!!(remote||window.__RIFT_REGION__||regionalSocket);
 const socketTarget=()=>remote?base.replace(/^http/,'ws')+'/link-ws':
   regionalSocket||(location.protocol==='https:'?'wss://':'ws://')+location.host+'/link-ws';
 const id=lead?'lead':lease.id||token(),key=lease.key||token(),peers=new Map(),signals={};
 const successor=lease.change&&!lead?token():null,stats=lease.stats;
 let host=lease.host||(lease.change&&lead?token():''),lastHost=0,hostSerial=0,lastEcho=0,retired=false;
 const pick=lead?null:routePicker(stats),heard=new Map();
 // Echo the guest's timestamp separately on each transport. Responses
 // fetched from the shared mailbox can race, so preserve both upload stamps.
 const get=path=>{
   const data=sample();if(host)data.host=host;
   if(path){
     if(!lead)data.net=path;
     else if(data.a){
       if(path==='http')data.rt=data.a.map(u=>heard.get(u[0])?.http||0);
       else{
         data.rt=data.a.map(u=>heard.get(u[0])?.ws||0);
         if(data.a.some(u=>heard.get(u[0])?.edge))data.et=data.a.map(u=>heard.get(u[0])?.edge||0)
       }
     }
   }
   return data
 };
 // Track actual failed exchanges (not sequence gaps, which also include
 // deliberately coalesced samples and parallel transport paths).
 const history=new Uint8Array(40);
 let probes=0,misses=0;
 function probe(failed){
   if(closed||!stats)return;
   const i=probes++%40;
   misses+=failed-history[i];history[i]=failed;
   stats.loss=Math.round(100*misses/Math.min(probes,40))
 }
 const pending=new Set(),needsHTTP=new Set();
 // On a handoff the guest keeps its seat, but its previous SDP offer
 // belongs to the retired WebRTC connection. Clear that cached wire now.
 let dirty=!!lease.id,closed=false,timer=0,sent=0,online=0,delay=0;
 let inBatch=false,directEcho=0,urgent=false,relayUrgent=false,direct=false,lastCheck=0,repeatAt=0;
 let sequenced=false,lastStart=-Infinity,latestResponse=0,serial=0,backoff=0,errors=0;
 // A downlink alone cannot carry gunfire. The host echoes each guest's
 // own most recent direct tick, measured on the guest's clock. Keep the
 // relay racing when only one direction of an RTC route survives.
 const hot=(p,now)=>p?.channel?.readyState==='open'&&p.last>0&&now-p.last<440&&
   (lead?(!p.echo||now-p.echo<520):(p.heard===undefined||p.heard>0&&now-p.heard<520));
 const bridge=bridges({id,lead,peers,hot,ingest,update(uid,via){
   const packet={...signals[uid],via:via||undefined};
   if(JSON.stringify({...signals,[uid]:packet}).length>28400)return false;
   signals[uid]=packet;dirty=true;relayUrgent=true;schedule();return true
 }});
 const rtcReady=(uid,now)=>hot(peers.get(uid),now)||bridge.live(uid,now);
 const fastPeer=(uid,now)=>rtcReady(uid,now)&&(lead||!pick.relay(now));
 function prioritize(){
   urgent=relayUrgent=quickDue=wsDue=true;
   rushUntil=performance.now()+310;
   if(!lead&&!closed&&rtcReady('lead',performance.now())){
     sendPeers(performance.now());
     repeatAt=performance.now()+18
   }
   if(lead&&!closed&&online&&!inBatch){
     const now=performance.now();
     sendPeers(now);
     if(duplex&&!direct)stream(now)
   }
   if(!lead&&!closed&&!direct&&edge&&online){
     const now=performance.now();
     if(duplex)stream(now);
     exchange(now)
   }
 }
 function wake(){
   if(!direct||closed)return;
   direct=false;relayUrgent=true;schedule()
 }
 function measure(uid,data,path,at){
   if(!data||host&&data.host&&data.host!==host)return;
   if(lead){
     if(path==='direct'||path==='assist'||!Number.isSafeInteger(data.tick))return;
     let r=heard.get(uid);
     if(!r)heard.set(uid,r={http:0,ws:0,edge:0});
     const via=path==='http'?'http':data.net==='edge'?'edge':'ws';
     r[via]=Math.max(r[via],data.tick)
   }else if(Array.isArray(data.a)){
     const i=data.a.findIndex(u=>u[0]===id);
     if(i<0)return;
     const stamps=path==='direct'?data.heard:path==='assist'?data.viaHeard:path==='edge'?data.et:data.rt;
     pick.note(path,stamps?.[i],at)
   }
 }
 function ingest(uid,data,path,measured=false){
   if(!data||closed)return;
   if(host&&data.host&&data.host!==host)return;
   const rtc=path==='direct'||path==='assist',at=performance.now();
   if(!measured)measure(uid,data,path,at);
   if(!rtc&&fastPeer(uid,at)&&!needsHTTP.has(uid))return;
   if(stats)stats.ingress=path;
   if(!lead&&stats&&data.n>hostSerial&&Array.isArray(data.a)){
     const me=data.a.find(u=>u[0]===id);
     if(me){
       hostSerial=data.n;lastHost=performance.now();
       const echo=me[22],rtt=Math.round(lastHost-echo);
       if(Number.isSafeInteger(echo)&&echo>lastEcho&&rtt>=0&&rtt<5000){
         lastEcho=echo;
         stats.rtt=stats.rtt?Math.round(stats.rtt*.72+rtt*.28):rtt
       }
     }
   }
   if(!rtc&&!lead&&Number.isInteger(data.load)&&data.n>loadSeq){
     loadSeq=data.n;relaySeats=Math.min(11,Math.max(1,data.load))
   }
   receive(uid,data)
 }
 async function signal(uid,message){
  if(!window.RTCPeerConnection||closed||lead&&!message)return;
  let link=peers.get(uid);
  if(!link){
    if(peers.size>=(lead?11:1))return;
    const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'},{urls:'stun:stun.l.google.com:19302'}]});
    link={pc,busy:false,last:0,alive:performance.now()};peers.set(uid,link);
    const bind=c=>{
      link.channel=c;
      c.onclose=()=>{if(peers.get(uid)===link)wake()};
      c.onmessage=ev=>{
        if(closed||peers.get(uid)!==link||typeof ev.data!=='string'||ev.data.length>37000)return;
        try{
          const data=JSON.parse(ev.data);
          if(data?.op){bridge.control(uid,data);return}
          if(!Number.isSafeInteger(data?.n))return;
          if(lead){
            if(data.n>(link.up||0)){
              link.up=data.n;link.standby=data.back===1;
              link.assist=data.assist===1;link.tick=Number.isSafeInteger(data.tick)?data.tick:0
            }
            if(Number.isSafeInteger(data.echo)&&data.echo>(link.echo||0)){
              const elapsed=performance.now()-data.echo;
              if(elapsed>=0&&elapsed<3500){
                link.echo=data.echo;link.turn=link.turn?link.turn*.75+elapsed*.25:elapsed
              }
            }
          }
          else if(Array.isArray(data.heard)&&Array.isArray(data.a)){
            if(Number.isSafeInteger(data.stamp))directEcho=Math.max(directEcho,data.stamp);
            const tick=data.heard[data.a.findIndex(u=>u[0]===id)];
            link.heard=Math.max(link.heard||0,Number.isSafeInteger(tick)?tick:0)
          }
          link.last=link.alive=performance.now();
          if(lead)link.modern=data?.proto===12;
          ingest(uid,lead?data:unpack(data),'direct')
        }catch{}
      };
    };
    if(lead)pc.ondatachannel=e=>bind(e.channel);else bind(pc.createDataChannel('squad',{ordered:false,maxRetransmits:0}));
    let lastSDP='';
    const share=()=>{
      if(closed||peers.get(uid)!==link||!pc.localDescription||pc.localDescription.sdp===lastSDP)return;
      lastSDP=pc.localDescription.sdp;
      const packet={...pc.localDescription.toJSON(),via:signals[uid]?.via};
      if(JSON.stringify({...signals,[uid]:packet}).length>28000)return;
      signals[uid]=packet;dirty=true;relayUrgent=true;schedule()
    };
    pc.onicecandidate=e=>{if(!e.candidate)share()};setTimeout(share,1350);
  }
  if(link.busy||link.pc.remoteDescription||link.pc.connectionState==='closed')return;
  link.busy=true;
  try{
    if(lead){await link.pc.setRemoteDescription(message);await link.pc.setLocalDescription(await link.pc.createAnswer())}
    else if(!link.pc.localDescription)await link.pc.setLocalDescription(await link.pc.createOffer());
    else if(message)await link.pc.setRemoteDescription(message)
  }finally{link.busy=false}
 }
 // The quick path is opportunistic. Only a seat already seen on /link can
 // use it. The two paths share packet and command sequences, not timers.
 const boxes=new Map(),flights=new Set();
 // Budget requests across the room, with room for urgent inputs. A full
 // relay room must not multiply a 25 Hz host stream by twelve clients.
 let relaySeats=1,loadSeq=0,budget=1,creditAt=0,slowUntil=0;
 const fanout=()=>lead?needsHTTP.size:relaySeats;
 const crowded=()=>fanout()>=6;
 const fastGap=now=>lead?(crowded()?46:34):Math.max(51,fanout()*(now<slowUntil?16:13));
 let roomPreferred=false,edge=false,quickAt=0,quickDue=false,retry=0,failures=0,relayGap=110,edgeGood=false;
 function register(uid,info,pop,now){
   if(!edge||!Array.isArray(info)||!(/^[a-f0-9]{32}$/.test(info[0]))||
      (!regionalSocket&&info[1]&&pop&&info[1]!==pop)){boxes.delete(uid);return}
   let b=boxes.get(uid);
   if(b?.addr!==info[0])boxes.set(uid,b={addr:info[0],n:0,last:0,seen:now,first:0});
   b.seen=now
 }
 function refresh(now){
   let count=0,good=0;
   for(const [uid,b] of boxes){
     if(now-b.seen>4500){boxes.delete(uid);continue}
     if(fastPeer(uid,now)&&!needsHTTP.has(uid))continue;
     count++;if(b.last&&now-b.last<(crowded()?740:440))good++
   }
   edgeGood=!!good&&count===good&&(lead?good>=needsHTTP.size&&!roomPreferred:pick.path!=='http');
   // Keep a warm global copy when all relay users are receiving fresh
   // packets locally. A cold or cross-region seat always gets global updates.
   relayGap=edgeGood?(crowded()?720:300):lead?68:110
 }
 // An open WebSocket says nothing about whether a peer shares the edge.
 // Keep HTTP racing it until that particular mailbox actually advances.
 let duplex=false,canHold=false,socket=null,started=0,socketAt=-Infinity,wsDue=false;
 let rushUntil=0,lastDuplex=0,wsAgain=0,wsMiss=0,anyRx=0,holdActive=0,lastHold=0;
 function dropSocket(){
   const s=socket;socket=null;anyRx=0;
   if(s)try{s.close()}catch{}
 }
 function coolDown(){
   const wasLive=anyRx>0;
   dropSocket();
   wsAgain=performance.now()+(wasLive?280+350*Math.random():Math.min(90000,6500*2**Math.min(wsMiss++,4)))
 }
 function viaSocket(b,now){
   if(socket?.readyState!==1||!b.via||now-b.via>=220)return false;
   // One bounded HTTP sample per slow socket, with no extra heartbeat.
   if(!lead&&pick.probeEdge(now)&&(pick.path==='edge'||now-(b.trial||0)>1450)){
     b.trial=now;return false
   }
   return true
 }
 function inbox(rows,ws){
   if(closed||!Array.isArray(rows))return;
   const at=performance.now();
   // Capture the host response after applying every shooter in the batch.
   inBatch=lead;
   try{for(const [uid,data] of rows){
     const b=boxes.get(uid);
     if(!b||!Number.isSafeInteger(data?.n))continue;
     if(ws&&data.n>(b.wsN||0)){
       b.wsN=data.n;b.via=lastDuplex=anyRx=at;wsMiss=0
     }
     measure(uid,data,ws?'ws':'edge',at);
     if(data.n<=b.n)continue;
     b.n=data.n;b.last=at;
     ingest(uid,lead?data:unpack(data),ws?'ws':'edge',true)
   }}finally{inBatch=false}
   if(lead&&wsDue&&!closed&&online){
     const flush=performance.now();
     if(urgent)sendPeers(flush);
     if(duplex&&!direct)stream(flush)
   }
 }
 function wireBody(packet,take,hold,compact=false){
   // Give new shots and their host confirmations a direct push path.
   // Ordinary movement pulls from the same monotonic receive cursor.
   const head={room,id,key,take,version:12};
   if(compact&&!dedicated)head.push=2;
   if(lead){
     packet.load=fanout();
     return JSON.stringify(head).slice(0,-1)+',"packet":'+broadcast(packet,compact?0.36:0.6)+'}'
   }
   return JSON.stringify({...head,packet,hold:hold||undefined})
 }
 function stream(now){
   if(!duplex||closed||!online||!boxes.size||now<wsAgain||!window.WebSocket)return;
   if(!socket){
     started=now;anyRx=0;
     try{
       const s=socket=new WebSocket(socketTarget());
       s.onclose=()=>{if(socket===s)coolDown()};
       s.onerror=()=>{if(socket===s)coolDown()};
       s.onmessage=ev=>{
         if(closed||socket!==s||typeof ev.data!=='string'||ev.data.length>65000)return;
         try{inbox(JSON.parse(ev.data),true)}catch{}
       }
     }catch{coolDown()}
     return
   }
   // While all paths stall, don't tear down the socket and simultaneously
   // flood HTTP. Keep it available for an immediate recovery.
   if(now-(anyRx||started)>(anyRx?4600:2900)){coolDown();return}
   if(socket.readyState!==1||socket.bufferedAmount>36000||now-socketAt<(wsDue?(lead?7:2):lead?32:now<rushUntil?35:57))return;
   const take=[];
   for(const [uid,b] of boxes){
     if(now-b.seen>4500||fastPeer(uid,now)&&!needsHTTP.has(uid))continue;
     take.push([uid,b.addr,b.wsN||0])
   }
   if(!take.length)return;
   try{
     socket.send(wireBody(get('ws'),take,0,true));
     socketAt=now;wsDue=false
   }catch{coolDown()}
 }
 async function exchange(now){
   if(closed||!edge||direct||!online||!boxes.size||now<retry||flights.size>=5)return;
   const recovering=lastDuplex&&now-lastDuplex>390&&now-lastDuplex<6000;
   if(recovering&&flights.size>=2)return;
   const gap=fastGap(now);
   if(!lead){
     budget=Math.min(1.45,budget+(now-creditAt)/gap);
     creditAt=now
   }
   const urgentNow=quickDue&&now-quickAt>=(lead?(crowded()?37:18):6);
   // A shot can borrow the next update slot even if a position sample
   // just left. Other traffic pays back that slot before it can send.
   if((!lead&&budget<(urgentNow?0:1))||(!urgentNow&&now-quickAt<gap))return;
   const take=[];
   for(const [uid,b] of boxes){
     if(viaSocket(b,now)||fastPeer(uid,now)&&!needsHTTP.has(uid)||now-b.seen>4500)continue;
     if(!b.first)b.first=now;
     // Unshared caches/edges: back off independently, retry after a few seconds.
     if(now-(b.last||b.first)>2500){
       if(now-(b.last||b.first)<6000)continue;
       b.last=0;b.first=now
     }
     take.push([uid,b.addr,b.n])
   }
   if(!take.length){retry=now+42;return}
   const packet=get('edge'),control=new AbortController();
   const timeout=setTimeout(()=>control.abort(),2050);
   if(!lead)budget-=1;
   const cmd=!lead&&urgentNow&&canHold&&holdActive<2&&packet.c?.at(-1);
   const hold=cmd&&cmd[1]==='f'&&cmd[0]>lastHold?cmd[0]:0;
   if(hold){lastHold=hold;holdActive++}
   quickDue=false;quickAt=now;flights.add(control);
   try{
     const body=wireBody(packet,take,hold);
     const r=await fetch(base+'/link-fast',{method:'POST',redirect:'error',credentials:'omit',headers:{'Content-Type':'application/json'},body,signal:control.signal,priority:urgentNow?'high':'auto'});
     if(!r.ok)throw Error(r.status);
     const rows=await r.json();
     if(closed||!Array.isArray(rows))return;
     if(!hold&&performance.now()-now>275)slowUntil=performance.now()+3000;
     inbox(rows.filter(([uid])=>take.some(t=>t[0]===uid&&t[1]===boxes.get(uid)?.addr)),false);
     failures=0;probe(0)
   }catch{
     probe(1);
     slowUntil=performance.now()+6000;
     // Several old requests can all fail on the same reconnect. Charge
     // the incident once, so a short outage does not add seconds of silence.
     if(!closed&&now>=retry)retry=performance.now()+Math.min(1800,60*2**Math.min(failures++,5))
   }finally{
     clearTimeout(timeout);flights.delete(control);if(hold)holdActive--
   }
 }
 function spacing(){
    if(!edge||direct||!online)return 100;
    if(relayUrgent&&!edgeGood)return lead?42:20;
    return relayGap
 }
 // Pipelining is negotiated. Legacy relays have no atomic sequence check.
 // Bound request rate and concurrency independently even during rapid fire.
 function capacity(){
   if(!sequenced||direct||dirty||!online)return 1;
   const age=performance.now()-lastDuplex;
   if(lastDuplex&&age>390&&age<6000)return 2;
   return edge&&!edgeGood?6:4
 }
 function schedule(){
   clearTimeout(timer);
   if(closed||pending.size>=capacity())return;
   const now=performance.now();
   const interval=dirty?100:direct?1100:!online&&lead?450:edge&&online?spacing():relayUrgent?100:120;
   timer=setTimeout(pulse,Math.max(1,Math.ceil(Math.max(backoff,lastStart+interval)-now)))
 }
 function collect(rows,now){
   const users=new Set(rows.map(row=>row[0]));
   for(const uid of roster?.()||[])if(lead||rows.length)users.add(uid);
   let live=0,via=0;
   if(lead)for(const uid of heard.keys())if(!users.has(uid))heard.delete(uid);
   for(const [uid,p] of peers){
     if(!users.has(uid)&&now-Math.max(p.alive,p.last)>15000){
       peers.delete(uid);delete signals[uid];p.pc.close();dirty=true;continue
     }
     if(fastPeer(uid,now)&&!needsHTTP.has(uid)&&users.has(uid)){
       live++;if(!hot(p,now))via++
     }
   }
   online=users.size;direct=online>0&&live===online;
   status({online,live,delay,bridge:via})
 }
 async function pulse(){
  const now=performance.now();
  if(closed||pending.size>=capacity())return;
  if(now<backoff||now<lastStart+spacing()){schedule();return}
  const n=++serial,control=new AbortController(),wire=dirty?JSON.stringify(signals):null;
  const timeout=setTimeout(()=>control.abort(),4200);
  pending.add(control);relayUrgent=false;lastStart=now;
  const packet=get('http');
  let claim;
  if(!lead){
    packet.needRelay=!fastPeer('lead',now);
    if(pick.explore)packet.tryBridge=1;
    if(pick.path==='http'&&packet.needRelay)packet.preferRoom=1;
    if(host&&successor&&lastHost){
      packet.rank=Math.min(9999,Math.max(1,(delay||500)+(stats?.rtt||500)+10*(stats?.loss||0)+(globalThis.document?.hidden?5000:0)));
      if(retired||now-lastHost>1000)claim=successor
    }
  }
  else if(edge)packet.load=fanout();
  schedule();
  try{
   const r=await fetch(base+'/link',{method:'POST',redirect:'error',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({room,id,key,packet,claim,version:12,edge:1,wire:wire?signals:null}),signal:control.signal,priority:claim||packet.c?.length?'high':'auto'});
   if(closed)return;
   if(!r.ok){
     if(r.status===409&&!lead){backoff=performance.now()+2200;status({full:true});return}
     if(r.status===409&&lead&&lease.change){stop(true);lease.change({replaced:true});return}
     throw Error(r.status)
   }
   let rows=await r.json();
   if(closed||!Array.isArray(rows))return;
   probe(0);
   if(lead&&host)rows=rows.filter(([,data])=>!data?.host||data.host===host);
   if(wire&&wire===JSON.stringify(signals))dirty=false;
   const current=n>latestResponse,received=performance.now();
   if(current){
     latestResponse=n;sequenced=r.headers?.get?.('x-rift-relay')==='12';
     edge=sequenced&&r.headers?.get?.('x-rift-fast')==='1';
     duplex=edge&&(!!regionalSocket||r.headers.get('x-rift-socket')==='1');
     canHold=edge&&r.headers.get('x-rift-resume')==='15';
     delay=Math.round(received-now);errors=0;backoff=0;roomPreferred=false;needsHTTP.clear()
     if(lead&&stats)stats.rtt=delay;
   }
   for(const [uid,data,sdp,info] of rows){
    if(!lead&&lease.change&&uid==='lead'&&/^[a-f0-9]{24}$/.test(data?.host)){
      if(data.handoff||data.depart){
        if(claim&&data.granted&&data.handoff===id){
          stop();lease.change({promoted:true,key:successor,snapshot:data});return
        }
        if(current){retired=true;wake()}
        continue
      }
      if(current&&host&&host!==data.host){
        stop(true);lease.change({migrated:true,id,key,host:data.host,snapshot:data});return
      }
      if(current){host=data.host;retired=false}
    }
    if(current)register(uid,info,r.headers?.get?.('x-rift-pop'),received);
    const peer=peers.get(uid);if(peer)peer.alive=received;
    if(current&&lead&&data?.needRelay){needsHTTP.add(uid);if(data.preferRoom===1)roomPreferred=true}
    if(peer&&current&&lead){peer.requested=!!data?.needRelay;peer.seeking=data?.tryBridge===1}
    if(sdp?.[id]?.type)signal(uid,sdp[id]).catch(()=>{});
    if(current)bridge.signal(uid,sdp?.[id]?.via,received);
    // roomSession drops stale sequence numbers independently for each peer.
    ingest(uid,data,'http')
   }
   if(current){collect(rows,received);refresh(received)}
  }catch(err){
    probe(1);
    if(!closed&&n>latestResponse&&now>=backoff){
      errors++;backoff=performance.now()+Math.min(2200,85*2**Math.min(5,errors-1));
      if(!direct)status({err:true,online,delay:0})
    }
  }finally{
    clearTimeout(timeout);pending.delete(control);
    if(!closed)schedule()
  }
 }
 function pump(now){
  if(closed)return;
  if(repeatAt&&now>=repeatAt){
    repeatAt=0;
    if(rtcReady('lead',now)&&now-sent>=15)urgent=true
  }
  if(now-lastCheck>60){
    lastCheck=now;
    if(!lead){
      const was=pick.explore;
      pick.tick(now);
      if(pick.explore!==was){dirty=true;schedule()}
    }
    bridge.tick(now,online,pick?.explore);
    if(direct){for(const uid of roster?.()||[])if(!fastPeer(uid,now)){wake();break}}
    else if(edge)refresh(now)
  }
  if(!direct&&edge&&online){
    if(duplex)stream(now);
    exchange(now)
  }else if(socket)dropSocket();
  if(relayUrgent&&!direct&&pending.size<capacity()&&(!lead||online)&&now>=Math.max(lastStart+spacing(),backoff)){
    clearTimeout(timer);pulse()
  }
  sendPeers(now)
 }
 function sendPeers(now){
  // Coalesce simultaneous volleys into one world update. Each guest may
  // still send an input on its very next frame.
  if(now-sent<(urgent?(lead?12:0):40))return;
  const burst=urgent,backup=!lead&&pick.standby(now);
  sent=now;urgent=false;let data=null,raw=null,packed=null;
  for(const link of peers.values())if(link.channel?.readyState==='open'&&link.channel.bufferedAmount<30000){
   try{
     // Keep a slow direct link warm for recovery, and race every shot.
     if(!burst&&(lead?link.standby&&link.tick===link.lastTick:backup)&&now-(link.lastSent||0)<110)continue;
     link.lastTick=link.tick;
     link.lastSent=now;
     if(!data){
       data=get();
       if(!lead){data.assist=1;if(backup)data.back=1;if(directEcho)data.echo=directEcho}
       else if(data.a){data.stamp=Math.round(now);data.heard=data.a.map(u=>peers.get(u[0])?.tick||0)}
     }
     const msg=lead&&link.modern?(packed??=broadcast(data)):(raw??=JSON.stringify(data));
     link.channel.send(msg)
   }catch{}
  }
  let sealed;
  bridge.transmit(()=>{
    data??=get();
    if(!lead)return JSON.stringify({...data,vEcho:bridge.reply()});
    return sealed??=broadcast({...data,vstamp:Math.round(now),viaHeard:data.a?.map(u=>bridge.heard(u[0]))})
  },now)
 }
 function stop(silent=false){
   if(closed)return;closed=true;clearTimeout(timer);
   bridge.close();dropSocket();for(const c of pending)c.abort();
   for(const c of flights)c.abort();boxes.clear();
   for(const p of peers.values())p.pc.close();
   if(!silent)fetch(base+'/link',{method:'POST',redirect:'error',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({room,id,key,leave:true,version:12}),keepalive:true}).catch(()=>{})
 }
 if(!lead)signal('lead',null).catch(()=>{});
 timer=setTimeout(pulse,20);return {id,pump,stop,prioritize}
}
