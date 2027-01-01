'use strict';
// Local integration fixture for Node 24. Never used in the published bundle.
const { DatabaseSync } = require('node:sqlite');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const splitPop=process.env.POP13==='1';
const host='127.0.0.1',port=Number(process.env.PORT13||17961),url='http://'+host+':'+port;
if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT13 must be a TCP port (1..65535)');

function makeD1(){
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(join(__dirname,'drizzle','0000_links.sql'),'utf8'));
  const compiled=new Map();
  function statement(sql,params=[]){
    let query=compiled.get(sql);
    if(!query){
      query=db.prepare(sql);
      compiled.set(sql,query);
    }
    return {
      bind(...values){return statement(sql,values)},
      execute(){
        const meta={changes:0};
        let results=[];
        if(query.columns().length){
          results=query.all(...params).map(r=>({...r}));
        }else{
          const info=query.run(...params);
          meta.changes=Number(info.changes);meta.last_row_id=Number(info.lastInsertRowid);
        }
        return {success:true,meta,results};
      },
      async run(){return this.execute()},
      async all(){return this.execute()},
      async first(column){
        const top=this.execute().results[0];
        return column===undefined?top??null:top?.[column]??null;
      }
    };
  }
  return {
    prepare(sql){return statement(sql)},
    async batch(list){
      db.exec('BEGIN IMMEDIATE');
      try{
        const out=list.map(s=>s.execute());
        db.exec('COMMIT');
        return out;
      }catch(error){
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close(){compiled.clear();db.close()}
  };
}

async function setup(){
  const workerURL=pathToFileURL(join(__dirname,'src','relay.js')).href;
  const worker=(await import(workerURL)).default;
  // Separate in-memory mailboxes, one shared SQLite fixture. AAA and BBB
  // are synthetic labels for a local fallback test, never actual regions.
  const guestWorker=splitPop?(await import(workerURL+'?fixture=BBB')).default:worker;
  const env={DB:makeD1()};
  async function dispatch(req){
    const path=new URL(req.url).pathname;
    if((req.method==='GET'||req.method==='HEAD')&&(path==='/'||path==='/index.html')){
      const html=await readFile(join(__dirname,'regional','Play.html'));
      return new Response(req.method==='HEAD'?null:html,{headers:{
        'content-type':'text/html; charset=utf-8','cache-control':'no-store',
        'content-length':String(html.length),'x-content-type-options':'nosniff',
        'referrer-policy':'no-referrer'
      }});
    }
    if(splitPop&&req.method==='POST'&&(path==='/link'||path==='/link-fast')){
      const body=await req.clone().json().catch(()=>null);
      const isHost=body?.id==='lead';
      req.cf={colo:isHost?'AAA':'BBB'};
      return (isHost?worker:guestWorker).fetch(req,env);
    }
    return worker.fetch(req,env);
  }
  const http=createServer(async(incoming,res)=>{
    try{
      const method=incoming.method;
      const headers=new Headers();
      for(let i=0;i<incoming.rawHeaders.length;i+=2)headers.append(incoming.rawHeaders[i],incoming.rawHeaders[i+1]);
      const origin=incoming.headers.host==='localhost:'+port?'http://localhost:'+port:url;
      const parts=[];
      for await(const chunk of incoming)parts.push(chunk);
      const body=method==='GET'||method==='HEAD'?undefined:Buffer.concat(parts);
      const response=await dispatch(new Request(origin+incoming.url,{method,headers,body}));
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(response.body?Buffer.from(await response.arrayBuffer()):undefined);
    }catch(e){
      if(!res.headersSent)res.writeHead(e.code==='ENOENT'?404:500,{'content-type':'text/plain'});
      res.end(e.code==='ENOENT'?'Play.html is not built yet':'Local fixture error');
      console.error(e);
    }
  });
  http.on('close',()=>env.DB.close());
  return {http,dispatch,env};
}

async function selftest(){
  const assert=require('node:assert/strict');
  const {dispatch,env}=await setup();
  const room='1'.repeat(24);
  const lead={room,id:'lead',key:'a'.repeat(24)},guest={room,id:'2'.repeat(24),key:'b'.repeat(24)};
  const state={n:1,s:[12,15]},input={n:1,p:[14,0,83,1,0,7,false]};
  const request=async (data,expected=200)=>{
    const response=await dispatch(new Request(url+'/link',{method:'POST',headers:{origin:url,'Content-Type':'application/json'},body:JSON.stringify(data)}));
    assert.equal(response.status,expected);
    if(splitPop)assert.equal(response.headers.get('x-rift-pop'),data.id==='lead'?'AAA':'BBB');
    return response.json();
  };
  try{
    const offer={lead:{type:'offer',sdp:'guest'}};
    const answer={[guest.id]:{type:'answer',sdp:'host'}};
    assert.deepEqual(await request({...lead,packet:state}),[]);
    assert.deepEqual(await request({...guest,packet:input,wire:offer}),[['lead',state,null]]);
    const next={...state,n:2};
    assert.deepEqual(await request({...lead,packet:next,wire:answer}),[[guest.id,input,offer]]);
    assert.deepEqual(await request({...guest,packet:{...input,n:2}}),[['lead',next,answer]]);
    assert.deepEqual(await request({...lead,packet:state}),[[guest.id,{...input,n:2},offer]]);
    assert.deepEqual(await request({...guest,leave:true}),{bye:1});
    assert.deepEqual(await request({...lead,packet:state}),[]);
    assert.deepEqual(await request({...lead,leave:true}),{bye:1});
    if(splitPop){
      const post=(seat,packet)=>request({...seat,packet,edge:1,version:12});
      await post(lead,state);
      const hostRow=(await post(guest,input))[0];
      assert.equal(hostRow[3][1],'AAA');
      const guestRow=(await post(lead,next))[0];
      assert.equal(guestRow[3][1],'BBB');
      assert.deepEqual(guestRow[1],input);
      await request({...guest,leave:true});await request({...lead,leave:true});
      console.log('PASS local simulated POP AAA/BBB and shared D1 fixture');
    }
    assert.equal(await env.DB.prepare('SELECT COUNT(*) AS n FROM links').first('n'),0);
    console.log('PASS two users, bidirectional packets, offer/answer, signal retention and clean leave');
  }finally{env.DB.close()}
}
module.exports={setup,makeD1};
if(require.main===module){
  const main=process.argv.includes('--test')?selftest():setup().then(({http})=>{
    http.listen(port,host,()=>console.log('Riftline local fixture '+url+'/'+(splitPop?' (synthetic POPs, host AAA, guests BBB)':'')));
  });
  main.catch(err=>{console.error(err);process.exitCode=1});
}
