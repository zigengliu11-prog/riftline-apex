'use strict';
// node fallback23.cjs [game URL] [fallback23label]
// Two Chrome processes. Default hides RTC. FALLBACK23_RTC=throw fails
// its constructor. FALLBACK23_RTC=peerjs blocks PeerJS but allows RTC.
// Observe WebSocket traffic and gameplay at each browser's API boundaries.
// No URLs, IDs, ICE candidates, socket bodies or exception text in the output.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
process.chdir(__dirname);
const input=process.argv[2]||'http://127.0.0.1:4173/';
const label=process.argv[3]||'fallback23';
const validLabel=/^fallback23[A-Za-z0-9_-]{0,35}$/.test(label);
const rtcMode=process.env.FALLBACK23_RTC||'absent';
const local=url=>['localhost','127.0.0.1','[::1]'].includes(url.hostname);
const clock=()=>performance.now(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const browsers=[];
const report={version:23,utc:new Date().toISOString(),ok:false,stage:'configuration',
  rtcMode:['throw','peerjs','direct'].includes(rtcMode)?rtcMode:'absent',httpRelay:0,peerjsBlocked:0,errors:0,documents:[],
  sockets:[],ms:{},joined:null,shots:null,screenshots:[]};
function web(value){
 const u=new URL(value);
 assert(!u.username&&!u.password);
 assert(u.protocol==='https:'||(u.protocol==='http:'&&local(u)));
 return u
}
function invitation(value,base){
 const u=web(value);
 assert(u.origin===base.origin&&u.pathname===base.pathname);
 assert(/^#p23-[a-f0-9]{24}-4-[a-f0-9]{32}$/i.test(u.hash));
 return u
}
// Count transport frames independently. Never store the envelope, channel
// or recipient, and never examine the contents of the encrypted payload.
function wire(payload,sending){
 if(Buffer.isBuffer(payload))payload=payload.toString('utf8');
 if(typeof payload!=='string'||payload.length>200000)return;
 try{
   const raw=JSON.parse(payload),m=sending?raw:raw?.message;
   if(m?.v===23&&typeof m.t==='string'&&typeof m.d==='string')return m.t
 }catch{}
}
// This function also runs in each browser. Only sequence numbers, actor
// count and shot evidence cross the test binding. No raw data or IDs.
function decode(payload,kind,rtc=false){
 if(typeof payload!=='string')payload=new TextDecoder().decode(payload);
 if(typeof payload!=='string'||payload.length>98000)return;
 try{
   const envelope=JSON.parse(payload);
   if(!rtc&&(envelope?.t??envelope?.type)!==kind)return;
   if(!rtc&&envelope.from!==undefined&&!(kind==='i'?/^[a-f0-9]{24}$/.test(envelope.from):envelope.from==='lead'))return;
   const body=rtc?envelope:envelope.d??envelope.data??envelope.packet;
   const p=typeof body==='string'?JSON.parse(body):body;
   if(p?.proto!==12||!Number.isSafeInteger(p.n)||p.n<1)return;
   if(kind==='i'){
     if(!Array.isArray(p.c))return;
     const aimed=[];
     for(const c of p.c)if(Array.isArray(c)&&c[1]==='f'&&c[2]&&Number.isSafeInteger(c[0])&&c[0]>0)aimed.push(c[0]);
     return {n:p.n,aimed}
   }
   if(!Array.isArray(p.a)||!Number.isFinite(p.t))return;
   const idx=p.a.findIndex(row=>/^[a-f0-9]{24}$/.test(row?.[0]));
   if(idx<0||!p.a.some(row=>row?.[0]==='lead'))return;
   const row=p.a[idx],closed=row[24],mask=row[25],rays=[];
   for(const e of Array.isArray(p.e)?p.e:[]){
     // Compressed host rays carry the actor index at 1 and CID at 8.
     const cid=Array.isArray(e)&&e[1]===idx?e[8]:
       e?.type==='ray'&&e.from===row[0]?e.cid:null;
     if(Number.isSafeInteger(cid)&&cid>0)rays.push(cid)
   }
   return {n:p.n,t:p.t,actors:p.a.length,closed,mask,rays,x:row[4],z:row[6],people:p.a.filter(u=>u?.[0]==='lead'||/^[a-f0-9]{24}$/.test(u?.[0])).length}
 }catch{}
}
function counter(){
 // Receive cursors and shot IDs are local to this test and never serialized.
 const side=()=>({tx:0,rx:0,aimed:new Set(),masks:new Set(),rays:new Set(),
   commands:new Set(),states:new Set(),actors:0,progress:0,at:-1});
 const host=side(),guest=side(),triggers=new Map(),receipts=new Map();let initial=null,distance=0,humans=0;
 function observe(isGuest,sending,payload,decoded=false){
   const kind=isGuest===sending?'i':'s',p=decoded?payload:decode(payload,kind);
   if(!p)return false;
   const a=isGuest?guest:host;
   if(kind==='i'){
     a.commands.add(p.n);
     for(const cid of p.aimed){a.aimed.add(cid);if(isGuest&&!triggers.has(cid))triggers.set(cid,clock())}
   }else{
     a.states.add(p.n);
     a.actors=p.actors;
     if(p.t>a.at){a.at=p.t;a.progress++}
     const {closed,mask}=p;
     if(isGuest&&Number.isFinite(p.x)&&Number.isFinite(p.z)){
       if(!initial)initial=[p.x,p.z];
       distance=Math.max(distance,Math.hypot(p.x-initial[0],p.z-initial[1]));humans=Math.max(humans,p.people)
     }
     if(Number.isSafeInteger(closed)&&Number.isInteger(mask)){
       for(let b=0;b<32&&b<closed;b++)if((mask>>>b)&1)a.masks.add(closed-b)
     }
     for(const cid of p.rays)a.rays.add(cid);if(isGuest)for(const [cid,at] of triggers)if(!receipts.has(cid)&&a.masks.has(cid)&&a.rays.has(cid))receipts.set(cid,Math.round(clock()-at))
   }
   a[sending?'tx':'rx']++;return true
 }
 function results(){
   const common=(a,...sets)=>[...a].filter(id=>sets.every(s=>s.has(id))).length;
   const aimed=[guest.aimed,host.aimed];
   const ack=[host.masks,guest.masks],rays=[host.rays,guest.rays];
   return {ms:[...receipts.values()],meters:+distance.toFixed(2),humans,tx:guest.tx,rx:guest.rx,hostTx:host.tx,hostRx:host.rx,actors:guest.actors,
      progress:guest.progress,matchedInputs:common(guest.commands,host.commands),
      matchedSnapshots:common(host.states,guest.states),aimed:guest.aimed.size,
      receivedByHost:common(...aimed),confirmed:common(...aimed,...ack),
      ray:common(...aimed,...rays),confirmedRays:common(...aimed,...ack,...rays)}
 }
 return {observe,results}
}
function setup({guest,mode},project){
 const audit=window.__fallbackAudit={inputs:0,joinClicks:0,codeEdits:0,rtcAttempts:0,rtcSends:0,copied:false};
 if(mode!=='peerjs'&&mode!=='direct')for(const key of ['RTCPeerConnection','webkitRTCPeerConnection','mozRTCPeerConnection']){
   const value=mode==='throw'?function(){audit.rtcAttempts++;throw new DOMException('No WebRTC','NotSupportedError')}:undefined;
   Object.defineProperty(window,key,{value,configurable:false,writable:false})
 }
 function observe(sending,rtc,data){
   try{
     const packet=project(data,guest===sending?'i':'s',rtc);
     if(packet)window.__fallbackAccept(rtc,sending,packet).catch(()=>{})
   }catch{}
 }
 // Keep the native arguments, outputs and original promises intact. Only
 // project successful operations, never read or transfer any key or IV.
 for(const op of ['encrypt','decrypt']){
   const native=SubtleCrypto.prototype[op],sending=op==='encrypt';
   SubtleCrypto.prototype[op]=function(algorithm,key,data){
     const done=native.apply(this,arguments);
     done.then(value=>observe(sending,false,sending?data:value),()=>{});
     return done
   }
 }
 if(window.RTCDataChannel){
   const seen=new WeakSet(),native=RTCDataChannel.prototype.send;
   RTCDataChannel.prototype.send=function(payload){
     if(!seen.has(this)){
       seen.add(this);
       this.addEventListener('message',e=>observe(false,true,e.data))
     }
     if(window.__breakDirect)return;
     const result=native.apply(this,arguments);
     audit.rtcSends++;observe(true,true,payload);return result
   }
 }
 if(guest){
   for(const name of ['mousedown','keydown','click','input','paste'])document.addEventListener(name,event=>{
     if(event.isTrusted)audit.inputs++;
     if(name==='click'&&event.target.closest?.('#play,#friendJoin'))audit.joinClicks++;
     if((name==='input'||name==='paste')&&event.target.id==='friendCode')audit.codeEdits++
   },true)
 }else{
   const native=Clipboard.prototype.writeText;
   Clipboard.prototype.writeText=async function(value){
     const result=await native.apply(this,arguments);
     if(/^https?:\/\//.test(value)&&/#p23-/i.test(value))audit.copied=true;
     return result
   }
 }
}
function initScript(guest,mode){
 return '('+setup+')('+JSON.stringify({guest,mode})+',('+decode+'));'
}
async function launch(chromium,guest){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio',
   '--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding',
   '--disable-backgrounding-occluded-windows']});
 browsers.push(browser);
 const ctx=await browser.newContext({viewport:{width:1440,height:810},
   permissions:guest?[]:['clipboard-write','clipboard-read']});
 if(rtcMode==='peerjs'){
   const signaling=u=>/(^|\.)peerjs\.com$/i.test(u.hostname);
   await ctx.route(signaling,r=>{report.peerjsBlocked++;return r.abort('connectionrefused')});
   await ctx.routeWebSocket(signaling,s=>{report.peerjsBlocked++;return s.close({code:1008})})
 }
 ctx.on('request',req=>{
   if(/^https?:/.test(req.url())&&/(?:^|\/)link(?:-fast|-ws)?\/?$/.test(new URL(req.url()).pathname))report.httpRelay++
 });
 const page=await ctx.newPage();
 page.on('pageerror',()=>report.errors++);
 page.on('websocket',s=>{
   const u=new URL(s.url());
   const protocol=u.protocol==='wss:'?'wss':u.protocol==='ws:'&&local(u)?'loopback-ws':'unrecognized';
   const info={signaling:u.hostname==='0.peerjs.com',side:guest?'guest':'host',protocol,tx:0,rx:0,gameTx:0,gameRx:0};
   report.sockets.push(info);
   s.on('framesent',e=>{
     const type=wire(e.payload,true);
     if(type)info.tx++;
     if(type===(guest?'i':'s'))info.gameTx++
   });
   s.on('framereceived',e=>{
     const type=wire(e.payload,false);
     if(type)info.rx++;
     if(type===(guest?'s':'i'))info.gameRx++
   })
 });
 await page.exposeFunction('__fallbackAccept',(rtc,sending,packet)=>{
   (rtc?direct:backup).observe(guest,sending,packet,true)
 });
 await page.addInitScript({content:initScript(guest,rtcMode)});
 return page
}
async function navigate(p,url){
 const t=clock(),response=await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:65000});
 assert(response?.ok());
 const build=response.headers()['x-rift-build'];
 if(build)assert(build==='23');
 await p.waitForSelector('#boot',{state:'hidden',timeout:35000});
 assert(await p.evaluate(mode=>!!window.__fallbackAudit&&Boolean(window.RTCPeerConnection)===(mode!=='absent'),rtcMode));
 report.documents.push({status:response.status(),header23:build==='23',navigationToBootMs:Math.round(clock()-t)});
 return web(p.url())
}
async function screenshot(page,name){
 const file=label+'-'+name+'.jpg';
 assert(!await page.evaluate(()=>/[a-f0-9]{24}/i.test(document.body.innerText)));
 await page.screenshot({path:file,type:'jpeg',quality:88,mask:[page.locator('#linkText,#friendCode')]});
 report.screenshots.push(file)
}
async function waitFor(predicate,timeout){
 const end=clock()+timeout;
 while(clock()<end){
   if(await predicate())return;
   await sleep(70)
 }
 throw Error('Timeout')
}
async function check(){
 const base=web('https://example.test/game/');
 const fragment='#p23-'+'0'.repeat(24)+'-4-'+'0'.repeat(32);
 invitation(base+'?v=23'+fragment,base);
 assert.throws(()=>invitation(base+fragment.slice(0,-1),base));
 assert.throws(()=>invitation('https://different.test/game/'+fragment,base));
 const frame={v:23,t:'s',d:'opaque'};
 assert.equal(wire(JSON.stringify(frame),true),'s');
 assert.equal(wire(Buffer.from(JSON.stringify({message:frame})),false),'s');
 assert.equal(wire(JSON.stringify(frame),false),undefined);
 const game=counter(),id='1'.repeat(24);
 const input=n=>JSON.stringify({from:id,t:'i',d:JSON.stringify({n,proto:12,c:[[7,'f',true]]})});
 const output=(n,mask,cid)=>{
   const row=[id];row[24]=8;row[25]=mask;
   const a=[['lead'],row,...Array.from({length:10},(_,i)=>['bot'+i])];
   return JSON.stringify({from:'lead',t:'s',d:JSON.stringify({n,proto:12,a,t:n/30,e:[[3,1,1,1,0,0,0,0,cid]]})})
 };
 assert.deepEqual(decode(Buffer.from(input(1)),'i'),decode(JSON.parse(input(1)).d,'i',true));
 assert.deepEqual(decode(Buffer.from(output(3,1,8)),'s'),decode(JSON.parse(output(3,1,8)).d,'s',true));
 assert(!JSON.stringify(decode(output(3,1,8),'s')).includes(id));
 assert(!game.observe(true,false,input(1)));
 assert(!game.observe(false,true,'invalid'));
 for(const guest of [true,false]){
   assert(game.observe(guest,guest,input(2)));
   assert(game.observe(guest,!guest,output(3,1,8)))
 }
 assert.equal(game.results().confirmedRays,0);
 assert(game.observe(false,true,output(4,2,7)));
 assert.equal(game.results().confirmedRays,0);
 assert(game.observe(true,false,Buffer.from(output(4,2,7))));
 assert.equal(game.results().confirmedRays,1);
 assert.equal(game.results().matchedSnapshots,2);
 assert.equal(game.results().actors,12);
 // Exercise the exact injected source against offline API doubles. No
 // actual browser, real keys or game endpoint are involved in this check.
 const vm=require('node:vm');
 for(const guest of [false,true]){
   const evidence=[];
   class SubtleCrypto{
     async encrypt(){return new Uint8Array()}
     async decrypt(){return Buffer.from(guest?output(3,1,8):input(1))}
   }
   class RTCDataChannel{
     addEventListener(event,handler){this.receive=handler}
     send(){}
   }
   const env={TextDecoder,DOMException,SubtleCrypto,RTCDataChannel,RTCPeerConnection:class {},
     Clipboard:class {},document:{addEventListener(){}},
     __fallbackAccept:async(...args)=>{evidence.push(args)}};
   env.window=env;
   vm.runInNewContext(initScript(guest,rtcMode),env);
   assert.equal(Boolean(env.RTCPeerConnection),rtcMode!=='absent');
   if(rtcMode==='throw')assert.throws(()=>new env.RTCPeerConnection(),{name:'NotSupportedError'});
   const sample=guest?input(1):output(3,1,8);
   const api=new SubtleCrypto();
   await api.encrypt(null,null,Buffer.from(sample));
   await api.decrypt();
   if(useRTC){
     const channel=new RTCDataChannel();
     channel.send(JSON.parse(sample).d);
     channel.receive({data:JSON.parse(guest?output(3,1,8):input(1)).d})
   }
   assert.equal(evidence.length,useRTC?4:2);
   assert(!JSON.stringify(evidence).includes(id));
   assert.equal(evidence[0][1],true);assert.equal(evidence[1][1],false);
   if(useRTC)assert(evidence[2][0]&&evidence[3][0])
 }
 console.log('PASS',rtcMode,'invite, transport envelopes, API observers, 12 seats, receipt mask, compressed rays and missing guest response. No browser or network.')
}
const backup=counter(),direct=counter(),useRTC=rtcMode==='peerjs'||rtcMode==='direct',game=useRTC?direct:backup;
async function main(){
 assert(validLabel&&['absent','throw','peerjs','direct'].includes(rtcMode));
 if(input==='--check')return check();
 const url=web(input);assert(!url.hash);
 const {chromium}=require('playwright');
 report.stage='host boot';
 const host=await launch(chromium,false),base=await navigate(host,url);
 const guest=await launch(chromium,true);
 await host.bringToFront();await host.fill('#name','Aster');
 const map=await host.locator('#mapTitle').textContent();
 report.stage='host creation and clipboard';
 await host.click('#friends',{timeout:10000});
 const start=clock();
 await host.click('#friendHost',{timeout:10000});
 await host.waitForFunction(()=>window.__fallbackAudit.copied,null,{timeout:16000});
 const invite=invitation(await host.evaluate(()=>navigator.clipboard.readText()),base);
 report.ms.createAndCopy=Math.round(clock()-start);
 report.stage='guest navigation';
 await guest.bringToFront();
 const began=clock(),arrived=await navigate(guest,invite);
 assert(arrived.origin===base.origin);
 // No guest interaction before live, bidirectional traffic and scene entry.
 report.stage=useRTC?'automatic join with PeerJS blocked and RTC synchronization':'automatic guest join and WebSocket synchronization';
 await waitFor(async()=>{
   const s=game.results();
   if(s.matchedInputs<3||s.matchedSnapshots<3||s.progress<2||s.actors!==12)return false;
   return guest.evaluate(()=>document.getElementById('home')?.hidden&&document.getElementById('boot')?.hidden&&document.getElementById('layer')?.hidden)
 },35000);
 report.ms.navigationToRoom=Math.round(clock()-began);
 report.joined={...game.results(),...await guest.evaluate(()=>window.__fallbackAudit)};
 assert(report.joined.inputs===0&&report.joined.joinClicks===0&&report.joined.codeEdits===0);
 assert((await guest.locator('#mapTitle').textContent())===map);
 console.log('Automatic join passed, no guest interaction.',JSON.stringify(report.ms));
 await screenshot(guest,'joined');
 report.stage='blackhole RTC, keep same room';
 const interrupted=clock();
 await Promise.all([host,guest].map(p=>p.evaluate(()=>{window.__breakDirect=true})));
 await waitFor(()=>backup.results().matchedSnapshots>=4&&backup.results().matchedInputs>=4,18000);
 report.ms.fallback=Math.round(clock()-interrupted);
 console.log('Switched to encrypted relay',report.ms.fallback);
 await guest.mouse.move(720,405);await guest.mouse.click(720,405);
 await guest.waitForTimeout(300);await guest.mouse.down({button:'right'});
 await guest.keyboard.down('d');await guest.waitForTimeout(175);
 await guest.mouse.down();await guest.waitForTimeout(780);
 await guest.mouse.up();await guest.mouse.up({button:'right'});await guest.keyboard.up('d');
 await waitFor(()=>backup.results().confirmedRays>0,7000);
 await guest.waitForTimeout(1250);
 report.onBackup=backup.results();
 assert(report.onBackup.humans===2&&report.onBackup.aimed===report.onBackup.confirmedRays);
 console.log('Relay shots',report.onBackup.aimed,report.onBackup.confirmedRays);
 report.stage='recover same RTC';
 const recovered=clock(),previous=direct.results();
 await Promise.all([host,guest].map(p=>p.evaluate(()=>{window.__breakDirect=false})));
 await waitFor(()=>direct.results().matchedSnapshots-previous.matchedSnapshots>=4,10000);
 report.ms.recovery=Math.round(clock()-recovered);
 await guest.waitForTimeout(850);
 report.stage='guest ADS and fire';
 await guest.waitForTimeout(340);await guest.keyboard.down('w');await guest.mouse.down({button:'right'});
 await guest.waitForTimeout(180);await guest.mouse.down();await guest.waitForTimeout(820);
 await guest.mouse.up();await guest.mouse.up({button:'right'});await guest.keyboard.up('w');
 await waitFor(()=>game.results().confirmedRays>0,7000);
 await guest.waitForTimeout(1400);
 report.shots={...game.results(),...await guest.evaluate(()=>window.__fallbackAudit)};
 assert(report.shots.meters>0.15&&report.shots.humans===2&&report.shots.aimed>0&&report.shots.joinClicks===0&&report.shots.codeEdits===0);
 await screenshot(host,'host');
 report.stage='network checks';
 assert(!report.httpRelay&&!report.errors);
 report.host=await host.evaluate(()=>window.__fallbackAudit);
 if(rtcMode==='direct')assert(report.host.rtcSends>0&&report.shots.rtcSends>0&&direct.results().confirmedRays===report.shots.aimed);
 if(!useRTC)assert(report.host.rtcSends===0&&report.shots.rtcSends===0);
 for(const side of ['host','guest'])assert(report.sockets.some(s=>s.side===side&&s.protocol!=='unrecognized'&&
   (rtcMode==='direct'?s.signaling:useRTC?s.tx>0&&s.rx>0:s.gameTx>=3&&s.gameRx>=3)));
 report.ok=true;report.stage='done';
 console.log('PASS two independent Chrome processes, automatic join, '+(useRTC?'WebRTC '+rtcMode:'encrypted fallback without RTC')+', aimed shots with matching host confirmation and ray.',JSON.stringify(report.shots))
}
main().catch(e=>{
 console.error('FAIL',report.stage,e.name);
 process.exitCode=1
}).finally(async()=>{
 await Promise.allSettled(browsers.map(b=>b.close()));
 if(validLabel&&input!=='--check'){
   report.lastTraffic=game.results();
   report.rtc=direct.results();report.backup=backup.results();
   fs.writeFileSync(label+'.json',JSON.stringify(report,null,2)+'\n')
 }
});
