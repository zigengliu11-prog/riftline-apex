'use strict';
// node friends22.cjs --check        disk / parser / counter checks only
// node friends22.cjs 14500         one live matching attempt, 12 local contexts
// node friends22.cjs 14500 friends22name     custom result filename stem
// The release file stays untouched. Load it from disk with scripts paused,
// verify the embedded JS, then swap the final WebGL boot call for test handles.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const {account}=require('./v16-summary.cjs');
process.chdir(__dirname);
// node friends22.cjs friendswan 14500 friends22wan
const args=require.main===module?process.argv.slice(2):[];
const directModes=['friends','friendswan'];
const mode=args.find(a=>directModes.includes(a))||'friends';
const cli=args.filter(a=>!directModes.includes(a));
const check=cli[0]==='--check',duration=check?14500:Number(cli[0]||14500);
const label=cli[1]||(mode==='friends'?'friends22':'friends22wan');
assert(Number.isSafeInteger(duration)&&duration>=5000&&duration<=30000);
assert(/^friends22[a-zA-Z0-9_-]*$/.test(label));
const file=path.resolve(process.env.FRIENDS22_FILE||['../dist/index.html'].find(p=>fs.existsSync(p))),url=pathToFileURL(file).href;
const options={rtc:true,assist:[],raw:false,outage:null};
const nap=t=>new Promise(r=>setTimeout(r,t));
// Inject one half RTT per direction at the guest only. PeerJS control
// messages, matching sockets and local feature probes remain unmodified.
const profiles=[[30,2,.002],[60,3,.005],[85,4,.008],[150,6,.012]];
function profileFor(mode,slot){
 return [...(slot&&mode==='friendswan'?profiles[(slot-1)%4]:[0,0,0]),false,false]
}
function makeMeter(){
 let src=fs.readFileSync('v16-meter.js','utf8');
 src=replaceOnce(src,'const injected={};',`const injected={};
 const peerTrace=net.peerTrace={tx:0,rx:0,droppedTx:0,droppedRx:0,delays:{tx:[],rx:[]}};
 net.friendTiming=()=>{
   const {delays,...info}=peerTrace;
   const samples=a=>{const v=[...a].sort((x,y)=>x-y);return {n:v.length,median:v[Math.floor(v.length*.5)]??null,p95:v[Math.floor(v.length*.95)]??null}};
   return {...info,send:samples(delays.tx),receive:samples(delays.rx)}
 };`);
 src=replaceOnce(src,"const suffix=side==='tx'?'Tx':'Rx';",`const suffix=side==='tx'?'Tx':'Rx';
     const game=rtc&&channel.label==='rf21';
     if(game&&net.active)peerTrace[side]++;`);
 src=replaceOnce(src,'if(!sim)return go();',`if(!sim||!game)return go();`);
 src=replaceOnce(src,'if(rtc&&rand()<profile[2]){net.dropped++;return}',`if(rand()<profile[2]){net.dropped++;if(net.active)peerTrace['dropped'+suffix]++;return}`);
 src=replaceOnce(src,'delaySample(path(channel),side,performance.now()-queued);go()',`const delta=performance.now()-queued;
       if(net.active)peerTrace.delays[side].push(Math.round(delta*10)/10);
       delaySample(path(channel),side,delta);go()`);
 src=replaceOnce(src,'out.iceRttMs=await icePing();','out.friendTiming=net.friendTiming();out.iceRttMs=await icePing();');
 return vm.runInThisContext(src,{filename:'peer-meter-22.js'})
}
function verifyProfile(mode,rows){
 const slots=rows.filter(Boolean).map(r=>{
   const [rtt,jitter,loss]=profileFor(mode,r.slot);
   const a=r.friendTiming;
   const timed=(s,total)=>rtt?s.n>=10&&s.n>=total*.75&&s.median>=rtt/2-jitter-2:s.n===0;
   const valid=!!a&&a.tx>=10&&a.rx>=10&&timed(a.send,a.tx)&&timed(a.receive,a.rx)&&
     (rtt>0||!a.droppedTx&&!a.droppedRx)&&r.channels.directTx>0&&r.channels.directRx>0;
   return {slot:r.slot,rtt,jitter,loss,...a,valid}
 });
 const simulated=mode==='friendswan',dropped=slots.reduce((n,x)=>n+(x.droppedTx||0)+(x.droppedRx||0),0);
 return {simulated,transport:'RTCDataChannel/rf21',scope:'one computer, 12 Chrome contexts, no delay applied to PeerJS signaling',
   pass:slots.length===12&&new Set(slots.map(r=>r.slot)).size===12&&slots.every(x=>x.valid)&&(simulated?dropped>0:!dropped),dropped,slots}
}
function checkMeter(){
 function run(slot,mode,listener){
   let clock=0,queued=[];
   class Channel extends EventTarget{
     constructor(label){super();this.label=label;this.readyState='open';this.sent=0}
     get onmessage(){return this.receive}
     set onmessage(f){this.receive=f}
     send(){this.sent++}
     deliver(){const e=new Event('message');this.receive?.(e);this.dispatchEvent(e)}
   }
   class Socket extends EventTarget{
     constructor(){super();this.readyState=1;this.url='wss://0.peerjs.com/peerjs';this.sent=0}
     send(){this.sent++}
   }
   const ctx=vm.createContext({TextEncoder,URL,location:{href:'https://localhost/'},performance:{now:()=>clock},
     fetch:()=>{throw Error('Unexpected fetch')},RTCDataChannel:Channel,WebSocket:Socket,
     setTimeout:(fn,dt)=>queued.push([clock+dt,fn])});
   ctx.window=ctx;
   const setup=vm.runInContext('('+meter.toString()+')',ctx);
   setup({slot,profile:profileFor(mode,slot),options,hitOnly:true});ctx.probe.active=true;
   const probe=new Channel('_PEERJSTEST'),signal=new ctx.WebSocket();
   signal.send('test');probe.send('test');assert.equal(signal.sent,1);assert.equal(probe.sent,1);
   let received=0;const dc=new Channel('rf21'),onMessage=()=>received++;
   if(listener)dc.addEventListener('message',onMessage);else dc.onmessage=onMessage;
   const wan=mode==='friendswan'&&slot>0;
   for(let i=0;i<250;i++){
     const before=received+dc.sent;
     dc.send('data');dc.deliver();
     if(wan)assert.equal(received+dc.sent,before);
     else assert.equal(received+dc.sent,before+2);
     queued.sort((a,b)=>a[0]-b[0]);
     for(const [time,fn] of queued){clock=time;fn()}queued=[]
   }
   const trace=ctx.probe.friendTiming();
   assert.equal(dc.sent+trace.droppedTx,250);assert.equal(received+trace.droppedRx,250);
   return {slot,friendTiming:trace,channels:ctx.probe.channels}
 }
 for(const mode of ['friends','friendswan']){
   const rows=Array.from({length:12},(_,i)=>run(i,mode,i%2));
   const result=verifyProfile(mode,rows);
   assert(result.pass);assert(!verifyProfile(mode==='friendswan'?'friends':'friendswan',rows).pass);
   if(result.simulated)assert(result.slots.slice(1).every(s=>s.send.median>=s.rtt/2-s.jitter&&s.receive.median>=s.rtt/2-s.jitter));
   console.log('PASS mocked',mode,'RTC tx/rx gating. Drops:',result.dropped,'PeerJS signaling untouched.')
 }
}
const meter=makeMeter();
const harness=fs.readFileSync('shot-harness.js','utf8');
function replaceOnce(s,target,replacement){
 assert.equal(s.split(target).length,2,'Missing or ambiguous test anchor');
 return s.replace(target,()=>replacement)
}
// Preserve the original test's six stationary pairs, map, damage checks and
// attack/notification accounting. Use the room's synchronous arrival marker.
let core=harness;
core=replaceOnce(core,'remote:true,ready(){}','remote:true,origin:window.__testFriends,ready(){}');
core=replaceOnce(core,'status(s){','status(s){if(s.peerReady)state.peerReady=true;if(s.peerRoom)state.peerRoom=true;if(s.full)state.full=true;');
core=core.replaceAll('probe.current',"(session.network.ingress||probe.current)");
const {start,analyze,selftest}=Function('assert','account','options',core+'\nreturn {start,analyze,selftest}')(assert,account,options);
function bundle(){
 const html=fs.readFileSync(file,'utf8').replace(/\r\n?/g,'\n');
 const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
 assert.equal(scripts.length,1,'Expected a single inline release script');
 const src=scripts[0][1];
 assert(src.includes('?v=22#'),'Build V22 Play.html first');
 const room=src.match(/function ([\w$]+)\(\{id:[\w$]+,map:[\w$]+,hero:[\w$]+,name:[\w$]+,remote:[\w$]+,event:[\w$]+,ready:[\w$]+,status:[\w$]+[^}]*\}\)/);
 const friend=src.match(/\{origin:([\w$]+),label:["']好友直连["']\}/);
 const boot=src.slice(-3500).match(/[\w$]+\(\)\.catch\([\w$]+=>\{[^{}]{0,400}无法启动 3D 场景[^{}]*\}\);/);
 assert(room&&friend&&boot,'Missing roomSession, friend transport or WebGL boot anchor');
 const expose='window.__hitRoom='+room[1]+';window.__testFriends='+friend[1]+';';
 new vm.Script(replaceOnce(src,boot[0],expose),{filename:'release-file.js'});
 return {fingerprint:createHash('sha256').update(src).digest('hex'),boot:boot[0],expose}
}
const permitted=(u,protocol)=>u.protocol===protocol&&u.host==='0.peerjs.com'&&!u.username&&!u.password;
function guard(slot){
 const clients=[],limit=slot?1:11,info=window.peerAudit={blocked:0,retries:0,sockets:0,opened:0,peers:0};
 // Keep the original RTC and WebSocket objects. Only permit one signaling
 // socket per seat and one WebRTC connection per visitor, with no retry loop.
 window.WebSocket=new Proxy(window.WebSocket,{construct(target,args,type){
   const u=new URL(args[0],location.href);
   if(u.protocol!=='wss:'||u.host!=='0.peerjs.com'||u.username||u.password){
     info.blocked++;throw new Error('Unexpected socket destination')
   }
   if(info.sockets){info.retries++;throw new Error('No second matching attempt')}
   const s=Reflect.construct(target,args,type);info.sockets++;
   s.addEventListener('open',()=>info.opened++,{once:true});return s
 }});
 // PeerJS also constructs two short-lived local feature probes. Only
 // count negotiated connections, without reading or retaining any SDP.
 const proto=RTCPeerConnection.prototype;
 for(const method of ['setLocalDescription','setRemoteDescription']){
   const base=proto[method];
   proto[method]=function(...args){
     if(!clients.includes(this)){
       if(clients.length>=limit){info.retries++;throw new Error('No second RTC attempt')}
       info.peers++;clients.push(this)
     }
     return base.apply(this,args)
   }
 }
 window.inspectLinks=async()=>{
   let connected=0,selected=0,relayed=0;
   for(const pc of clients){
     if(pc.connectionState==='connected')connected++;
     const data=await pc.getStats();
     const transport=[...data.values()].find(x=>x.type==='transport'&&x.selectedCandidatePairId);
     const pair=transport&&data.get(transport.selectedCandidatePairId);
     if(!pair)continue;
     const a=data.get(pair.localCandidateId),b=data.get(pair.remoteCandidateId);
     if(a&&b)selected++;
     if(a?.candidateType==='relay'||b?.candidateType==='relay')relayed++
   }
   return {...info,connected,selected,relayed}
 }
}
async function bootFromDisk({fingerprint,boot,expose}){
 if(location.protocol!=='file:'||document.scripts.length!==1)return false;
 const text=document.scripts[0].textContent;
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 const actual=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 if(actual!==fingerprint||text.split(boot).length!==2)return false;
 (0,eval)(text.replace(boot,()=>expose));
 return typeof window.__hitRoom==='function'&&typeof window.__testFriends==='function'
}
const count={blockedHttp:0,blockedWs:0,observedWs:0,allowedHttp:0,pageErrors:0,unexpectedWs:0};
async function prepare(browser,release,slot,tabs){
 const p=tabs[slot]=await browser.newPage({viewport:{width:640,height:360},serviceWorkers:'block'});
 const ctx=p.context();
 await ctx.route(/^https?:/i,route=>{
   if(permitted(new URL(route.request().url()),'https:')){count.allowedHttp++;return route.continue()}
   count.blockedHttp++;return route.abort('blockedbyclient')
 });
 await ctx.routeWebSocket(u=>!permitted(u,'wss:'),ws=>{count.blockedWs++;return ws.close({code:1008})});
 p.on('pageerror',()=>count.pageErrors++);
 p.on('websocket',ws=>{
   if(permitted(new URL(ws.url()),'wss:'))count.observedWs++;
   else count.unexpectedWs++
 });
 // CDP prevents the title screen and rendering loop from starting. All
 // subsequent calls execute in the actual file origin, without a local server.
 const cdp=await ctx.newCDPSession(p);
 await cdp.send('Emulation.setScriptExecutionDisabled',{value:true});
 try{await p.goto(url,{waitUntil:'load',timeout:30000})}
 finally{await cdp.send('Emulation.setScriptExecutionDisabled',{value:false});await cdp.detach()}
 assert.equal(p.url(),url);
 await p.evaluate(meter,{slot,profile:profileFor(mode,slot),options,hitOnly:true});
 await p.evaluate(guard,slot);
 assert(await p.evaluate(bootFromDisk,release),'File integrity or boot failure')
}
function progress(){
 const s=window.hitTest,a=window.peerAudit;
 return {ready:!!s?.ready(),hostReady:!!s?.peerReady,full:!!s?.full,errors:s?.errors||0,
   open:a.opened,tries:a.retries,blocked:a.blocked,peers:a.peers,
   players:s?.session?.match?.units.filter(u=>!u.bot).length||0}
}
async function waitFor(tabs,host,timeout){
 const end=Date.now()+timeout;
 while(true){
   const rows=await Promise.all(tabs.map(p=>p.evaluate(progress)));
   if(count.pageErrors||count.blockedHttp||count.blockedWs||count.unexpectedWs||rows.some(s=>s.blocked||s.tries||s.full||s.errors)){
     console.log('Connection diagnostics',JSON.stringify(rows));throw Error('Matching failed. No retry.')
   }
   if(host?rows[0].hostReady:rows.every(s=>s.ready&&s.players===12))return;
   if(Date.now()>=end){
     console.log('Readiness diagnostics',JSON.stringify(rows));throw Error('Readiness timeout. No retry.')
   }
   await nap(200)
 }
}
async function sample(){
 const {session,ready,measure,...row}=hitTest;
 const {channels,cids,reasons,drops,outage}=probe;
 const peer=await window.inspectLinks();
 return {...row,channels,cids,reasons,drops,outage,peer,friendTiming:probe.friendTiming()}
}
async function run(){
 const release=bundle();
 selftest();require('./v16-summary.cjs').selftest();
 assert(!permitted(new URL('wss://0.peerjs.com.evil.example/'),'wss:'));
 assert(!permitted(new URL('http://0.peerjs.com'),'https:'));
 assert(permitted(new URL('wss://0.peerjs.com:443/'),'wss:'));
 if(check){checkMeter();console.log('PASS V22 disk boot anchors, counters, destination allowlist. No browser or network.');return}
 assert(!fs.existsSync(label+'.json'),'Result already exists');
 const {chromium}=require('playwright');
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--no-proxy-server','--disable-backgrounding-occluded-windows','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const tabs=[];
 try{
   for(let n=0;n<12;n+=3)await Promise.all([n,n+1,n+2].map(i=>prepare(browser,release,i,tabs)));
   assert(!count.blockedHttp&&!count.blockedWs&&!count.pageErrors,'Unexpected file startup request');
   console.log('12 local file contexts verified. Starting one PeerServer matching attempt.');
   const began=Date.now(),id=await tabs[0].evaluate(start,{slot:0});
   assert(/^[a-f0-9]{24}$/.test(id),'Invalid room');
   await waitFor(tabs.slice(0,1),true,14500);
   for(let slot=1;slot<12;slot++){
     if(count.pageErrors||count.blockedHttp||count.blockedWs)throw Error('Unexpected request');
     await tabs[slot].evaluate(start,{slot,id});
     await nap(220)
   }
   await waitFor(tabs,false,20500);
   const joinedMs=Date.now()-began;
   console.log('12/12 joined in',joinedMs,'ms. Measuring actual damage events.');
   const time=Date.now()+1500;
   await Promise.all(tabs.map(p=>p.evaluate(d=>hitTest.measure(d),{time,duration})));
   await nap(time-Date.now()+duration+2600);
   const rows=await Promise.all(tabs.map(p=>p.evaluate(sample)));
   const out={version:22,gameVersion:22,mode,simulation:verifyProfile(mode,rows),duration,joinedMs,createdAt:new Date().toISOString(),
     note:'One machine. 12 Chrome file contexts. PeerServer Cloud for matching. No WebGL. Six stationary pairs on map 4, real damage with HP restored after each hit. Timings exclude rendering.',
     connections:rows.map(({slot,peer,peerRoom,channels})=>({slot,...peer,peerRoom,tx:channels.directTx,rx:channels.directRx})),
     traffic:{...count},...analyze(rows)};
   const s=out.summary;
   s.injectionPass=out.simulation.pass;s.simulated=out.simulation.simulated;s.dropped=out.simulation.dropped;
   s.onePairing=count.observedWs===12&&out.connections.every(x=>x.sockets===1&&x.opened===1&&x.retries===0);
   s.allowlistPass=!count.blockedHttp&&!count.blockedWs&&!count.unexpectedWs&&out.connections.every(x=>!x.blocked);
   s.peerPass=out.connections.every(x=>x.peerRoom&&x.peers===(x.slot?1:11)&&x.connected===x.peers&&x.selected===x.peers&&!x.relayed&&x.tx>0&&x.rx>0);
   s.routesPass=out.times.every(x=>x.route==='direct'&&x.reply==='direct');
   s.noAck=out.times.filter(t=>t.ack==null).length;
   s.pass&&=s.injectionPass&&s.onePairing&&s.allowlistPass&&s.peerPass&&s.routesPass&&!s.noAck&&!s.errors&&!count.pageErrors;
   const data=JSON.stringify(out);
   assert(!data.includes(id)&&!/[0-9a-f]{24}/i.test(data),'Identity present in output');
   fs.writeFileSync(label+'.json',data,{flag:'wx'});
   console.log(JSON.stringify(s));console.log('Traffic',JSON.stringify(count));
   if(!s.pass)process.exitCode=2
 }finally{
   await Promise.allSettled(tabs.map(p=>p.evaluate(()=>{if(window.hitTest){hitTest.stopped=true;hitTest.session.stop()}})));
   await nap(320);await browser.close()
 }
}
module.exports={file,meter,profileFor,verifyProfile,checkMeter};
if(require.main===module)run().catch(e=>{
 const message=String(e.message||'').split('\n')[0].replace(/(?:https?|wss?|file):\S+|[a-f0-9]{20,}|token=\S+/gi,'[redacted]').slice(0,160);
 console.error(e.name,message,'Counts',JSON.stringify(count));process.exitCode=1
});
