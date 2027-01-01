// Bake the boot samples and procedural weapon layers once per audio context.
import {takes} from './bootBank.js';
const rate=32000,tau=Math.PI*2;
const profiles={
  // Seconds of buffer / relative peak / minimum interval / mix priority
  shot0:[.66,.93,.043,4],shot1:[.46,.73,.034,4],shot2:[.94,.99,.12,4],
  shot3:[.71,.87,.045,4],shot4:[.86,.98,.11,4],shot5:[.72,.94,.048,4],
  shot6:[.42,.74,.028,4],shot7:[.58,.86,.038,4],shot8:[.88,.98,.095,4],shot9:[.74,.91,.04,4],
  report0:[.70,.72,.028,1],report1:[.70,.68,.028,1],report2:[.70,.84,.028,1],
  report3:[.70,.76,.028,1],report4:[.70,.81,.028,1],report5:[.70,.76,.028,1],
  report6:[.65,.68,.025,1],report7:[.68,.74,.028,1],report8:[.76,.85,.035,1],report9:[.72,.80,.028,1],
  critical:[.24,.67,.045,4],deflect:[.19,.51,.043,3],crack:[.34,.82,.055,5],lastRound:[.125,.4,.045,4],
  hit:[.15,.59,.043,3],kill:[.35,.78,.09,5],hurt:[.48,.76,.12,2],
  glass:[.76,.78,.16,2],break:[.99,.77,.165,2],explosion:[1.12,.87,.095,3],reload:[1.04,.51,.73,2],grapple:[.64,.65,.19,2],
  slide:[.59,.41,.38,1],step0:[.215,.46,.124,2],step1:[.21,.49,.123,1],step2:[.265,.73,.121,3],use:[.23,.47,.078,2],
  skill:[.49,.53,.16,2],ult:[.78,.82,.22,5],pad:[.52,.72,.14,3],victory:[.91,.68,.8,6],loss:[.91,.64,.8,6]
};
function makeBuffer(ctx,name,index){
  const [seconds]=profiles[name]||profiles.hit,len=Math.ceil(seconds*rate);
  const output=ctx.createBuffer(1,len,rate),wave=output.getChannelData(0);
  let seed=(name.charCodeAt(0)+7*name.length+name.charCodeAt(name.length-1))|0;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function air(time,dur,amp,lo,hi,fall=5,rise=.001){
    const a=1-Math.exp(-tau*lo/rate),b=1-Math.exp(-tau*hi/rate);
    const base=Math.round(time*rate),n=Math.min(len-base,Math.round(dur*rate));
    const start=Math.max(1,rise*rate),stop=Math.max(1,Math.min(n*.24,rate*.011));
    const decay=Math.exp(-fall/n);
    let low=0,high=0,vol=amp;
    for(let j=0;j<n;j++){
      const noise=rnd()*2-1;
      low+=(noise-low)*a;high+=(noise-high)*b;
      wave[base+j]+=vol*(high-low)*Math.min(1,j/start,(n-j)/stop);vol*=decay;
    }
  }
  function knock(time,dur,amp,start,end,fall=5){
    const base=Math.round(time*rate),n=Math.min(len-base,Math.round(dur*rate));
    let phase=0,v=amp,delta=tau*(start-end)/rate;
    const pitchDecay=Math.exp(-5/n),volumeDecay=Math.exp(-fall/n),step=end*tau/rate;
    for(let j=0;j<n;j++){
      phase+=step+delta;delta*=pitchDecay;
      wave[base+j]+=v*Math.sin(phase)*Math.min(1,j/16,(n-j)/64);v*=volumeDecay;
    }
  }
  function click(t,v,s=1){
    air(t,.023,v,1400*s,11000,5,.0002);
    knock(t,.013,.33*v,830*s,431*s);
    knock(t+.003,.042,.095*v,3190*s,2869*s);
    air(t+.009,.018,.43*v,580,6000*s,5);
  }
  function clunk(t,v,s=1){
    click(t,v,s);
    knock(t,.062,.39*v,338*s,129*s);
    air(t+.002,.061,v,113*s,1490*s);
    air(t+.021,.053,.35*v,1040,6600);
    click(t+.031,.41*v,s*.82);
  }
  function dust(t,v){
    air(t,.093,v*1.8,87,430);
    air(t+.006,.088,.72*v,351,2610);
    for(let i=0;i<5;i++)air(t+rnd()*.062,.023,.43*v,2600,8300);
  }
  const weapon=Number(name.slice(4));
  if(name.startsWith('shot')){
    // Cap, pressure wave, muzzle report, mechanical return and diffuse echoes.
    const [f,b,t,d,h]=([
      [188,82,.26,.54,1],[242,113,.171,.351,1.29],[129,58,.39,.81,1.12],
      [151,69,.315,.59,.85],[120,45,.416,.75,.71],
      [164,71,.29,.58,.94],[268,128,.15,.32,1.38],[295,142,.22,.44,1.45],
      [138,54,.36,.72,1.08],[144,62,.33,.63,.89]
    ][weapon])||[188,82,.26,.54,1];
    click(0,.49,h);
    air(.001,.038,1.65,1400,10700*h,5,.00025);
    air(.001,.087,1.63,330,4620*h,4,.0004);
    air(.003,.18,1.78,95,1130*h,5,.001);
    knock(.002,t,.86,f*1.6,b,7);
    knock(.002,t*.47,.28,f*3.5,b*1.6,6);
    air(.012,t,2.15,65,620*h,4,.005);
    if(weapon===4)for(let j=0;j<6;j++)air(.008+j*.006,.12,1.1,90,1330+300*j,5);
    if(weapon===7||weapon===9)knock(.004,.14,.42,1850,620,6);
    if(weapon===2||weapon===8)air(.024,.18,.45,2360,7400,6);
    const bolt=([.072,.043,.19,.063,.239,.082,.036,.052,.15,.058][weapon])||.072;
    clunk(bolt,.45,h);
    if(weapon===2||weapon===4||weapon===8){
      air(bolt+.144,.147,.41,410,4670,2,.014);
      clunk(bolt+.25,.64,.85);
    }
    for(let j=0;j<3;j++){
      const time=.036+j*.045+rnd()*.021;
      air(time,.11,.8/(1+j),120,2760*h,5,.001);
    }
    air(.024,d,1.51,60,490,5,.021);
    air(.034,d*.89,.43,230,2040,5,.022);
  }else if(name.startsWith('step')){
    const group=+name[4],bytes=atob(takes[group][index]);
    const pcm=new Int16Array(bytes.length/2);
    for(let i=0;i<pcm.length;i++)pcm[i]=bytes.charCodeAt(i*2)|(bytes.charCodeAt(i*2+1)<<8);
    // Reconstruct once. A different sole, gear and heel transient for each side.
    const ratio=24000/rate;
    for(let i=0;i<len;i++){
      const p=i*ratio,j=p|0;if(j>=pcm.length-1)break;
      wave[i]=(pcm[j]+(pcm[j+1]-pcm[j])*(p-j))/32768;
    }
    if(group===0){
      air(.013,.138,.13,310,3800,3,.014);knock(.008,.091,.095,159,91);
    }else if(group===1){
      click(.015,.14,1.16);air(.026,.082,.17,1100,5600,3,.008);
      // Small fastening on a teammate's lighter kit.
      const t=.052+index*.002;
      knock(t,.062,.069,1770+index*16,1740+index*16,4);
      air(t,.037,.22,1670,8500);click(t+.018,.12,1.34);
    }else{
      // Heavy heel, then a separate tread slap. Keep mids on small speakers.
      knock(.004,.167,.34,194+index*5,76,5);
      air(.003,.134,.43,100,1350,5,.002);
      knock(.054,.084,.23,358,156);
      air(.049,.081,.39,485,3940,4,.002);
      clunk(.06+index*.002,.14,.74);
    }
  }else if(name.startsWith('report')){
    const tone=([1,1.22,.79,.91,.71,.95,1.3,1.35,.84,.88][+name.slice(6)])||1;
    air(0,.066,1.43,590,4700*tone,4,.0008);
    air(.002,.174,1.48,128,1910*tone,5);
    knock(.001,.22,.45,198*tone,73*tone,6);
    air(.028,.6,1.63,64,677*tone,5,.027);
    air(.104,.28,.65,89,1306*tone,4,.003);
    air(.19,.38,.42,63,820*tone,5,.014);
  }else switch(name){
    case 'crack':
      // Crisp Apex-style shield shatter: high crystalline burst + electric arc snap
      air(0,.06,1.15,3200,14500,4,.0003);click(.001,.78,2.1);
      for(let j=0;j<9;j++)knock(.008+j*.018,.085,.28/(1+j*.3),4800-j*290,2600-j*140,6);
      knock(.012,.22,.44,920,180,5);air(.025,.28,.62,1800,11500,5);break;
    case 'ult':
      air(0,.28,.85,140,4800,1,.08);knock(.01,.34,.48,180,860,3);
      knock(.16,.48,.62,640,120,4);air(.18,.52,1.1,420,9600,4);click(.19,.65,1.5);break;
    case 'pad':
      clunk(0,.52,1.3);knock(.005,.32,.56,160,980,3);
      air(.015,.44,.92,320,7200,3,.02);break;
    case 'critical':
      air(.001,.056,.61,2650,11900);click(.002,.57,1.96);
      knock(.006,.125,.24,3200,2000);knock(.022,.154,.14,4310,3900,7);
      clunk(.029,.26,1.9);break;
    case 'deflect':
      knock(0,.103,.33,1990,550);air(0,.072,.69,850,3750);
      knock(.024,.14,.28,731,164);break;
    case 'lastRound':
      click(.019,.31,1.77);knock(.024,.067,.11,1780,1550);
      clunk(.046,.27,1.48);break;
    case 'hit':
      click(0,.44,1.67);air(0,.075,.45,3100,13400);
      knock(.004,.069,.14,2100,1170);knock(.019,.035,.19,770,655);break;
    case 'kill':
      air(0,.06,.53,1450,10800);click(.008,.37,1.4);click(.046,.46,.92);
      knock(.018,.152,.34,612,221);knock(.034,.21,.17,2470,2373,5);
      air(.052,.27,.34,400,7010,6,.025);break;
    case 'hurt':
      knock(0,.32,.63,165,51,6);air(.001,.19,1.83,70,1570);
      dust(.037,.44);air(.009,.422,.72,230,729,4,.014);break;
    case 'explosion':
      // Front-loaded pressure crack, then a low rolling pair of reflections.
      air(.001,.092,1.58,390,5400,5,.0006);
      knock(.003,.46,.76,192,43,5);air(.004,.38,2.24,74,1420,4,.002);
      air(.018,1.05,2.48,54,386,4.9,.024);
      air(.092,.44,1.04,104,970,5,.018);air(.235,.64,.89,72,541,5,.033);
      dust(.24,.28);dust(.437,.17);break;
    case 'glass':
      air(0,.074,.87,2400,13800,4);
      knock(.002,.082,.19,1250,630);air(.01,.46,.51,3160,11450,4);
      for(let j=0;j<28;j++){
        const t=.021+rnd()**2*.48,hz=1950+rnd()*5110;
        knock(t,.048+rnd()*.113,.05+.046*rnd(),hz*1.02,hz);
        air(t,.03,.21,3500,12000,6)
      }
      break;
    case 'break':
      knock(.001,.42,.53,170,45);air(.001,.35,1.84,64,1693);
      for(let j=0;j<16;j++){
        const t=.011+Math.pow(rnd(),2)*.63;
        air(t,.1,.53/(1+4*t),1330,9110);
        const f=1400+rnd()*3700;
        knock(t,.082,.081/(1+3*t),f,f*.92);
      }
      air(.011,.921,1.56,62,441,5,.037);dust(.31,.56);dust(.605,.31);break;
    case 'reload':
      click(0,.5);air(.034,.169,.28,540,4260,3,.017);
      clunk(.173,.47,1.15);air(.31,.226,.28,80,2600,1,.051);
      click(.534,.42,.62);clunk(.601,.76,.83);
      air(.802,.091,.49,400,3870,2,.018);clunk(.881,.64,1.27);break;
    case 'grapple':
      clunk(0,.56,1.24);knock(.004,.23,.21,1250,187,6);
      air(.021,.335,.48,1240,6560,2,.024);
      for(let j=0;j<17;j++)air(.02+j*.008+j*j*.00063,.011,.22,350,6400);
      clunk(.334,.63,.74);air(.323,.284,.63,134,1324,4,.05);break;
    case 'slide':
      dust(.001,.44);air(.007,.49,.84,109,1910,2,.021);
      air(.027,.498,.41,1460,5920,3,.1);
      for(let j=0;j<12;j++)air(.054+rnd()*.344,.034,.31,1270,8180);
      dust(.43,.3);break;
    case 'use':
      click(.001,.45);knock(.016,.121,.14,953,1280);click(.071,.15,.8);break;
    case 'skill':
      air(0,.233,.45,110,3320,1,.102);knock(.02,.233,.14,249,1084,2);
      knock(.143,.28,.35,237,58);air(.145,.33,.6,650,5640,5);click(.16,.39);break;
    case 'victory':
      air(.01,.342,.78,150,3220,1,.244);clunk(.232,.51);
      knock(.218,.465,.48,165,78);knock(.219,.451,.115,1732,1720,5);
      air(.216,.645,.67,740,10150,5);air(.238,.637,.92,50,422,5);break;
    case 'loss':
      clunk(0,.5,.71);knock(0,.69,.4,156,38,4);air(0,.865,1.27,40,376,4);
      knock(.037,.55,.11,683,147,5);air(.072,.411,.42,79,1518,4);break;

  }
  // Soft-limit the transients, remove DC and force a clean release.
  let dc=0,peak=.0001;
  for(let i=0;i<len;i++){
    dc+=(wave[i]-dc)*.004;
    const x=wave[i]-dc;
    wave[i]=x/(1+.84*Math.abs(x))*Math.min(1,(len-i)/96);peak=Math.max(peak,Math.abs(wave[i]));
  }
  for(let i=0;i<len;i++)wave[i]/=peak;
  return output;
}

export function createFoley(){
  let ctx,bus,master,muted=false,warming=false;
  const bank=new Map(),voices=new Set(),last=new Map();
  const levels={self:1,ally:1,enemy:1,selfGun:1,allyGun:1,enemyGun:1,
    reload:1,hit:1,kill:1,hurt:1,skill:1,explosion:1,
    slide:1,grapple:1,use:1,break:1,victory:1,loss:1};
  const channels=Object.create(null);
  let wet=null,inside=false;
  // Single shared pair of early reflections, downstream of the 3 weapon faders.
  function tunnel(on){
    if(!wet||inside===on)return;
    inside=on;
    wet.gain.setTargetAtTime(on?.21:0,ctx.currentTime,.14)
  }
  const stepChannels=['self','ally','enemy'];
  // Keep the faders upstream of the shared compressor. Changes also affect tails
  // and scheduled shots without rebuilding the voice graph or resetting pan.
  function setLevel(key,value){
    if(!Object.hasOwn(levels,key)||!Number.isFinite(value))return;
    const gain=levels[key]=Math.max(0,Math.min(1.5,value));
    if(!channels[key])return;
    const param=channels[key].gain,t=ctx.currentTime;
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value,t);
    param.linearRampToValueAtTime(gain,t+.014);
    if(gain===0)for(const voice of voices)if(voice.channel===key)release(voice)
  }
  const bags=[[],[],[]],prev=[-1,-1,-1];
  function get(name,index=0){
    const key=name+':'+index;
    if(!bank.has(key))bank.set(key,makeBuffer(ctx,name,index));
    return bank.get(key);
  }
  function prime(){
    if(warming)return;
    warming=true;
    const todo=Object.keys(profiles).flatMap(n=>n.startsWith('step')?Array.from({length:6},(_,i)=>[n,i]):[[n,0]]);
    function next(){
      if(!ctx||ctx.state==='closed'||!todo.length)return;
      get(...todo.shift());setTimeout(next,10);
    }
    setTimeout(next,12);
  }
  function unlock(){
    if(muted)return;
    try{
      if(!ctx){
        const Audio=window.AudioContext||window.webkitAudioContext;
        if(!Audio)return;
        ctx=new Audio({latencyHint:'interactive'});
        bus=ctx.createDynamicsCompressor();
        bus.threshold.value=-15;bus.knee.value=13;bus.ratio.value=5.5;
        bus.attack.value=.002;bus.release.value=.134;
        master=ctx.createGain();master.gain.value=.54;
        for(const key of Object.keys(levels)){
          const fader=channels[key]=ctx.createGain();
          fader.gain.value=levels[key];fader.connect(bus)
        }
        if(ctx.createDelay&&ctx.createBiquadFilter){
          wet=ctx.createGain();wet.gain.value=0;wet.connect(bus);
          const wall=ctx.createBiquadFilter();wall.type='lowpass';wall.frequency.value=2950;
          for(const key of ['selfGun','allyGun','enemyGun'])channels[key].connect(wall);
          const echo=ctx.createDelay(.2),rear=ctx.createDelay(.2),damp=ctx.createGain();
          damp.gain.value=.56;echo.delayTime.value=.067;rear.delayTime.value=.081;
          wall.connect(echo);echo.connect(wet);echo.connect(rear);rear.connect(damp);damp.connect(wet)
        }
        bus.connect(master);master.connect(ctx.destination);
        prime();
      }
      if(ctx.state!=='running'&&ctx.state!=='closed')return ctx.resume().catch(()=>{});
    }catch{}
  }
  function release(voice){
    voices.delete(voice);
    const t=ctx.currentTime;
    voice.g.gain.cancelScheduledValues(t);
    voice.g.gain.setTargetAtTime(0,t,.004);
    try{voice.src.stop(t+.019)}catch{}
  }
  function mute(flag){
    muted=!!flag;
    if(!muted)unlock();
    if(!ctx||!master)return;
    master.gain.setTargetAtTime(muted?0:.54,ctx.currentTime,.008);
    if(muted){for(const voice of voices)release(voice);last.clear()}
  }
  function play(name,volume=1,options={}){
    if(muted||!ctx||!bus||ctx.state==='closed'||!Object.hasOwn(profiles,name)||!(volume>0))return;
    // Older callers reused the destruction sample for an explosive round.
    if(name==='break'&&options.gunGroup)name='explosion';
    const [,level,gap,rank]=profiles[name],time=ctx.currentTime;
    const group=name.startsWith('step')?+name[4]:-1;
    const firearm=name.startsWith('shot')||name.startsWith('report');
    const gunGroup=options.gunGroup==='allyGun'||options.gunGroup==='enemyGun'?options.gunGroup:'selfGun';
    const channel=group>=0?stepChannels[group]:firearm?gunGroup:name==='glass'?'break':name==='lastRound'?'selfGun':
      name==='critical'||name==='deflect'?'hit':name;
    if(levels[channel]===0)return;
    const id=options.channel||(firearm?gunGroup+':'+name:name);
    const prior=last.get(id)??-10;
    // A relay update may deliver multiple shots together. The first is immediate.
    const when=options.spacing?Math.min(time+.19,Math.max(time,prior+options.spacing)):time;
    if(!options.spacing&&time-prior<(options.gap??gap))return;
    const gain=level*Math.min(1.35,volume);
    const score=(options.priority??rank)+gain*(levels[channel]??1);
    if(options.preview)for(const voice of voices)if(voice.preview)release(voice);
    if(voices.size>=32){
      let low,lowest=Infinity;
      for(const voice of voices){
        const value=voice.score/(1+Math.max(0,time-voice.t)*5);
        if(value<lowest){low=voice;lowest=value}
      }
      if(lowest>score)return;
      release(low)
    }
    last.set(id,when);
    if(last.size>160)for(const [k,t] of last)if(time-t>1.5)last.delete(k);
    let variant=0;
    if(group>=0){
      const bag=bags[group];
      if(!bag.length){
        for(let j=0;j<6;j++){
          const pick=(Math.random()*(j+1))|0;
          bag[j]=bag[pick];bag[pick]=j
        }
        if(bag.at(-1)===prev[group])[bag[0],bag[5]]=[bag[5],bag[0]]
      }
      variant=prev[group]=bag.pop()
    }
    const src=ctx.createBufferSource(),g=ctx.createGain();
    const v={src,g,score,t:when,channel,preview:!!options.preview};
    src.buffer=get(name,variant);
    src.playbackRate.value=(options.rate??1)*(1+(Math.random()-.5)*(group>=0?.075:.054));
    g.gain.value=gain;
    let node=src,filter,pan;
    if(options.cutoff&&options.cutoff<14800){
      filter=ctx.createBiquadFilter();filter.type='lowpass';
      filter.frequency.value=options.cutoff;filter.Q.value=-3;
      node.connect(filter);node=filter;
    }
    if(options.pan!=null&&ctx.createStereoPanner){
      pan=ctx.createStereoPanner();pan.pan.value=Math.max(-1,Math.min(1,options.pan));
      node.connect(pan);node=pan;
    }
    node.connect(g);g.connect(channels[channel]||bus);
    src.onended=()=>{voices.delete(v);src.disconnect();filter?.disconnect();pan?.disconnect();g.disconnect()};
    voices.add(v);src.start(when);
  }
  return {unlock,mute,play,setLevel,tunnel};
}
