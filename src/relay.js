const game=/*SNAPSHOT*/'preview';
// An optional latest-value mailbox. Reads use a capability derived from the
// seat secret, never the secret itself. Only the authenticated /link exchange
// designates which mailbox belongs to each peer. No cache is authoritative.
const near=new Map(),life=1350;
async function address(room,id,key){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(room+'|'+id+'|'+key));
 return Array.from(new Uint8Array(bytes,0,16),x=>x.toString(16).padStart(2,'0')).join('')
}
function remember(addr,row){
 const old=near.get(addr);
 if(old&&old.ts>=row.ts-life&&old.packet.n>=row.packet.n)return false;
 near.delete(addr);near.set(addr,row);
 while(near.size>320||near.size&&near.values().next().value.ts<row.ts-life)near.delete(near.keys().next().value);
 return true
}
const edgeUrl=(origin,addr)=>origin+'/.hot/'+addr;
async function mirror(origin,addr,item){
 try{
   const cache=await caches.open('rift-transit');
   // A late request may land on a cold isolate. Never knowingly overwrite
   // a newer shared sample. Concurrent puts are still filtered by readers.
   const url=edgeUrl(origin,addr),res=await cache.match(url);
   if(res){
     const old=await res.json();
     if(old.ts>=item.ts-life&&old.packet.n>=item.packet.n){
       remember(addr,old);return
     }
   }
   await cache.put(url,Response.json(item,{headers:{'Cache-Control':'public, max-age=2'}}))
 }catch{}
}
async function recent(origin,[uid,addr,after],now){
 let row=near.get(addr);
 if((!row||row.packet.n<=after||row.ts<now-life)&&typeof caches!=='undefined'){
   try{
     const cache=await caches.open('rift-transit'),r=await cache.match(edgeUrl(origin,addr));
     if(r){
       const item=await r.json();
       if(item?.ts>=now-life&&item.packet?.n>after&&remember(addr,item))row=item
     }
   }catch{}
 }
 return row&&row.uid===uid&&row.ts>=now-life&&row.packet.n>after?[uid,row.packet]:null
}
const valid=x=>typeof x==='string'&&/^[a-f0-9]{24}$/.test(x);
const isSeq=n=>Number.isSafeInteger(n)&&n>=0;
// The socket only reads and writes mailboxes. It cannot admit seats, create
// roster entries, choose damage or overwrite a different owner's mailbox.
// Push to active subscribers when both sockets share a Worker instance.
// The cache + pull path remains available across isolates and older clients.
const watching=new Map();
function subscribe(conn,take,ts){
 for(const [addr] of conn.targets)if(!take.some(t=>t[1]===addr)){
   const set=watching.get(addr);set?.delete(conn);
   if(!set?.size)watching.delete(addr);
   conn.targets.delete(addr)
 }
 for(const [uid,addr,after] of take){
   let set=watching.get(addr);
   if(!set){
     if(watching.size>=1024)continue;
     set=new Set();watching.set(addr,set)
   }
   if(set.size>=16&&!set.has(conn))continue;
   set.add(conn);
   const old=conn.targets.get(addr);
   if(old?.uid===uid)old.n=Math.max(after,old.n);
   else conn.targets.set(addr,{uid,n:after,at:0,cid:0})
 }
 conn.ts=ts
}
// A cursor belongs to one viewer and one authenticated mailbox, not to the
// whole socket. Push and poll race; only advance it after a successful send.
function cursorFor(packet,uid,viewer){
 if(uid==='lead'){
   const u=Array.isArray(packet.a)&&packet.a.find(r=>r?.[0]===viewer);
   return u?.[24]??u?.[23]??0
 }
 return packet.through??(Array.isArray(packet.c)?packet.c.at(-1)?.[0]??0:0)
}
function delivered(a,packet,ts,c){
 a.n=packet.n;a.at=ts;
 const n=cursorFor(packet,a.uid,c.id);
 a.cid=isSeq(n)?n:0
}
function deliver(addr,room,uid,packet,ts){
 const set=watching.get(addr);
 if(!set)return;
 for(const c of set){
   if(c.s.readyState!==1||ts-c.ts>3200){set.delete(c);continue}
   const a=c.targets.get(addr);
   if(c.room!==room||a?.uid!==uid||a.n>=packet.n||c.s.bufferedAmount>48000)continue;
   if(c.selective){
     const cid=cursorFor(packet,uid,c.id);
     // Prioritise the firing player, not the other ten observers. Ordinary
     // positions are still pulled regularly and share this same cursor.
     if(!isSeq(cid))continue;
     if(cid<=a.cid){
       // Forward one overdue receipt request to the host even if its
       // movement cursor already covers this command. Do not fan it out.
       const q=packet.ask;
       if(uid==='lead'||!isSeq(q)||!q||q>cid||cid-q>=32||q<=(a.asked||0)||ts-(a.askedAt||0)<245)continue;
       a.asked=q;a.askedAt=ts
     }
   }
   try{c.s.send(JSON.stringify([[uid,packet]]));delivered(a,packet,ts,c)}catch{}
 }
 if(!set.size)watching.delete(addr)
}
function socketResponse(req){
 if(req.headers.get('origin')!==new URL(req.url).origin)return new Response(null,{status:403});
 if(req.headers.get('upgrade')?.toLowerCase()!=='websocket'||typeof WebSocketPair==='undefined')
   return new Response(null,{status:426,headers:{'x-rift-upgrade':req.headers.has('upgrade')?'runtime':'transport'}});
 const [client,server]=Object.values(new WebSocketPair());
 let addr,identity,initializing,epoch=Date.now(),count=0,writing=false,reading=false,nextWrite,nextRead;
 const origin=new URL(req.url).origin;
 // Cache storage can take longer than an entire frame. Each side has just
 // one operation in flight and a newest-value slot. The synchronous path
 // never waits on a cache put before accepting a fresh shot.
 async function persist(item){
   if(typeof caches==='undefined')return;
   if(writing){nextWrite=item;return}
   writing=true;
   try{
     do{
       nextWrite=null;
       await mirror(origin,addr,item);
       item=nextWrite
     }while(item&&server.readyState===1)
   }finally{writing=false}
 }
 async function poll(take,now){
   if(reading){nextRead={take,now};return}
   reading=true;
   try{
     do{
       nextRead=null;
       const waiting=[],ready=[];
       for(const [uid,tag,after] of take){
         const a=conn.targets.get(tag);
         if(a?.uid!==uid)continue;
         const n=Math.max(after,a.n),row=near.get(tag);
         if(row&&row.uid===uid&&row.ts>=now-life&&row.packet.n>n)ready.push([uid,row.packet,tag]);
         else if(typeof caches!=='undefined')waiting.push([uid,tag,n])
       }
       sendUnique(ready);
       if(waiting.length){
         const rows=await Promise.all(waiting.map(t=>recent(origin,t,now)));
         sendUnique(rows.map((r,i)=>r&&[r[0],r[1],waiting[i][1]]))
       }
       if(!nextRead)break;
       ({take,now}=nextRead)
     }while(server.readyState===1)
   }finally{reading=false}
 }
 function sendUnique(rows){
   if(server.readyState!==1||server.bufferedAmount>48000)return;
   const batch=[],marks=[];
   for(const r of rows){
     if(!r)continue;
     const [uid,packet,tag]=r,a=conn.targets.get(tag);
     if(a?.uid!==uid||packet.n<=a.n)continue;
     batch.push([uid,packet]);marks.push([a,packet])
   }
   if(!batch.length)return;
   server.send(JSON.stringify(batch));
   const at=Date.now();
   for(const [a,p] of marks)delivered(a,p,at,conn)
 }
 const conn={s:server,targets:new Map()};
 server.accept();
 server.addEventListener('close',()=>subscribe(conn,[],0));
 server.addEventListener('error',()=>subscribe(conn,[],0));
 server.addEventListener('message',async ev=>{
  try{
   const now=Date.now();
   if(now-epoch>=1000){epoch=now;count=0}
   if(typeof ev.data!=='string'||ev.data.length>29500||++count>95)throw Error();
   const {id,key,room,take,packet,push}=JSON.parse(ev.data);
   if(!valid(room)||!valid(key)||!(id==='lead'||valid(id))||!goodTake(id,take)||!isSeq(packet?.n)||!packet.n||
       ev.data.length>(id==='lead'?29500:5200))throw Error();
   const who=room+':'+id+':'+key;
   if(!identity){identity=who;initializing=address(room,id,key)}
   if(identity!==who)throw Error();
   if(!addr)addr=await initializing;
   if(server.readyState!==1)return;
   // Sockets may run in distinct isolates. Treat the edge cache as an
   // optional bridge, identical to the short-request transport.
   const item={uid:id,ts:now,packet},fresh=remember(addr,item);
   if(push===1||push===2){
     conn.room=room;conn.id=id;conn.selective=push===2;subscribe(conn,take,now)
   }
   if(fresh)deliver(addr,room,id,packet,now);
   const write=fresh?persist(item):null;
   if(push===2){
     await Promise.all([poll(take,now),write]);return
   }
   const rows=(await Promise.all(take.map(t=>recent(origin,t,now)))).filter(Boolean);
   if(rows.length&&server.readyState===1)server.send(JSON.stringify(rows));
   await write;
  }catch{try{server.close(1008,'Invalid update')}catch{}}
 });
 return new Response(null,{status:101,webSocket:client})
}
function goodTake(id,take){
 return Array.isArray(take)&&take.length<=(id==='lead'?11:1)&&take.every(t=>Array.isArray(t)&&
    (id==='lead'?valid(t[0]):t[0]==='lead')&&typeof t[1]==='string'&&/^[a-f0-9]{32}$/.test(t[1])&&isSeq(t[2]))
}
// A firing guest may hold one request open for a matching host snapshot.
// New movement uses other requests. Late responses remain subject to n/ack.
async function shotReply(origin,entry,id,packet,cid){
 const [,tag]=entry,until=Date.now()+310;
 let nextRead=0;
 for(let tries=0;tries<30;tries++){
   const now=Date.now();
   if(now>=until)break;
   let state=near.get(tag);
   if(state?.uid==='lead'&&state.ts>=now-life&&state.packet.n>entry[2]){
     const data=state.packet;
     if(data.round!==packet.r||data.a?.some(u=>u[0]===id&&(u[24]??u[23])>=cid))return [['lead',data]]
   }
   if(now>=nextRead&&typeof caches!=='undefined'){
     nextRead=now+48;
     const row=await recent(origin,['lead',tag,Math.max(entry[2],state?.packet.n||0)],now);
     if(row&&row[1].a?.some(u=>u[0]===id&&(u[24]??u[23])>=cid))return [row]
   }
   await new Promise(done=>setTimeout(done,11))
 }
 return null
}
async function quick(origin,room,id,key,packet,take,now,ctx,reply,hold){
 if(!goodTake(id,take))return reply({},400);
 const addr=await address(room,id,key),item={uid:id,packet,ts:now};
 if(remember(addr,item)&&typeof caches!=='undefined'){
   const done=mirror(origin,addr,item);
   if(ctx?.waitUntil)ctx.waitUntil(done);else await done
 }
 if(id!=='lead'&&take.length&&isSeq(hold)&&hold&&Array.isArray(packet.c)&&packet.c.some(c=>c?.[0]===hold&&c[1]==='f')){
   const response=await shotReply(origin,take[0],id,packet,hold);
   if(response)return reply(response)
 }
 const rows=await Promise.all(take.map(t=>recent(origin,t,Date.now())));
 return reply(rows.filter(Boolean))
}
// Cap admission atomically with the write. An existing seat can still refresh
// when the room is full. The host is separate from the eleven guest seats.
const pushSQL=`INSERT INTO links(room,uid,secret,tick,body,wire)
 SELECT ?1,?2,?3,?4,?5,?6
 WHERE ?2='lead' OR EXISTS(SELECT 1 FROM links WHERE room=?1 AND uid=?2)
 OR (SELECT count(*) FROM links WHERE room=?1 AND uid<>'lead' AND tick>?4-15000)<11
 ON CONFLICT(room,uid) DO UPDATE SET
 tick=max(links.tick,excluded.tick),
 body=CASE WHEN links.secret=excluded.secret
    AND coalesce(json_extract(links.body,'$.n'),-1)>coalesce(json_extract(excluded.body,'$.n'),-1)
    THEN links.body ELSE excluded.body END,
 wire=CASE WHEN links.secret<>excluded.secret THEN excluded.wire
    WHEN json_extract(links.body,'$.n')>json_extract(excluded.body,'$.n')
     AND json_extract(links.body,'$.host') IS NOT json_extract(excluded.body,'$.host') THEN links.wire
    ELSE coalesce(excluded.wire,links.wire) END,
 secret=excluded.secret
 WHERE (links.secret=excluded.secret AND coalesce(json_extract(links.body,'$.depart'),0)=0)
    OR links.tick<excluded.tick-30000`;
// Only D1 can transfer authority. No mailbox, peer vote or public room id
// grants ownership. The new owner supplies a private, independent seat key.
// Keep the old snapshot until the winner's first write so a dropped grant
// response can be recovered and another election can survive a dead winner.
const electSQL=`UPDATE links AS h SET secret=?4,tick=?5,wire=NULL,
 body=json_set(json_remove(body,'$._edge'),'$.handoff',?2,'$.depart',0)
 WHERE room=?1 AND uid='lead' AND json_extract(h.body,'$.host')=?6
 AND (h.tick<?5-5100 OR json_extract(h.body,'$.depart')=1)
 AND EXISTS(SELECT 1 FROM links WHERE room=?1 AND uid=?2 AND secret=?3)
 AND ?2=(SELECT g.uid FROM links g WHERE g.room=?1 AND g.uid<>'lead'
   AND g.tick>?5-3200 AND json_extract(g.body,'$.host')=?6
   AND json_extract(g.body,'$.rank') BETWEEN 1 AND 9999
   AND EXISTS(SELECT 1 FROM json_each(h.body,'$.a') u WHERE json_extract(u.value,'$[0]')=g.uid)
   ORDER BY json_extract(g.body,'$.rank'),g.uid LIMIT 1)`;
export default {async fetch(req,env,ctx){
 const pop=req.cf?.colo||'';
 const ok=(x,code=200)=>Response.json(x,{status:code,headers:{
  'cache-control':'no-store','x-rift-relay':'12','x-rift-fast':'1','x-rift-pop':pop,'x-rift-resume':'15','x-rift-socket':typeof WebSocketPair==='undefined'?'0':'1'
 }});
 const url=new URL(req.url);
 if(req.method==='GET'&&url.pathname==='/link-ws')return socketResponse(req);
 if(req.method==='GET'||req.method==='HEAD'){
  if(url.pathname==='/ping')return new Response(req.method==='HEAD'?null:JSON.stringify({ok:true,build:22}),{headers:{'content-type':'application/json','cache-control':'no-store','x-rift-build':'22'}});
  if(url.pathname==='/'||url.pathname==='/index.html')return new Response(req.method==='HEAD'?null:game,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-cache','x-rift-build':'22','referrer-policy':'no-referrer','x-content-type-options':'nosniff'}});
  return new Response('Not found',{status:404})
 }
 if(req.method!=='POST'||!['/link','/link-fast'].includes(url.pathname)||!req.headers.get('content-type')?.startsWith('application/json'))return ok({},400);
 if(req.headers.get('origin')&&req.headers.get('origin')!==url.origin)return ok({},403);
 if(Number(req.headers.get('content-length'))>60000)return ok({},413);
 try{
  const {room,id,key,wire,packet,leave,version,edge,take,hold,claim}=await req.json(),now=Date.now(),db=env.DB;
  if(!valid(room)||!valid(key)||!(id==='lead'||valid(id)))return ok({},400);
  if(leave){
   const remove=db.prepare("DELETE FROM links WHERE room=? AND uid=? AND secret=? AND coalesce(json_extract(body,'$.depart'),0)=0").bind(room,id,key);
   if(id==='lead'&&version===12){
    const retire=db.prepare(`UPDATE links SET body=json_set(body,'$.depart',1),wire=NULL
     WHERE room=?1 AND uid='lead' AND secret=?2 AND json_extract(body,'$.host') IS NOT NULL
     AND EXISTS(SELECT 1 FROM links WHERE room=?1 AND uid<>'lead' AND tick>?3)`).bind(room,key,now-5000);
    await db.batch([retire,remove])
   }else await remove.run();
   return ok({bye:1})
  }
  const fast=url.pathname==='/link-fast';
  if((fast||version===12)&&(!Number.isSafeInteger(packet?.n)||packet.n<1))return ok({},400);
  if(packet&&typeof packet==='object'){
    delete packet._edge;delete packet.depart;delete packet.handoff;delete packet.granted;
    if(!fast&&edge===1&&version===12)packet._edge=[await address(room,id,key),pop]
  }
  const body=JSON.stringify(packet??null),signal=wire?JSON.stringify(wire):null;
  if(body.length>(id==='lead'?24000:4500)||(signal&&signal.length>30000))return ok({},413);
  if(fast)return await quick(url.origin,room,id,key,packet,take,now,ctx,ok,hold);
  const push=db.prepare(pushSQL).bind(room,id,key,now,body,signal);
  const elect=id!=='lead'&&valid(claim)&&valid(packet?.host)&&version===12;
  const pull=id==='lead'
   ?db.prepare("SELECT uid,body,wire FROM links WHERE room=? AND uid<>'lead' AND tick>? ORDER BY tick DESC LIMIT 11").bind(room,now-15000)
   :elect?db.prepare("SELECT uid,body,wire,secret=? AS own FROM links WHERE room=? AND uid='lead' AND tick>?").bind(claim,room,now-15000)
   :db.prepare("SELECT uid,body,wire FROM links WHERE room=? AND uid='lead' AND tick>?").bind(room,now-15000);
  const list=[push];
  if(elect)list.push(db.prepare(electSQL).bind(room,id,key,claim,now,packet.host));
  list.push(pull);
  if(Math.random()<.01)list.push(db.prepare("DELETE FROM links WHERE tick<?").bind(now-900000));
  const results=await db.batch(list),a=results[0],b=results[elect?2:1];
  if(!a.meta.changes)return ok({},409);
  // Each recipient only needs its own session description.
  return ok(b.results.map(v=>{
    const s=v.wire&&JSON.parse(v.wire)?.[id];
    const data=JSON.parse(v.body),row=[v.uid,data,s?{[id]:s}:null];
    if(v.own&&data?.handoff===id)data.granted=true;
    if(data?._edge){
      if(edge===1)row.push(data._edge);
      delete data._edge
    }
    return row
  }))
 }catch{return ok({retry:true},503)}
}};
