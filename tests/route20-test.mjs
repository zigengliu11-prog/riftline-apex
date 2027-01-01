// node route20-test.mjs
// Exercise the release picker with virtual guest timestamps only. No sockets,
// browser, or wall-clock sleeps. Transport and rendering are tested separately.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const src=readFileSync(new URL('./net.js',new URL('../src/',import.meta.url)),'utf8');
const start=src.indexOf('function routePicker('),end=src.indexOf('function bridges(',start);
assert(start>=0&&end>start,'Cannot find the release route picker');
const routePicker=Function(src.slice(start,end)+'\nreturn routePicker')();
let passed=0;
function test(label,run){
  const stats={},pick=routePicker(stats);
  let time=10000;
  const step=(rtts={},dt=70)=>{
    time+=dt;
    for(const [name,rtt] of Object.entries(rtts))pick.note(name,time-rtt,time);
    pick.tick(time);
    assert.equal(stats.path,pick.path,'Telemetry must track the selected route');
    return pick.path
  };
  const repeat=(n,rtts)=>{for(let i=0;i<n;i++)step(rtts)};
  run({pick,stats,now:()=>time,step,repeat});
  console.log('PASS',label);
  passed++
}

test('One-way startup keeps the relay enabled until a valid echo arrives',({pick,now,step,stats})=>{
  assert(pick.relay(now()));
  for(let j=0;j<12;j++){
    const t=now()+70;
    // A connected channel can deliver snapshots without an uplink echo.
    for(const tick of [undefined,null,0,-1,t+1,t-3600,t-1.5])pick.note('direct',tick,t);
    assert.equal(step(),'');
    assert(pick.relay(now())&&pick.explore);
    assert(!pick.standby(now()))
  }
  assert.equal(step({http:280}),'http');
  assert(pick.relay(now()));
  assert.equal(stats.switches,0)
});

test('Small jitter and a short-lived challenger cannot flap a healthy route',({pick,stats,step,repeat})=>{
  repeat(10,{direct:58});
  for(let i=0;i<120;i++){
    const j=i%2?3:-3;
    assert.equal(step({direct:58+j,assist:54-j,ws:55+j}),'direct')
  }
  // Two low samples, but no sustained lead over the incumbent.
  for(let i=0;i<2;i++)assert.equal(step({direct:58,edge:12}),'direct');
  for(let i=0;i<16;i++)assert.equal(step({direct:58,edge:70}),'direct');
  assert.equal(stats.switches,0);
  assert(!pick.explore)
});

for(const gap of [0,4,5]){
  test('Direct recovery when '+gap+' ms slower than the helper',({pick,stats,step,repeat,now})=>{
    repeat(12,{assist:36});
    assert.equal(pick.path,'assist');
    assert(pick.standby(now())&&pick.explore);
    const rtts={direct:36+gap,assist:36};
    for(let i=0;i<3;i++)assert.equal(step(rtts),'assist','A single new sample must not switch routes');
    repeat(25,rtts);
    assert.equal(pick.path,gap<=4?'direct':'assist');
    assert.equal(stats.switches,gap<=4?1:0);
    if(gap<=4)assert(!pick.explore&&!pick.standby(now()));
    assert(!pick.relay(now()))
  })
}

test('A frozen echo reopens failover before the direct route expires',({pick,now,step,repeat})=>{
  repeat(10,{direct:33});
  const tick=now()-33;
  assert(!pick.relay(now()));
  for(let i=1;i<=6;i++){
    const t=now()+70;
    pick.note('direct',tick,t);
    pick.note('direct',tick-10,t);
    assert.equal(step(),i<6?'direct':'');
    if(i>=4)assert(pick.relay(now())&&pick.explore)
  }
  assert.equal(step({ws:126}),'ws','Use the first valid alternative after expiry')
});

test('All stale route labels clear and require a fresh echo',({pick,now,step})=>{
  for(const [name,ttl] of Object.entries({direct:415,assist:415,ws:640,edge:640,http:1450})){
    assert.equal(step({[name]:30}),name);
    const tick=now()-30;
    assert.equal(step({},ttl),name);
    pick.note(name,tick,now()+1);
    assert.equal(step({},1),'');
    assert(pick.relay(now()));
    assert(!pick.standby(now()))
  }
});

test('Slow WS and HTTP compare in both directions with no RTC',({pick,stats,repeat,now})=>{
  repeat(14,{ws:260,http:398});
  assert.equal(pick.path,'ws');
  assert(pick.probeEdge(now())&&pick.relay(now()));
  repeat(30,{ws:410,http:180});
  assert.equal(pick.path,'http');
  assert(pick.probeEdge(now())&&pick.relay(now()));
  repeat(30,{ws:86,http:390});
  assert.equal(pick.path,'ws');
  assert(!pick.probeEdge(now()));
  assert.equal(stats.switches,2)
});

test('Slow direct link yields to edge, then recovers without losing its channel',({pick,stats,repeat,now})=>{
  repeat(12,{direct:42});
  assert(!pick.relay(now()));
  repeat(30,{direct:420,edge:77,ws:220,http:315});
  assert.equal(pick.path,'edge');
  assert(pick.relay(now())&&pick.standby(now())&&pick.explore);
  repeat(35,{direct:42,edge:77,ws:220,http:315});
  assert.equal(pick.path,'direct');
  assert(!pick.relay(now())&&!pick.standby(now())&&!pick.explore);
  assert.equal(stats.switches,2)
});

test('A sustained slow RTC winner periodically races the relays',({pick,repeat,now})=>{
  repeat(4,{direct:159});
  assert(pick.explore&&pick.relay(now()));
  repeat(50,{direct:159});
  assert(!pick.relay(now()));
  repeat(160,{direct:159});
  assert(pick.relay(now()));
  assert.equal(pick.path,'direct')
});

console.log('PASS '+passed+' offline route picker scenarios');
