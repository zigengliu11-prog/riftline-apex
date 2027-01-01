// Playwright initScript. No credentials, SDP, addresses or identifiers are kept.
({slot,full,profile,burst,options,hitOnly})=>{
 const net=window.probe={rows:[],fail:0,rtt:[],delivered:0,dropped:0,wire:0,body:0,packet:0,rtc:0,rtcRx:0,rtcActive:new Set,ready:0,active:false,role:slot,full,profile};
 const {assist=[],raw=false,outage=null}=options;
 net.bridge=false;net.rejectionNotices=0;net.unconfirmedNotices=0;
 const blocked=assist.includes(slot);
 net.outage=outage?.seats.includes(slot)?{at:outage.at,ms:outage.ms}:null;
 const drops=net.drops={tx:0,rx:0,http:0};
 const channels=net.channels={blocked,blockedTx:0,blockedRx:0,directTx:0,directRx:0,bridgeTx:0,bridgeRx:0};
 // Record every trigger, even when combat() inhibits firing after a stall.
 // --raw is only for comparison with older tests that bypassed this guard.
 const cids=net.cids=[],reasons=net.reasons=[];
 net.trigger=(session,aim,view,playerTime)=>{
   const paused=!raw&&session.interrupted;
   const cid=paused?null:session.command('f',aim,undefined,view,playerTime);
   cids.push(cid??null);
   reasons.push(paused?'interrupted':cid==null?'command':null)
 };
 net.arm=start=>{baseClock=start-performance.timeOrigin};
 const inGap=()=>{
   if(!net.outage)return false;
   const t=performance.now()-baseClock;
   return t>=net.outage.at&&t<net.outage.at+net.outage.ms
 };
 async function cutHTTP(){
   drops.http++;
   const left=net.outage.at+net.outage.ms+baseClock-performance.now();
   if(left>0)await nap(left);
   throw new TypeError('Simulated network interruption')
 }
 let rtcBytes=0,rtcRxBytes=0,httpBytes=0;
 const encoder=new TextEncoder();
 const bytes=x=>typeof x==='string'?encoder.encode(x).length:(x?.byteLength??x?.size??0);
 const sim=profile[0]>0;
 const nap=t=>new Promise(r=>setTimeout(r,t));
 let state=853981+slot*987;
 const rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
 const lag=()=>Math.max(0,profile[0]/2+profile[1]*(2*rand()-1));
 const real=window.fetch.bind(window),http=new Map(),deliveredBy=new Map();
 // The bridge accepts decrypted messages asynchronously after the data
 // channel handler returns. Never label an unobserved delivery as HTTP.
 let ingress='unknown',channelPath='unknown',peerConnection=null;
 const httpPaths=p=>/^\/link(?:-[a-z][a-z0-9_-]{0,15}|[0-9]{1,3})?$/.test(p)?p:p.startsWith('/link')?'/link*':'other';
 const injected={};
 function delaySample(path,side,dt){
   if(!sim||!net.active)return;
   (injected[path]??={tx:[],rx:[]})[side].push(Math.round(dt*10)/10)
 }
 // Keep the V14 RAF cursor measurement. Separate timestamps below mark the
 // instant game code first ACCEPTS a newer cursor on each transport.
 let ackCursor=0,baseClock=Infinity;
 Object.defineProperty(net,'current',{get(){return ingress}});
 const ackArrival=[],httpHints=new Map();
 function observeAck(path){
   if(!net.active||!slot)return;
   const ack=window.inspectGame?.session?.me?.ack;
   if(!Number.isSafeInteger(ack)||ack<=ackCursor)return;
   ackCursor=ack;
   ackArrival.push([ack,Math.round(performance.now()-baseClock),(path==='unknown'?httpHints.get(ack):path)??'unknown'])
 }
 // HTTP delays bracket the actual fetch; socket delays surround each send
 // and message dispatch. Count JSON payload bytes, not TLS overhead.
 window.fetch=async (url,opt)=>{
   const u=new URL(url?.url||url,location.href);
   if(!/^https?:$/.test(u.protocol)||!u.pathname.startsWith('/link'))return real(url,opt);
   const endpoint=httpPaths(u.pathname);
   const t=performance.now(),body=opt?.body;
   if(typeof body==='string'){
     let obj;
     try{obj=JSON.parse(body)}catch{}
     if(obj?.leave)return real(url,opt);
     net.body=Math.max(net.body,body.length);
     if(obj?.wire)net.wire=Math.max(net.wire,JSON.stringify(obj.wire).length);
     if(obj?.packet)net.packet=Math.max(net.packet,JSON.stringify(obj.packet).length);
   }
   if(!http.has(endpoint))http.set(endpoint,{network:[],total:[],pops:{},hits:0,rows:0,ok:0,fail:0,tx:0,txBytes:0,rxBytes:0});
   const data=http.get(endpoint);
   if(net.active){const len=bytes(body);httpBytes+=len;data.txBytes+=len;data.tx++}
   try {
     if(sim)await nap(lag());
     if(inGap())await cutHTTP();
     const begin=performance.now();
     delaySample(endpoint,'tx',begin-t);
     const res=await real(url,opt);
     const returned=performance.now(),elapsed=returned-begin;
     if(sim)await nap(lag());
     if(inGap())await cutHTTP();
     delaySample(endpoint,'rx',performance.now()-returned);
     if(!res.ok)net.fail++;
     if(net.active){
       if(res.ok)data.ok++;else data.fail++;
       const pop=res.headers.get('x-rift-pop');
       if(/^[A-Z]{3}[0-9]?$/.test(pop||''))data.pops[pop]=(data.pops[pop]||0)+1;
       data.network.push(Math.round(elapsed));
       data.total.push(Math.round(performance.now()-t));net.rtt.push(data.total.at(-1))
     }
     const read=res.json.bind(res);
     res.json=async()=>{
       const list=await read();
       if(inGap())await cutHTTP();
       if(net.active){
         data.rxBytes+=bytes(JSON.stringify(list));
         const rows=Array.isArray(list)?list:list?.rows;
         net.rows.push(rows?.length||0);
         if(rows?.length){
           data.hits++;data.rows+=rows.length;
           for(const row of rows){
             const packet=row?.[1];
             if(!slot){
               if(Array.isArray(packet?.c))for(const cmd of packet.c)if(cmd?.[1]==='f')deliveredBy.set(row[0]+':'+cmd[0],endpoint);
               if(packet?.retry?.[1]==='f')deliveredBy.set(row[0]+':'+packet.retry[0],endpoint)
             }else if(Array.isArray(packet?.a)){
               const me=window.inspectGame?.session?.me;
               const cursor=packet.a.find(a=>a?.[0]===me?.id)?.[23];
               if(Number.isSafeInteger(cursor)&&cursor>ackCursor&&!httpHints.has(cursor))httpHints.set(cursor,endpoint)
             }
           }
         }
         // The caller consumes a resolved response.json() in a microtask.
         // Sample the accepted ACK after that continuation, never on headers.
         queueMicrotask(()=>{
           ingress='http';channelPath=endpoint;
           queueMicrotask(()=>{
             if(slot)observeAck(endpoint);
             ingress='unknown';channelPath='unknown'
           })
         })
       }
       return list
     };
     return res
   }catch(e){net.fail++;if(net.active)data.fail++;throw e}
 };
 const hide=key=>{if(key in window)Object.defineProperty(window,key,{value:undefined,configurable:true})};
 if(profile[3])for(const k of ['RTCPeerConnection','webkitRTCPeerConnection','mozRTCPeerConnection'])hide(k);
 if(profile[4])for(const k of ['WebSocket','WebTransport','EventSource'])hide(k);
 // Observe only a guest's selected ICE path at the end. The browser's ICE
 // check excludes the synthetic application lag. Never export peer metadata.
 if(slot&&window.RTCPeerConnection?.prototype?.createDataChannel){
   const proto=window.RTCPeerConnection.prototype,create=proto.createDataChannel;
   proto.createDataChannel=function(...args){peerConnection=this;return create.apply(this,args)}
 }
 async function icePing(){
   if(!peerConnection)return null;
   try{
     const report=await peerConnection.getStats();
     for(const row of report.values())if(row.type==='transport'&&row.selectedCandidatePairId){
       const s=report.get(row.selectedCandidatePairId)?.currentRoundTripTime;
       if(Number.isFinite(s))return Math.round(s*10000)/10
     }
   }catch{}
   return null
 }
 // Socket instrumentation preserves ordered WebSocket delivery even with
 // jitter. RTC is the game's lossy unordered channel. Count a message once
 // even when a consumer registers more than one listener.
 const ws=net.ws={created:0,opened:0,closed:0,errors:0,tx:0,rx:0,txBytes:0,rxBytes:0};
 const wsLive=new Set;
 function instrumentChannel(proto,route){
   const rtc=route==='rtc',send=proto.send,desc=Object.getOwnPropertyDescriptor(proto,'onmessage');
   const path=channel=>rtc?(channel.label==='squad-bridge'?'bridge':'rtc'):httpPaths(new URL(channel.url,location.href).pathname);
   const order=new WeakMap(),seen=new WeakMap();
   const transmit=(channel,side,fn)=>{
     const suffix=side==='tx'?'Tx':'Rx';
     if(rtc&&blocked&&channel.label==='squad'){channels['blocked'+suffix]++;return}
     if(inGap()){drops[side]++;return}
     const go=()=>{
       if(inGap()){drops[side]++;return}
       if(rtc&&net.active)channels[(channel.label==='squad-bridge'?'bridge':'direct')+suffix]++;
       return fn()
     };
     if(!sim)return go();
     if(rtc&&rand()<profile[2]){net.dropped++;return}
     const queued=performance.now();
     let dt=lag();
     if(!rtc){
       let clock=order.get(channel);
       if(!clock)order.set(channel,clock={tx:0,rx:0});
       dt=Math.max(clock[side]-queued,dt);
       clock[side]=queued+dt
     }
     setTimeout(()=>{delaySample(path(channel),side,performance.now()-queued);go()},Math.ceil(dt))
   };
   if(send)proto.send=function(data){
     if(net.active){
       if(rtc){net.rtc++;rtcBytes+=bytes(data)}
       else {ws.tx++;ws.txBytes+=bytes(data)}
     }
     return transmit(this,'tx',()=>{if(!sim||this.readyState===(rtc?'open':1))return send.call(this,data)})
   };
   const deliver=(channel,fn,ev)=>{
     const invoke=()=>typeof fn==='function'?fn.call(channel,ev):fn.handleEvent(ev);
     const pending=seen.get(ev);
     if(pending){pending.push(invoke);return}
     const calls=[invoke];seen.set(ev,calls);
     return transmit(channel,'rx',()=>{
       if(net.active){
         if(rtc){net.rtcRx++;net.rtcActive.add(channel);rtcRxBytes+=bytes(ev.data)}
         else {ws.rx++;ws.rxBytes+=bytes(ev.data);wsLive.add(channel)}
       }
       const prior=ingress,previousPath=channelPath;
       channelPath=path(channel);ingress=channelPath==='bridge'?'bridge':route;
       try{for(const f of calls)f()}
       finally{observeAck(channelPath);ingress=prior;channelPath=previousPath;seen.delete(ev)}
     })
   };
   if(desc?.set)Object.defineProperty(proto,'onmessage',{configurable:true,get:desc.get,set(fn){
     desc.set.call(this,typeof fn==='function'?ev=>deliver(this,fn,ev):fn)
   }});
   const add=proto.addEventListener,remove=proto.removeEventListener,wrapped=new WeakMap();
   proto.addEventListener=function(type,fn,opt){
     if(type!=='message'||!fn)return add.call(this,type,fn,opt);
     if(!wrapped.has(fn))wrapped.set(fn,function(ev){return deliver(this,fn,ev)});
     return add.call(this,type,wrapped.get(fn),opt)
   };
   proto.removeEventListener=function(type,fn,opt){
     return remove.call(this,type,type==='message'?wrapped.get(fn)||fn:fn,opt)
   }
 }
 if(window.RTCDataChannel)instrumentChannel(RTCDataChannel.prototype,'rtc');
 if(window.WebSocket){
   instrumentChannel(WebSocket.prototype,'ws');
   window.WebSocket=new Proxy(window.WebSocket,{construct(target,args,newTarget){
     const ch=Reflect.construct(target,args,newTarget);
     ws.created++;
     ch.addEventListener('open',()=>ws.opened++);
     ch.addEventListener('close',()=>ws.closed++);
     ch.addEventListener('error',()=>ws.errors++);
     return ch
   }})
 }
 if(hitOnly)return;
 const q=(a,f)=>a.length?a.slice().sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*f))]:null;
 window.collect=async({duration,start,withShots})=>{
   const g=window.inspectGame,session=g.session,ui=g.ui,lead=session.lead;
   let frames=0,peak=0,peakNorm=0,peakX=0,life=0,stallMax=0,skips=0,hard=0,stops=0,matchGap=0,first=null,last=null,firstGame=null,latest=-1,recv=null,seatMin=12,seatMax=0,fullFor=0,broken=0;
   const seen=new Map(),gaps=[],frameTimes=[],points=[],paths={},maxX={},worstX={},shots={},choices={},people=new Set(),allLive=new Set(),ticks=[];
   let sent=0,fireAt=0,observed=0,ack=0,frameJumps=0,selfMax=0,own=null;
   const walk=g.walk;
   if(!session.me)throw Error('session not ready');
   const meName=session.me.name;
   const signal=(down,code)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true}));
   const use=(key,val)=>{if(choices[key]!==val){choices[key]=val;signal(val,key)}};
   // Same time axis in all contexts, indexed by T0..T11 instead of room ids.
   const track=[],triggers=[],acks=[],execution=[],paused={};
   let nextSample=0,visibilityLoss=0,priorUi=null;
   const labels=[];
   let slotByName=Object.create(null);
   for(let i=0;i<12;i++)slotByName['T'+i]=i;
   const elapsed=t=>Math.round(t-startTime);
   const timeNow=()=>Math.round(performance.now()-startTime);
   if(full)walk.player.yaw=Math.PI/2;
   const startTime=start-performance.timeOrigin;baseClock=startTime;
   const authority=lead&&session.match,notice=authority?.notice;
   if(lead&&typeof notice!=='function')throw Error('Missing host shot trace point');
   if(lead)authority.notice=function(ev){
     if(net.active&&ev.type==='ray'){
       const at=timeNow(),name=authority.units.find(u=>u.id===ev.from)?.name||'bot';
       shots[name]=(shots[name]||0)+1;
       const hint=deliveredBy.get(ev.from+':'+ev.cid);
       const route=name===meName?'local':ingress==='unknown'&&hint?'http':ingress;
       execution.push([name,ev.cid??null,at,route,channelPath!=='unknown'?channelPath:hint??route])
     }
     return notice.call(this,ev)
   };
   try{await new Promise((resolve,reject)=>{
     const run=t=>{
       try{
       if(t<startTime){requestAnimationFrame(run);return}
       if(first===null){
         first=t;last=t;firstGame=session.match.time;latest=firstGame;recv=t;
         net.active=true;net.dropped=0;
         net.go=true;net.elapsed=t;net.base=t;
       }
       const dt=t-last,ms=session.match,me=session.me,at=t-first,end=at>duration;
       if(!me||!ms){broken++;resolve();return}
       if(dt>0)frameTimes.push(dt);
       if(full&&me.hp){
         walk.player.yaw=Math.PI/2;walk.player.pitch=-.065;
         const dir=Math.sin((at/1000+.45)*1.1)>0;
         use('ShiftLeft',true);use('KeyW',dir);use('KeyS',!dir);
       }
       if(!end&&withShots&&at>850&&at<duration-2200&&at>fireAt&&me.hp>0){
         triggers.push(timeNow());
         net.trigger(session,false,g.view.time,g.view.playerTime);sent++;
         fireAt=burst?at+84+(sent%36===0?1450:0):at+495+slot%4*17;
       }
       if(lead&&ms!==authority)throw Error('Host restarted during timed measurement');
       // Keep the V12 next-frame observation as a separate comparison metric.
       while(observed<execution.length)execution[observed++].push(timeNow());
       if(!lead)observeAck('unknown');
       if(!lead&&Number.isSafeInteger(me.ack)&&me.ack>ack){ack=me.ack;acks.push([ack,timeNow()])}
       if(me.hp>0&&own&&own.life===me.life&&own.hp>0&&dt>0&&dt<40)
         selfMax=Math.max(selfMax,Math.hypot(me.x-own.x,me.z-own.z,me.y-own.y));
       own={x:me.x,y:me.y,z:me.z,hp:me.hp,life:me.life};
       let seats=0;const ids=new Set;
       for(const a of ms.units)if(!a.bot){seats++;ids.add(a.id);people.add(a.name)}
       seats=Math.min(seats,ids.size);
       seatMax=Math.max(seats,seatMax);seatMin=Math.min(seats,seatMin);
       if(seats===12)fullFor+=dt;
       if(ms.time!==latest){gaps.push(t-recv);recv=t;latest=ms.time}
       matchGap=Math.max(matchGap,t-recv);
       if(document.visibilityState!=='visible')visibilityLoss++;
       if(priorUi!==ui.net){labels.push([elapsed(t),ui.net]);priorUi=ui.net}
       // Sample display positions separately from the game's source snapshot.
       // One 20ms trace per client allows post-run lag and same-time comparisons.
       const sample=at>=nextSample?new Array(13).fill(null):null;
       if(sample){nextSample+=20;sample[0]=elapsed(t);sample[1+slot]=Math.round(me.x*1000)}
       const line=[Math.round(at),+(ms.time-firstGame).toFixed(3),+me.x.toFixed(2),seats];
       for(const a of ui.people||[]){
         if(a.bot||a.id===me.id)continue;
         const old=seen.get(a.id),key=a.name;
         if(a.hp>0)allLive.add(key);
         if(sample)sample[1+slotByName[key]]=Math.round(a.x*1000);
         if(old&&old.life===a.life&&a.hp>0&&old.hp>0&&dt>0){
           const d=Math.hypot(a.x-old.x,a.y-old.y,a.z-old.z),dx=Math.hypot(a.x-old.x,a.z-old.z);
           peak=Math.max(peak,d);peakX=Math.max(peakX,dx);
           maxX[key]=Math.max(maxX[key]||0,dx);
           paths[key]=(paths[key]||0)+dx;
           if(dx>=1)skips++;
           if(dx>=6)hard++;
           if(dt<40)peakNorm=Math.max(peakNorm,dx);
           if(dx<.0006*dt){
             old.still+=dt;
             if(old.still>=150&&old.still-dt<150)stops++;
             if(old.still>=150)paused[key]=(paused[key]||0)+dt;
             stallMax=Math.max(stallMax,old.still);worstX[key]=Math.max(worstX[key]||0,old.still)
           }else old.still=0;
           if(dx>=.7&&points.length<75)points.push([Math.round(at),key,+dx.toFixed(3),+dt.toFixed(2)]);
           if(dx>=1&&dt<=25)frameJumps++;
         }else if(old){old.still=0;if(a.life!==old.life)life++}
         seen.set(a.id,{x:a.x,y:a.y,z:a.z,life:a.life,hp:a.hp,still:old?.still||0});
         if(full&&frames%3===0)line.push([key,+a.x.toFixed(2),+a.y.toFixed(2)]);
       }
       if(sample)track.push(sample);
       if(full&&frames%3===0)ticks.push(line);
       frames++;last=t;
       if(end){net.active=false;net.go=false;return resolve()}
       requestAnimationFrame(run);
       }catch(e){reject(e)}
     };
     requestAnimationFrame(run);
   })}finally{if(lead)authority.notice=notice}
   if(full)for(const key of Object.keys(choices))use(key,false);
   const t=last-first,ms=session.match;
   const {bridge,rejectionNotices,unconfirmedNotices}=net;
   const out={slot,full,bridge,rejectionNotices,unconfirmedNotices,profile,cids,reasons,channels,drops,outage:net.outage,rtcBytes,httpBytes,track,triggers,acks,ackArrival,execution,paused,visibilityLoss,labels,finalAck:session.me?.ack??null,name:meName,seatMin,seatMax,fullFor:fullFor/t,distinct:people.size,others:allLive.size,teams:[0,1].map(i=>ms.units.filter(u=>!u.bot&&u.team===i).length),
     broken,life,seconds:t/1000,simTime:ms.time-firstGame,label:ui.net,
     hz:(frames-1)*1000/t,p95:q(frameTimes,.95),p99:q(frameTimes,.99),max:q(frameTimes,1),over25:frameTimes.filter(v=>v>=25).length,over50:frameTimes.filter(v=>v>=50).length,
     snaps:gaps.length,hzState:gaps.length*1000/t,gap95:q(gaps,.95),gapMax:Math.max(matchGap,q(gaps,1)||0),peak,peakX,peakNorm,skips,hard,frameJumps,stops,stallMax,selfMax,sent,shots,points,maxX,paths,worstX,ticks,
     rtcRxBytes,ws,wsTx:ws.tx,wsRx:ws.rx,wsPeers:wsLive.size,wsBytes:ws.txBytes,wsRxBytes:ws.rxBytes,
     injected:Object.fromEntries(Object.entries(injected).map(([k,v])=>[k,Object.fromEntries(['tx','rx'].map(side=>[side,{n:v[side].length,median:q(v[side],.5),p95:q(v[side],.95),max:q(v[side],1)}]))])),
     endpoints:Object.fromEntries([...http].map(([k,d])=>[k,{n:d.total.length,tx:d.tx,txBytes:d.txBytes,rxBytes:d.rxBytes,ok:d.ok,fail:d.fail,hits:d.hits,rows:d.rows,pops:d.pops,fetch50:q(d.network,.5),fetch95:q(d.network,.95),total50:q(d.total,.5),total95:q(d.total,.95),totalMax:q(d.total,1),samples:d.total}])),
     rtt50:q(net.rtt,.5),rtt95:q(net.rtt,.95),http:net.rtt.length,rowMin:q(net.rows,0),rowMax:q(net.rows,1),wire:net.wire,body:net.body,packet:net.packet,netFail:net.fail,rtcPeers:net.rtcActive.size,rtcRx:net.rtcRx,rtcTx:net.rtc,dropped:net.dropped};
   if(full){
     const gl=document.getElementById('v').getContext('webgl2');
     out.canvas=[gl.drawingBufferWidth,gl.drawingBufferHeight];
     out.gpu=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
   }
   out.iceRttMs=await icePing();
   return out
 }
}
