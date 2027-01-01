function start({slot,id}){
 const epoch=()=>performance.timeOrigin+performance.now(),clock=()=>Math.round(epoch()-state.begin);
 const state=window.hitTest={slot,begin:Infinity,end:Infinity,triggers:[],rays:[],received:[],hits:[],acks:[],bad:0,stopped:false,teams:[],stepMin:12,errors:0,direct:false,bridge:false,rejectionNotices:0,unconfirmedNotices:0};
 const lookup=id=>Number(session.match.units.find(u=>u.id===id)?.name.slice(1));
 const session=state.session=window.__hitRoom({
   id,map:4,name:'P'+slot,hero:0,remote:true,ready(){},
   status(s){if(s.err||s.lost)state.errors++;if(s.live)state.direct=true;if(s.bridge)state.bridge=true;
     state.rejectionNotices+=s.shotRejected||0;state.unconfirmedNotices+=s.shotUnconfirmed||0},
   event(e){
     if(epoch()<state.begin||state.stopped)return;
     const at=clock();
     if(!slot&&e.type==='ray'){
       state.rays.push([lookup(e.from),e.cid,e.seq,at,probe.current]);return
     }
     if(e.type!=='hit'||(slot&&e.from!==session.me.id))return;
     const target=session.match.units.find(u=>u.id===e.to);
     const entry=[lookup(e.from),lookup(e.to),e.seq,e.damage,at,e.cid,probe.current];
     if(slot)state.received.push(entry);
     else{
       if(!target||target.hp!==100-e.damage||e.damage!==25||e.dead)state.bad++;
       state.hits.push(entry);
       // Restore AFTER the real authoritative damage and hit event.
       if(target)target.hp=100
     }
   }
 });
 session.start();
 let last=performance.now(),plan=null,ack=0,next=0;
 const frame=()=>{
   if(state.stopped)return;
   const now=performance.now(),dt=Math.min(.08,Math.max(.001,(now-last)/1000));last=now;
   const u=session.me,m=session.match;
   const count=m?.units.filter(x=>!x.bot).length||0;
   if(epoch()>=state.begin)state.stepMin=Math.min(state.stepMin,count);
   if(count===12&&u){
     if(!plan){
       const sides=[0,1].map(team=>m.units.filter(r=>r.team===team).map(r=>Number(r.name.slice(1))).sort((a,b)=>a-b));
       const lane=sides[u.team].indexOf(slot);
       plan={x:u.team?78:63,z:43+(lane-2.5)*.9,y:3.88,pitch:-.034,yaw:u.team?-Math.PI/2:Math.PI/2,slide:false,speed:0,footing:1};
       state.teams=sides;state.target=sides[1-u.team][lane];
     }
     Object.assign(u,plan);
     if(!slot&&epoch()<state.begin)for(const t of m.units)if(t.hp>0)t.hp=100;
     const t=clock();
     if(slot&&t>=0&&t<state.duration&&t>=next){
       state.triggers.push(clock());
       probe.trigger(session,true,m.time,m.time);
       next=t+505+(slot%4)*15;
     }
     if(slot&&t>=0&&u.ack>ack){ack=u.ack;state.acks.push([ack,clock()])}
   }
   session.step(dt);requestAnimationFrame(frame)
 };
 state.measure=({time,duration})=>{probe.arm(time);probe.active=true;state.begin=time;state.duration=duration;next=100+slot*21};
 state.ready=()=>!!plan&&session.match?.units.every(v=>!v.bot&&v.hp===100&&v.inv<=0&&v.y===3.88&&(v.x===63||v.x===78));
 requestAnimationFrame(frame);
 return session.room
}
const q=(a,f)=>a.length?a.slice().sort((a,b)=>a-b)[Math.min(a.length-1,Math.floor(a.length*f))]:null;
const stats=a=>({count:a.length,median:q(a,.5),p95:q(a,.95),max:q(a,1)});
function analyze(rs,config=options){
 const lead=rs[0],times=[],seen=new Set(),used=new Set();
 const sent=rs.reduce((n,r)=>n+r.triggers.length,0);
 const received=rs.reduce((n,r)=>n+r.received.length,0);
 const indices=rs.map(r=>account(r,lead.rays.filter(a=>a[0]===r.slot).map(([who,cid,seq,at])=>[who,cid,at])));
 let wrong=0,dup=0;
 for(const [who,cid,seq,at,route] of lead.rays){
   const r=rs[who],key=who+'-'+cid,trigger=indices[who]?.byCid.get(cid),start=trigger?.at;
   if(seen.has(key)){dup++;continue}seen.add(key);
   if(!Number.isFinite(start)){wrong++;continue}
   trigger.exec=at-start;
   const h=lead.hits.find(e=>e[0]===who&&e[2]===seq+1);
   if(!h||h[1]!==r.target||h[3]!==25||h[5]!=null&&h[5]!==cid){wrong++;continue}
   const deliveries=r.received.filter(e=>e[0]===who&&e[1]===h[1]&&e[2]===h[2]&&e[3]===h[3]&&(e[5]==null||e[5]===cid));
   if(deliveries.length>1)dup+=deliveries.length-1;
   const notification=deliveries[0]?.[4],ack=r.acks.find(e=>e[0]>=cid)?.[1];
   const row={slot:who,cid,exec:at-start,damage:h[4]-start,hit:notification==null?null:notification-start,
     down:notification==null?null:notification-h[4],ack:ack==null?null:ack-start,
     route,reply:deliveries[0]?.[6]??null,affected:trigger.affected};
   times.push(row);trigger.damage=row.damage;trigger.hit=row.hit;
   if(notification!=null)used.add(key)
 }
 const distribution=rows=>Object.fromEntries(['exec','damage','hit','down','ack'].map(k=>[k,stats(rows.map(r=>r[k]).filter(Number.isFinite))]));
 const totals=slots=>{
   const counts={};
   for(const slot of slots)for(const [key,n] of Object.entries(indices[slot].counts))counts[key]=(counts[key]||0)+n;
   const rows=times.filter(t=>slots.includes(t.slot)),sent=slots.reduce((n,i)=>n+rs[i].triggers.length,0);
   const matched=rows.filter(t=>t.hit!=null).length;
   const unconfirmed=counts.submitted-counts.unexecuted-matched;
   assert.equal(sent-matched,counts.rejected+counts.unexecuted+unconfirmed);
   return {sent,...counts,matched,missing:sent-matched,unconfirmed,under100:{
     exec:rows.filter(t=>t.exec<100).length,hit:rows.filter(t=>t.hit!=null&&t.hit<100).length
   },...distribution(rows)}
 };
 const attempts=indices.flatMap(({records},slot)=>records.map(x=>({slot,...x})));
 const players=rs.slice(1).map(r=>({slot:r.slot,...totals([r.slot]),outage:r.outage,drops:r.drops,channels:r.channels,
   direct:r.direct,bridge:r.bridge,rejectionNotices:r.rejectionNotices,unconfirmedNotices:r.unconfirmedNotices}));
 const assisted=players.filter(p=>config.assist.includes(p.slot));
 const injected=players.filter(p=>p.outage);
 const coverage=assisted.length===config.assist.length&&assisted.every(p=>p.channels.blockedTx+p.channels.blockedRx>0&&
   !p.channels.directRx&&!p.channels.directTx&&p.channels.bridgeTx&&p.channels.bridgeRx&&p.bridge)&&
   injected.length===(config.outage?.seats.length??0)&&injected.every(p=>p.affected>0&&p.drops.tx+p.drops.rx+p.drops.http>0);
 const s={sent,executed:lead.rays.length,authoritativeHits:lead.hits.length,received,matched:used.size,
   missing:sent-used.size,duplicate:dup,damageErrors:lead.bad,wrong,errors:rs.reduce((n,r)=>n+r.errors,0),direct:rs.some(r=>r.direct),
   seats:Math.min(...rs.map(r=>r.stepMin)),...totals(players.map(p=>p.slot)),coverage,
   assisted:assisted.length?totals(assisted.map(p=>p.slot)):null,
   injection:injected.length?totals(injected.map(p=>p.slot)):null};
 s.allSubmittedExecuted=s.submitted>0&&!s.unexecuted&&s.executed===s.submitted&&!dup&&!wrong;
 s.pass=coverage&&sent>0&&[s.executed,s.authoritativeHits,s.received,s.matched].every(n=>n===sent)&&
   !s.duplicate&&!s.damageErrors&&!s.wrong&&(config.rtc||!s.direct)&&s.seats===12&&rs.slice(1).every(r=>r.triggers.length>0)&&times.every(t=>t.exec>=-1&&t.down>=-1);
 return {summary:s,players,times,attempts}
}
function selftest(){
 const rows=Array.from({length:12},(_,slot)=>({slot,rays:[],hits:[],bad:0,stepMin:12,errors:0,
   triggers:slot?[100]:[],cids:slot?[1]:[],reasons:[],received:[],acks:[],target:0}));
 const cfg={assist:[],rtc:false};
 for(const r of rows.slice(1)){
   const n=r.slot;
   rows[0].rays.push([n,1,n*2,119]);rows[0].hits.push([n,0,n*2+1,25,119,1]);
   r.received.push([n,0,n*2+1,25,168,1]);r.acks=[[1,177]]
 }
 const ok=analyze(rows,cfg).summary;
 assert(ok.pass);assert.equal(ok.hit.p95,68);assert.equal(ok.exec.p95,19);assert.equal(ok.ack.p95,77);
 rows[1].triggers=[100,200,1300,2500];rows[1].cids=[1,2,null,3];rows[1].reasons[2]='interrupted';
 rows[1].outage={at:150,ms:1920};rows[1].drops={tx:1,rx:1,http:0};
 rows[0].rays.push([1,2,25,2100]);rows[0].hits.push([1,0,26,25,2100,2]);rows[1].received.push([1,0,26,25,2140,2]);
 rows[1].acks.push([3,2600]);
 const bad=analyze(rows,{...cfg,outage:{seats:[1]}}).summary;
 assert(bad.coverage);assert(!bad.pass);assert.equal(bad.sent,14);assert.equal(bad.matched,12);
 assert.equal(bad.rejected,1);assert.equal(bad.unexecuted,1);assert.equal(bad.recovered,1);assert.equal(bad.missing,2);
 assert.equal(bad.hit.max,1940);assert.equal(bad.under100.hit,11);
 rows[0].rays.push([1,3,27,2510]);rows[0].hits.push([1,0,28,25,2510,3]);
 const lost=analyze(rows,{...cfg,outage:{seats:[1]}}).summary;
 assert(lost.allSubmittedExecuted);assert.equal(lost.missing,2);assert.equal(lost.unconfirmed,1);
 rows[1].received.push([1,0,28,25,2550,99]);
 assert.equal(analyze(rows,{...cfg,outage:{seats:[1]}}).summary.unconfirmed,1)
}

