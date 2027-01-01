'use strict';
const assert=require('node:assert/strict');
const q=(values,p)=>values.length?Math.round([...values].sort((a,b)=>a-b)[Math.min(values.length-1,Math.floor(p*values.length))]*100)/100:null;
// Test-only command-line options, shared by hit16.cjs and v16seats.cjs.
// --outage[=1920] --at=8000 --seats=1,2,3 suppress both directions.
// --assist[=1,2,3] blocks only the guest-to-host RTC path, keeping the
// ordinary signaling server and connections to other participants intact.
// --raw reproduces the legacy input generator that bypassed combat's pause.
function scenario(args,duration,mode){
 const opts=new Map();
 for(const arg of args){
   const pair=arg.match(/^--(rtc|assist|outage|at|seats|raw)(?:=([0-9,]+))?$/);
   assert(pair&&!opts.has(pair[1]),'Bad test option '+arg);
   opts.set(pair[1],pair[2]??true)
 }
 function seats(s){
   const a=String(s).split(',').map(Number);
   assert(new Set(a).size===a.length&&a.every(i=>Number.isInteger(i)&&i>=1&&i<=11),'Seats must be distinct guest numbers 1..11');
   return a
 }
 const chosen=seats(opts.get('seats')??'1,2,3');
 const assisted=opts.get('assist')??mode.includes('assist');
 const assist=assisted===true?chosen:assisted?seats(assisted):[];
 const rtc=!!(opts.get('rtc')||assist.length||process.env.RTC16==='1');
 const raw=opts.has('raw');
 const durationArg=opts.get('outage')??(mode.includes('outage')?true:0);
 const ms=durationArg===true?1920:Number(durationArg);
 const at=Number(opts.get('at')??Math.min(8000,Math.floor((duration-ms-1200)/2)));
 assert(Number.isInteger(ms)&&ms>=0&&(!ms||Number.isInteger(at)&&at>=0&&at+ms<=duration-1200),'Outage must end >=1200 ms before test ends');
 assert(ms||!opts.has('at'),'--at requires --outage');
 return {rtc,assist,raw,outage:ms?{at,ms,seats:chosen}:null}
}
// A missing CID means a physical trigger without a submitted command.
// CIDs after a pause are consecutive but no longer equal trigger indices.
function attempts(r){
 const window=r.outage;
 return r.triggers.map((at,i)=>{
   const cid=r.cids?r.cids[i]:i+1;
   assert(cid===null||Number.isSafeInteger(cid)&&cid>0,'Invalid shot CID');
   const affected=!!window&&at>=window.at&&at<window.at+window.ms;
   return {at,cid,affected,reason:r.reasons?.[i]??null}
 })
}
function account(r,events){
 const records=attempts(r);
 const byCid=new Map(),outage=r.outage;
 let rejected=0,affected=0,paused=0,affectedRejected=0,recovered=0,affectedExecuted=0;
 for(const row of records){
   if(row.affected)affected++;
   if(row.cid==null){
     rejected++;if(row.affected)affectedRejected++;
     if(row.reason==='interrupted')paused++;
     continue
   }
   assert(!byCid.has(row.cid),'Repeated CID issued by guest');
   byCid.set(row.cid,row)
 }
 const done=new Set();
 for(const [,cid,t] of events){
   const row=byCid.get(cid);
   if(!row||done.has(cid))continue;
   done.add(cid);
   if(row.affected){
     affectedExecuted++;
     if(t>=outage.at+outage.ms)recovered++
   }
 }
 const submitted=records.length-rejected;
 return {records,byCid,counts:{rejected,paused,submitted,unexecuted:submitted-done.size,
   affected,affectedRejected,affectedUnexecuted:affected-affectedRejected-affectedExecuted,recovered}}
}
const countKeys=['rejected','paused','submitted','unexecuted','affected','affectedRejected','affectedUnexecuted','recovered'];
const step=20;
function resample(track,slot,n){
 const series=new Float64Array(n).fill(NaN);
 let j=0;
 for(let i=0;i<n;i++){
   const t=i*step;
   while(j+1<track.length&&track[j+1][0]<=t)j++;
   const a=track[j],b=track[j+1],key=slot+1;
   if(!a||!b||t<a[0]||a[key]==null||b[key]==null||b[0]-a[0]>100||b[0]<=a[0])continue;
   series[i]=(a[key]+(b[key]-a[key])*(t-a[0])/(b[0]-a[0]))/1000;
 }
 return series
}
// Best-fitting delay on the train's longitudinal X axis. This is a visual
// phase estimate under continuous travel, not a measured network round-trip.
// 20ms resolution. Skip the initial 2s to include late reference trajectories.
function lag(ref,shown){
 const error=[];
 const max=Math.min(100,Math.floor(shown.length/3));
 for(let i=max;i<shown.length;i++)if(Number.isFinite(ref[i]+shown[i]))error.push(Math.abs(ref[i]-shown[i]));
 let fit=Infinity,delay=null,unshifted=null;
 for(let d=0;d<=max;d++){
   let count=0,sum=0;
   for(let i=max;i<shown.length;i++){
     const diff=ref[i-d]-shown[i];
     if(Number.isFinite(diff)){sum+=Math.abs(diff);count++}
   }
   if(count<(shown.length-max)*.8)continue;
   const mae=sum/count;
   if(!d)unshifted=mae;
   if(mae<fit){fit=mae;delay=d*step}
 }
 const f=x=>Number.isFinite(x)?+x.toFixed(3):null;
 return {fitLagMs:delay,fitErrorM:f(fit),sameTimeErrorM:f(unshifted),sameTimeP95M:q(error,.95)}
}
function bucket(){
 return {...Object.fromEntries(countKeys.map(k=>[k,0])),sent:0,executed:0,missing:0,duplicate:0,untracked:0,unexpected:0,exec:[],frame:[],ack:[],exact:0}
}
function add(dst,src){
 for(const k of [...countKeys,'sent','executed','missing','duplicate','untracked','unexpected','exact'])dst[k]+=src[k];
 dst.exec.push(...src.exec);dst.frame.push(...src.frame);dst.ack.push(...src.ack)
}
function stats({exec,frame,ack,exact,...rest}){
 return {...rest,allSubmittedExecuted:rest.submitted>0&&!rest.unexecuted&&!rest.duplicate&&!rest.untracked&&!rest.unexpected,under100:{exec:exec.filter(ms=>ms<100).length,ack:ack.filter(ms=>ms<100).length},matched:exec.length,execMedian:q(exec,.5),execP95:q(exec,.95),execMax:q(exec,1),
   frameMedian:q(frame,.5),frameP95:q(frame,.95),frameMax:q(frame,1),
   acked:ack.length,exactAck:exact,ackMedian:q(ack,.5),ackP95:q(ack,.95),ackMax:q(ack,1)}
}
function httpStats(clients){
 const routes={};
 for(const r of clients)for(const [key,d] of Object.entries(r.endpoints??{})){
   const target=routes[key]??={n:0,ok:0,fail:0,hits:0,rows:0,tx:0,txBytes:0,rxBytes:0,pops:{},samples:[]};
   for(const k of ['n','ok','fail','hits','rows','tx','txBytes','rxBytes'])target[k]+=d[k]??0;
   for(const [pop,n] of Object.entries(d.pops))target.pops[pop]=(target.pops[pop]||0)+n;
   target.samples.push(...d.samples)
 }
 for(const d of Object.values(routes)){
   d.rttMedian=q(d.samples,.5);d.rttP95=q(d.samples,.95);d.rttMax=q(d.samples,1);
   delete d.samples
 }
 return routes
}
function analyze(results,duration,options={assist:[]}){
 const clients=results.filter(Boolean);
 const host=results[0],peers=clients.filter(r=>r.slot!==0);
 const total=bucket(),groups=new Map(),byIngress=new Map(),byAck=new Map();
 const assisted={...bucket(),players:0},injection={...bucket(),players:0};
 const relay={...bucket(),players:0},ws={created:0,opened:0,closed:0,errors:0,tx:0,rx:0,txBytes:0,rxBytes:0};
 const rtc={tx:0,rx:0,txBytes:0,rxBytes:0,dropped:0};
 let extra=0;
 for(const r of clients){
   for(const key of Object.keys(ws))ws[key]+=r.ws?.[key]??0;
   rtc.tx+=r.rtcTx||0;rtc.rx+=r.rtcRx||0;rtc.txBytes+=r.rtcBytes||0;rtc.rxBytes+=r.rtcRxBytes||0;rtc.dropped+=r.dropped||0
 }
 const delays=[],hostDelays=[],guestDelays=[],errors=[];
 const n=Math.floor(duration/step);
 const known=new Map(clients.map(r=>[r.name,resample(r.track,r.slot,n)]));
 for(const r of clients){
   r.position={};
   for(const subject of clients){
     if(subject===r)continue;
     const fit=lag(known.get(subject.name),resample(r.track,subject.slot,n));
     r.position[subject.name]=fit;
     if(fit.fitLagMs!==null){
       delays.push(fit.fitLagMs);errors.push(fit.sameTimeP95M);
       if(r.slot===0)hostDelays.push(fit.fitLagMs);else guestDelays.push(fit.fitLagMs)
     }
   }
   const events=host?.execution.filter(row=>row[0]===r.name)??[];
   const key=new Set(),b=bucket(),ingress=new Set(),counts={},paths={},ackPaths={},firstAck=[];
   b.sent=r.sent;b.executed=events.length;
   assert.equal(r.sent,r.triggers.length);
   const {byCid,counts:inputs}=account(r,events);
   Object.assign(b,inputs);
   const cursor=r.acks??[];
   // Test clients issue fire only. No lower cursor implies a confirmed shot
   // unless that exact (player, CID) also appears in the host's ray trace.
   for(const [,cid,t,path,endpoint,observed] of events){
     if(!Number.isSafeInteger(cid)){b.untracked++;continue}
     if(key.has(cid)){b.duplicate++;continue}
     key.add(cid);
     const shot=byCid.get(cid);
     if(!shot){b.unexpected++;continue}
     const at=shot.at,delay=t-at;
     b.exec.push(delay);
     if(Number.isFinite(observed))b.frame.push(observed-at);
     const route=path||(r.slot===0?'local':'unknown');
     ingress.add(route);counts[route]=(counts[route]||0)+1;
     if(r.slot===0)continue;
     const channel=endpoint||route;
     paths[channel]=(paths[channel]||0)+1;
     if(!byIngress.has(channel))byIngress.set(channel,[]);
     byIngress.get(channel).push(delay);
     const confirm=cursor.find(([seq,ts])=>seq>=cid&&ts>=at);
     if(confirm){
       const measured=confirm[1]-at;
       b.ack.push(measured);if(confirm[0]===cid)b.exact++;
       const delivery=r.ackArrival?.find(([seq,ts])=>seq>=cid&&ts>=at&&ts<=confirm[1]);
       const response=delivery?.[2]||'unknown';
       ackPaths[response]=(ackPaths[response]||0)+1;
       if(!byAck.has(response))byAck.set(response,{frame:[],accepted:[]});
       byAck.get(response).frame.push(measured);
       if(delivery){const dt=delivery[1]-at;firstAck.push(dt);byAck.get(response).accepted.push(dt)}
     }
   }
   b.missing=r.sent-b.exec.length;
   assert.equal(b.missing,b.rejected+b.unexecuted);
   const route=r.slot===0?'local':ingress.size===1?[...ingress][0]:ingress.size?'mixed':r.profile?.[4]?'http':'unknown';
   r.fire={route,counts,paths,ackPaths,accepted:firstAck.length,acceptMedian:q(firstAck,.5),acceptP95:q(firstAck,.95),acceptMax:q(firstAck,1),...stats(b)};
   if(r.slot!==0){
     if(r.profile?.[3]){add(relay,b);relay.players++}
     if(r.channels?.blocked){add(assisted,b);assisted.players++}
     if(r.outage){add(injection,b);injection.players++}
     add(total,b);extra+=Math.max(0,events.length-r.sent);
     if(!groups.has(route))groups.set(route,{...bucket(),players:0});
     const g=groups.get(route);add(g,b);g.players++
   }
 }
 const peak=k=>Math.max(0,...clients.map(r=>r[k]||0));
 const complete=clients.length===12&&new Set(clients.map(r=>r.name)).size===12&&clients.every(r=>r.name==='T'+r.slot&&r.seatMin===12&&r.distinct===12&&r.fullFor>=.999&&r.others===11&&r.teams.join(',')==='6,6'&&!r.broken&&r.seconds>=duration/1000-.05&&r.sent>0);
 const maxX=peak('peakX');
 const injectedOutages=clients.filter(r=>r.outage).map(r=>({slot:r.slot,...r.outage,drops:r.drops,affected:r.fire.affected,rejected:r.fire.affectedRejected,recovered:r.fire.recovered,unexecuted:r.fire.affectedUnexecuted}));
 const coverage=injectedOutages.length===(options.outage?.seats.length??0)&&assisted.players===options.assist.length&&
   injectedOutages.every(r=>r.affected>0&&(r.drops?.tx+r.drops?.rx+r.drops?.http)>0)&&
   peers.filter(r=>r.channels?.blocked).every(({channels:c})=>c.blockedTx+c.blockedRx>0&&!c.directTx&&!c.directRx&&c.bridgeRx&&c.bridgeTx);
 const render=clients.filter(r=>r.full).map(r=>({name:r.name,fps:+r.hz.toFixed(1),p95Ms:+r.p95.toFixed(2),p99Ms:+r.p99.toFixed(2),maxMs:+r.max.toFixed(2),over25:r.over25,over50:r.over50,canvas:r.canvas}));
 return {complete,coverage,injectedOutages,assisted:stats(assisted),injection:stats(injection),...stats(total),extra,unmatched:total.unexpected,render,
  http:httpStats(clients),ws,rtc,relay:stats(relay),groups:Object.fromEntries([...groups].map(([k,b])=>[k,stats(b)])),
  ackIngress:Object.fromEntries([...byAck].map(([k,{frame,accepted}])=>[k,{n:frame.length,ackMedian:q(frame,.5),ackP95:q(frame,.95),ackMax:q(frame,1),accepted:accepted.length,acceptMedian:q(accepted,.5),acceptP95:q(accepted,.95),acceptMax:q(accepted,1)}])),
  ingress:Object.fromEntries([...byIngress].map(([k,s])=>[k,{n:s.length,execMedian:q(s,.5),execP95:q(s,.95),execMax:q(s,1)}])),
  hard:clients.reduce((n,r)=>n+r.hard,0),over1m:clients.reduce((n,r)=>n+r.skips,0),maxX:+maxX.toFixed(3),stillMax:Math.round(peak('stallMax')),gapMax:Math.round(peak('gapMax')),over25:peak('over25'),errP95M:q(errors,.95),
  fitLagMs:q(delays,.5),hostLagMs:q(hostDelays,.5),guestLagMs:q(guestDelays,.5),fitLagP95:q(delays,.95),fitLagMax:q(delays,1),pairs:delays.length,
  direct:peers.filter(r=>r.channels?r.channels.directRx>0:r.rtcRx>0).length,netFail:clients.reduce((n,r)=>n+r.netFail,0),hiddenFrames:clients.reduce((n,r)=>n+r.visibilityLoss,0)}
}
function selftest(){
 const t=Array.from({length:500},(_,i)=>[i*20,i*160,(i-6)*160]);
 const r=lag(resample(t,0,500),resample(t,1,500));assert.equal(r.fitLagMs,120);assert.equal(r.fitErrorM,0);
 const dummy=Array.from({length:12},(_,i)=>({slot:i,name:'T'+i,track:[],triggers:[100,200],execution:[],sent:2,seconds:7,seatMin:12,distinct:12,fullFor:1,others:11,teams:[6,6],broken:0,hard:0,skips:0,visibilityLoss:0,netFail:0}));
 dummy[0].execution=dummy.flatMap(r=>{
   const route=r.slot===0?'local':r.slot<=3?'http':'rtc';
   if(r.slot)r.acks=[[2,280]];
   return [[r.name,1,120,route],[r.name,2,220,route]]
 });
 dummy[0].endpoints={'/link-fast':{n:2,ok:2,fail:0,hits:1,rows:3,pops:{HKG:2},samples:[30,70]}};
 dummy[0].execution[2][4]='/link-fast';dummy[0].execution[2][5]=126;
 const ok=analyze(dummy,7000);assert(ok.complete);assert.equal(ok.executed,22);assert.equal(ok.execP95,20);
 assert.equal(ok.http['/link-fast'].pops.HKG,2);assert.equal(ok.http['/link-fast'].rttP95,70);
 assert.equal(ok.ingress['/link-fast'].n,1);assert.equal(dummy[1].fire.paths['/link-fast'],1);
 assert.equal(ok.groups.http.frameP95,26);assert.equal(ok.acked,22);assert.equal(ok.exactAck,11);assert.equal(ok.ackP95,180);
 assert.equal(ok.groups.rtc.players,8);assert.equal(ok.groups.http.executed,6);assert.equal(ok.ingress.rtc.n,16);
 dummy[0].execution[3][1]=1;
 const bad=analyze(dummy,7000);assert.equal(bad.missing,1);assert.equal(bad.duplicate,1);assert.equal(bad.acked,21);
 dummy[0].execution[5][3]='rtc';const mixed=analyze(dummy,7000);
 assert.equal(mixed.groups.mixed.players,1);assert.equal(mixed.ingress.rtc.n,17);assert.equal(mixed.groups.http.missing,1);
 dummy[0].execution[6][1]=null;const invalid=analyze(dummy,7000);assert.equal(invalid.untracked,1);assert.equal(invalid.missing,2);
 // Cumulative acknowledgements can arrive over a different transport.
 const forced=structuredClone(dummy);
 forced[0].execution[3][1]=2;forced[0].execution[6][1]=1;
 forced[0].execution[2].splice(3,2,'ws','/link-ws');
 forced[1].profile=[0,0,0,true,false];
 forced[1].ackArrival=[[1,215,'/link-fast'],[2,262,'/link-ws']];
 forced[1].ws={tx:1,rx:2,txBytes:100,rxBytes:203};
 forced[1].rtcTx=3;
 const ws=analyze(forced,7000);
 assert.equal(ws.relay.players,1);assert.equal(ws.relay.executed,2);
 assert.equal(ws.ws.rxBytes,203);assert.equal(ws.rtc.tx,3);
 assert.equal(ws.ingress['/link-ws'].n,1);
 assert.equal(ws.ackIngress['/link-fast'].acceptMedian,115);
 assert.equal(ws.ackIngress['/link-ws'].ackP95,80);
 assert.equal(ws.ackIngress['/link-ws'].acceptP95,62);
 assert.equal(forced[1].fire.ackPaths['/link-fast'],1);
 const gap=structuredClone(dummy);
 gap[0].execution[3][1]=2;gap[0].execution[6][1]=1;
 gap[1].triggers=[100,150,200,2500];gap[1].sent=4;
 gap[1].outage={at:100,ms:1920};
 gap[1].cids=[1,null,2,3];gap[1].reasons=[null,'interrupted',null,null];
 gap[0].execution[2][2]=2040;gap[0].execution[3][2]=2040;gap[1].acks=[[3,2100]];
 const outage=analyze(gap,7000);
 assert.equal(outage.sent,24);assert.equal(outage.rejected,1);assert.equal(outage.submitted,23);
 assert.equal(outage.unexecuted,1);assert.equal(outage.recovered,2);assert.equal(outage.missing,2);
 assert.equal(outage.affected,3);assert.equal(outage.affectedRejected,1);
 assert.equal(outage.affectedUnexecuted,0);assert.equal(outage.allSubmittedExecuted,false);
 assert.equal(gap[1].fire.execMedian,1940);assert.equal(gap[1].fire.ackMedian,2000);
 assert.equal(gap[1].fire.exactAck,0);assert.equal(gap[1].fire.acked,2);
 const cfg=scenario(['--outage','--assist=3,6','--at=8000'],20000,'live');
 assert(cfg.rtc);assert.deepEqual(cfg.assist,[3,6]);assert.deepEqual(cfg.outage,{at:8000,ms:1920,seats:[1,2,3]});
 assert.throws(()=>scenario(['--outage=22000'],20000,'live'));
}
module.exports={analyze,selftest,scenario,account};
