const path=require('node:path'),fs=require('node:fs'),esbuild=require('esbuild'),assert=require('node:assert/strict');
process.chdir(__dirname);
const mode=process.argv[2]||'room',live=mode.startsWith('live'),duration=+(process.argv[3]||22000),fullIndex=+(process.argv[4]||0),label=process.argv[5]||('run-'+mode+'-'+Date.now());
const check=mode==='--check',candidate=(process.env.CANDIDATE22??process.env.CANDIDATE15??process.env.CANDIDATE13)==='1'&&live;
assert(!mode.includes('control'),'No test-only network overrides');
if(!check)assert(/^[A-Za-z0-9_-]+$/.test(label)&&duration>=5000&&Number.isInteger(fullIndex)&&fullIndex>=0&&fullIndex<12);
if(!check)assert(!fs.existsSync(label+'.json')&&!fs.existsSync(label+'.log'),'Use a new output label');
if(!check&&/^r1[2345](?:edge|live|split|burst|guest|relay|all|mix|direct|far)$/.test(label))throw Error('Use a distinct V22 output label');
if(!check&&['live','smoke','mixedwan','viewguest','controlmixedwan','controlwan','controlmixedwanfarhost','relaywan'].includes(label))throw Error('Use a distinct V22 output label');
// Example: node tests/v23seats.cjs livemixed 30000 0 r22edge
//          node tests/v23seats.cjs liveassist 30000 0 r22assist
//          node tests/v23seats.cjs liverelay 30000 0 r22gap --outage=1920 --at=8000 --seats=1,2,3
// CANDIDATE22=1 uses local V22 and the V21 server. See v16-summary.cjs.
// mixed: no RTC on seats 1..3. relay: no RTC anywhere.
// http: forbid RTC and sockets on all seats, or just 1..3 if mixed.
// wan: synthetic RTT/jitter + RTC loss. All pages run on this machine.
const {scenario,analyze,selftest}=require('./v16-summary.cjs');
const options=scenario(process.argv.slice(6),duration,mode);
const mixed=mode.includes('mixed'),httpOnly=mode.includes('http')||process.env.NOWS16==='1';
const relayVersion=candidate?21:22;
const port=Number(process.env.PORT16||process.env.PORT15||process.env.PORT13||17961);
if(!live)assert(Number.isInteger(port)&&port>=1&&port<=65535,'PORT16 must be a TCP port (1..65535)');
const base=(live?new URL(process.env.RIFT_TEST_ORIGIN).origin:'http://127.0.0.1:'+port)+'/?v='+relayVersion;
const allRelay=mode.includes('relay')||httpOnly&&!mixed,wan=mode.includes('wan');
assert(!(options.assist.length&&(allRelay||mixed)),'Use assist instead of forcing WebRTC off');
// node tests/v23seats.cjs friends 20000 0 r22friends
// node tests/v23seats.cjs friendswan 20000 0 r22friendswan
const byCode=mode==='friends'||mode==='friendswan'||check;
const peer=byCode?require('./friends22.cjs'):null;
if(byCode)assert(!allRelay&&!mixed&&!options.outage&&!options.assist.length,'Use the dedicated friends or friendswan profile');
const src=(byCode?"import {friends} from './friends.js'\n":'')+fs.readFileSync('seats-thin.js','utf8')
  .replace("openSlot=({id,slot})","openSlot=({id,slot,inviteKey})")
  .replace("remote:true,",byCode?"remote:true,origin:friends,inviteKey,":"remote:true,")
  .replace("status(o){ui.net=", "status(o){if(o.bridge)net.bridge=true;net.rejectionNotices+=(o.shotRejected||0);net.unconfirmedNotices+=(o.shotUnconfirmed||0);ui.net=")
  .replace('window.inspectGame={session,ui}', 'window.inspectGame={session,ui,view}')
  .replace("import {controller} from './test-walk'",()=>fs.readFileSync('../src/walk.js','utf8'));
const thin=esbuild.buildSync ({stdin:{contents:mode.includes('burst')?src.replace('hero:slot%5','hero:1'):src,resolveDir:path.join(__dirname,'../src')},bundle:true,format:'iife',write:false,minify:true}).outputFiles[0].text;
const meter=peer?.meter??eval(fs.readFileSync('v16-meter.js','utf8'));
const errors=[],log=(...rest)=>{console.log(...rest);fs.appendFileSync(label+'.log',rest.join(' ')+'\n')};
const profiles=[[28,5,.002],[82,13,.008],[175,25,.02],[285,45,.045]];
const pro=i=>{
 if(byCode)return peer.profileFor(mode,i);
 const noRTC=allRelay||mixed&&i>=1&&i<=3;
 return [...(wan&&i?profiles[(i-1)%4]:mode.includes('farhost')&&i===0?[352,25,0]:[0,0,0]),noRTC,noRTC&&httpOnly]
};
// Locate the existing closed-over game variables without assuming minifier names.
const instrument=html=>{
 const offset=html.lastIndexOf('.worldTime(');
 const span=html.slice(offset-100,offset+500);
 const binding=span.match(/([\w$]+)\.worldTime\([^)]*\)[,;]([\w$]+)\.people=[\w$]+\.update\([^)]*?([\w$]+)\.lead[,)]/);
 const fallback=span.match(/([\w$]+)\.people=[\w$]+\.update\([^)]*?([\w$]+)\.lead[,)]/);
 const walk=binding?.[1]??span.match(/([\w$]+)\.worldTime\(/)?.[1];
 const ui=binding?.[2]??fallback?.[1],session=binding?.[3]??fallback?.[2];
 const view=span.match(/\.people=([\w$]+)\.update\(/)?.[1];
 assert(walk&&ui&&session&&view,'Unable to find render bindings');
 const boot=html.slice(-6000).match(/([\w$]{1,25}\(\)\.catch\([\w$]+=>\{[^{}]{0,400}无法启动 3D 场景)/);
 assert(boot,'Unable to find setup invocation');
 const read='window.inspectGame={get session(){return '+session+'},get ui(){return '+ui+'},get view(){return '+view+'},get walk(){return '+walk+'}};';
 return html.replace(boot[1],()=>read+boot[1])
};
const release=fs.readFileSync(peer?.file||'../regional/Play.html','utf8');
if(check){
 const code=instrument(release);
 new (require('node:vm').Script)(code.slice(code.indexOf('<script>')+8,code.lastIndexOf('</script>')));
 new (require('node:vm').Script)(thin);
 assert.equal(typeof meter,'function');
 selftest();peer.checkMeter();assert(release.includes('?v=22#'));
 console.log('Bundle, guest logic, timeline and instrumentation check passed, no browser or network. Version 22 invite marker:',release.includes('?v=22#'));
 process.exit(0)
}
assert(release.includes('?v=22#'),'Run node make.cjs on the current V22 source before testing');
const {chromium}=require('playwright');
const nap=t=>new Promise(r=>setTimeout(r,t));
(async()=>{
 fs.writeFileSync(label+'.log','');
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--no-proxy-server','--disable-backgrounding-occluded-windows','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 let tabs=[];

 try{
 let current=release;
 if(live){
   
   const request=await (await b.newContext()).request.get(base,{timeout:45000});
   assert.equal(request.status(),200);
   const html=await request.text();
   const clean=s=>s.replace(/\r\n/g,'\n').trim();
   if(candidate){
     assert(html.includes('?v=21#'),'V21 server is required');log('LOCAL V22 revision against public V21 relay feed');
   }else{
     assert(clean(html).startsWith(clean(current).split('</body></html>')[0]),'published game script differs');
     current=html;
     log('Published game script and original markup confirmed identical to local release');
   }
 }
 const fullHtml=instrument(current);
 // Only one complete GPU game for performance runs. Other pages load the
 // release network, controls, simulation and presentation logic without WebGL.
 async function create(i){
   const full=i===0||i===fullIndex||process.env.FULL==='1';
   const viewport=i===fullIndex?{width:1920,height:1080}:{width:880,height:495};
   const p=await b.newPage({viewport,permissions:['clipboard-read','clipboard-write']});tabs[i]=p;
   p.on('pageerror',e=>{errors.push([i,e.message.slice(0,145)]);log('pageerr',i,e.message.slice(0,120))});
   await p.addInitScript(meter,{slot:i,full,profile:pro(i),options,burst:mode.includes('burst')});
   await p.route(u=>u.pathname==='/',async r=>{
     if(r.request().resourceType()==='document')return r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:full?fullHtml:'<!doctype html><title>Session</title><body></body>'});
     return r.continue()
   });
   if(!full){
    await p.goto(base);
    await p.addScriptTag({content:thin});assert.equal(await p.evaluate(()=>typeof openSlot),'function');
   }
   return p;
 }
 const a=await create(0);await a.goto(base);await a.waitForSelector('#boot',{state:'hidden',timeout:24000});
 await a.fill('#name','T0');
 for(let i=1;i<=11;i+=3)await Promise.all(Array.from({length:Math.min(3,12-i)},(_,j)=>create(i+j)));
 log('12 contexts loaded',new Date().toISOString());
 if(mode.includes('burst'))await a.click('#soldiers button:nth-child(2)');
 if(byCode){await a.click('#friends');await a.click('#friendHost');await nap(2100)}else await a.click('#host');
 await a.waitForFunction(()=>window.inspectGame.session?.me?.name==='T0');
 const id=await a.evaluate(()=>inspectGame.session.room);
 await a.bringToFront();
 const inviteKey=byCode?await a.evaluate(async()=>{const s=await navigator.clipboard.readText();return s.match(/#p23-[a-f0-9]{24}-4-([a-f0-9]{32})$/)?.[1]}):null;
 assert(!byCode||!!inviteKey,'Invite not captured');
 const init=async(p,i)=>{
   if(!i)return;
   if(i!==fullIndex&&process.env.FULL!=='1'){
     await p.evaluate(v=>window.openSlot(v),{id,inviteKey,slot:i,burst:mode.includes('burst')});return
   }
   if(byCode)await p.addInitScript(n=>localStorage.setItem('rift.name',JSON.stringify(n)),'T'+i);
   await p.goto(base+(byCode?'#p23-':'#')+id+'-4'+(byCode?'-'+inviteKey:''));if(byCode)return;await p.waitForSelector('#boot',{state:'hidden',timeout:25000});
   await p.fill('#name','T'+i);await p.click('#play')
 };
 if(byCode){for(let i=1;i<tabs.length;i++){await init(tabs[i],i);await nap(330)}}else await Promise.all(tabs.map(init));
 const read=()=>Promise.all(tabs.map(p=>p.evaluate(()=>{
    const {session:s,ui}=inspectGame;
    return [s?.me?.name||'-',s?.match?.units?.filter(u=>!u.bot).length||0,ui?.net||'-',probe.fail,s?.match?.time.toFixed(2)||0]
 })));
 let lastCheck=[],elapsed=Date.now();
 for(let i=0;i<26;i++){
   await nap(850);lastCheck=await read();
   const ids=new Set(lastCheck.map(r=>r[0]));
   if(i%5===0)log('ready',((Date.now()-elapsed)/1000).toFixed(1),lastCheck.map(r=>r[1]).join('/'),lastCheck[0][2],lastCheck.map(r=>r[3]).reduce((a,b)=>a+b,0));
   if(!ids.has('-')&&ids.size===12&&lastCheck.every(r=>r[1]===12))break
 }
 const readyMs=Date.now()-elapsed;
 if(lastCheck.every(r=>r[1]===12))await nap(options.assist.length?8000:4900);
 lastCheck=await read();log('joined',lastCheck.filter(r=>r[1]===12).length+'/12',readyMs+'ms',mode,'simRTT',tabs.map((_,i)=>pro(i)[0]).join('/'));
 if(errors.length)throw Error(JSON.stringify(errors.slice(0,3)));
 const start=Date.now()+1100;
 const results=await Promise.all(tabs.map((p,i)=>lastCheck[i][0]!=='-'?p.evaluate(o=>window.collect(o),{duration,start,withShots:true}):null));
 const out={mode,live,candidate,options,gameVersion:23,relayVersion,fullIndex,duration,readyMs,errors,lastCheck,results};
 if(!live&&(process.env.PORT16||process.env.PORT15||process.env.PORT13))out.localPort=port;
 out.summary=analyze(results,duration,options);
 if(byCode){
   out.simulation=peer.verifyProfile(mode,results);
   const s=out.summary;
   s.injectionPass=out.simulation.pass;s.simulated=out.simulation.simulated;
   s.friendDirect=s.direct===11&&s.ingress.rtc?.n===s.matched&&!Object.keys(s.http).length;
   s.coverage&&=s.injectionPass&&s.friendDirect;
   log('PeerJS RTC injection',JSON.stringify(out.simulation))
 }
 const write=()=>fs.writeFileSync(label+'.json',JSON.stringify(out));
 write();
 const m=out.summary;
 const dist=(f,k)=>['Median','P95','Max'].map(p=>f[k+p]??'-').join('/');
 const report=(name,route,f,ping)=>log(name,route,'exec',dist(f,'exec'),'frame',dist(f,'frame'),'ack',dist(f,'ack'),'ok/sent',f.matched+'/'+f.sent,'lost/dup',f.missing+'/'+f.duplicate,...(ping==null?[]:[ping]));
 log('Timings in ms (median/p95/max). exec = trigger to host ray. frame = same sampled on host frame (V12). ack = trigger to guest cumulative ACK cursor observed on frame, not damage.');
 for(const r of results)if(r?.slot){
   const ping=r.fire.route==='rtc'?'ICE '+(r.iceRttMs??'-'):r.fire.route==='ws'?'WS tx/rx '+r.wsTx+'/'+r.wsRx:'fetch50 '+(r.endpoints[Object.keys(r.fire.paths).find(p=>r.endpoints[p])||'/link']?.fetch50??'-');
   report(r.name,r.fire.route,r.fire,ping)
 }
 for(const [k,v] of Object.entries(m.groups))report('group('+v.players+')',k,v);
 if(m.assisted.players)report('assisted('+m.assisted.players+')','combined',m.assisted);
 if(m.injection.players)report('injected('+m.injection.players+')','combined',m.injection);
 if(m.relay.players)report('forced-relay('+m.relay.players+')','combined',m.relay);
 log('Trigger accounting',JSON.stringify({coverage:m.coverage,attempts:m.sent,rejected:m.rejected,submitted:m.submitted,unexecuted:m.unexecuted,affected:m.affected,affectedRejected:m.affectedRejected,recovered:m.recovered,affectedUnexecuted:m.affectedUnexecuted}));
 log('ACK paths',JSON.stringify(m.ackIngress));
 log('WebSocket',JSON.stringify(m.ws));
 report('visitors','all',m);
 for(const [k,d] of Object.entries(m.http))log(k,'RTT',dist(d,'rtt'),'hits/requests',d.hits+'/'+d.n,'rows',d.rows,'errors',d.fail,'rays',m.ingress[k]?.n||0,'POP',JSON.stringify(d.pops));
 for(const f of m.render)log('3D',f.name,f.canvas.join('x'),'FPS',f.fps,'frame p95/p99/max',f.p95Ms+'/'+f.p99Ms+'/'+f.maxMs,'>=25ms',f.over25);
 log('SCORE',JSON.stringify({complete:m.complete,hard:m.hard,over1m:m.over1m,maxX:m.maxX,gapMax:m.gapMax,fitLagP95:m.fitLagP95,direct:m.direct,ackMissing:m.matched-m.acked,unknown:m.untracked+m.unmatched,netFail:m.netFail,hiddenFrames:m.hiddenFrames,errors:errors.length}));
 if(process.env.SNAP==='1')await tabs[fullIndex].screenshot({path:label+'.jpg',quality:90});
 if(!m.complete||!m.coverage||m.missing||m.extra||m.duplicate||m.untracked||m.unmatched||m.hard||m.acked!==m.matched||m.hiddenFrames||errors.length)process.exitCode=2;
 } finally {
   await Promise.allSettled(tabs.map(p=>p.evaluate(()=>{if(window.probe)probe.done=true;window.inspectGame?.session?.stop()})));
   await nap(live?1300:150);await b.close()
 }
})().catch(e=>{console.error(e.stack?.slice(0,1200));process.exitCode=1})
