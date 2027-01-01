import {friends,readCode} from './friends.js'
import {regionPicker} from './regions.js'
import * as T from 'three'
import {createWalk} from './walk.js'
import {createFoley} from './foley.js'
import {createBattleAudio} from './battleAudio.js'
import {createGun} from './gun.js'
import {createSquad} from './rigged.js'
import {textures} from './dress.js'
import {createFX} from './effects.js'
import {sketch,overlay,aqua,red,gold} from './overlay.js'
import {playlists,variant,tags} from './rules.js'
import {world,profiles,unit,previewShot} from './match.js'
import {roomSession,parseInvite} from './room.js'
const $=id=>document.getElementById(id),v=$('v'),sound=createFoley(),hud=overlay($('hud'));
const {min,max,hypot,cos,sin,round,random}=Math,web=location.protocol.startsWith('http');
const peerOnly=web&&document.documentElement.hasAttribute('data-peer-only');
const regions=regionPicker($('regions'));
let roomServer=null,inviteKey;
const mapCaps=['街巷穿楼','室内攻坚','双层连廊','重型机械','列车登舰','集装箱巷战','高地侦察','航站突围','泄洪闸争夺','街区穿行','船坞攻防','登机廊桥','集市伏击','靶场猎杀','矿场合围','水坝突袭'];
import {postcards} from './postcards.js';
const mapText=[
 '打穿沿街商铺进后巷，或从天桥俯攻中庭。',
 '解除两侧隔离，从环形走廊突入反应室。',
 '争夺上层连桥，打穿观察窗抄近路。',
 '吊走成排货柜，借移动钢板掩护上传。',
 '隧道夜战，解锁车钩抄近路，炸断尾桥截住追兵。',
 '穿过集装箱迷宫，在龙门吊下交接情报。',
 '翻上天线平台牵制，炸开馈线井突入中路。',
 '从免税店破窗，穿过行李传送口绕开安检。',
 '开闸下穿坝体，抢在换点前到达下一侧。',
 '穿过药房和露天市集，在钟楼广场截击。',
 '打开货舱侧门，在舰桥与船腹之间转移。',
 '打通行李厅，沿值机岛抢占天窗中庭。',
 '穿越盐仓绕开拱门，从回廊包夹王牌。',
 '打开射道横门，用看台火力掩护王牌。',
 '爆破矿道，沿坑壁高低差伏击追兵。',
 '穿过引水渠，从调度室切入水轮机大厅。'
];
const jobs =['突击','重装','侦察','支援','爆破','游击','空战','控场','决斗','狂战'];
const icons=[
 'M4 8h13l-4 7h9L8 29l3-10H4l4-7H2Zm20-4-5 7h-3l5-7z',
 'M16 3 28 8v8c0 6-6 10-12 13C10 26 4 22 4 16V8ZM16 9l-6 3v4l6 6 6-6v-4Z',
 'M2 16Q16-2 30 16 16 34 2 16M10 16a6 6 0 1 0 12 0 6 6 0 1 0-12 0 M14 16a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 'M11 3h10v8h8v10h-8v8H11v-8H3V11h8Z',
 'M10 6l5 5 4-9 3 9 8-5-5 11 5 5-8 1-2 7-6-6-10 2 4-9-6-5 9 1z',
 'M16 3a13 13 0 1 0 0 26 13 13 0 0 0 0-26zm0 5a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
 'M16 4 29 24h-5l-8-12-8 12H3Zm0 11 5 9h-10z',
 'M18 2 6 17h9l-3 13 14-16h-9z',
 'M16 2 28 9v14l-12 7L4 23V9zm0 6-6 8 6 8 6-8z',
 'M16 2 29 12l-4 17H7L3 12zm-5 11v4h10v-4z'
];
function setting(k,d){try{return JSON.parse(localStorage.getItem('rift.'+k))??d}catch{return d}}
function store(k,v){try{localStorage.setItem('rift.'+k,JSON.stringify(v))}catch{}}
let hero=0,invite=readCode(location.hash)||(web&&!peerOnly&&parseInvite()),index=invite?.map??4,mode='home',session=null,walk,gun,fx,squad,arena=null,playerLife=-1,active=false,menu='',prevFrame=0,displayLag=0,lastStamp=0,frameCount=0,frameSum=0;
let quality=setting('quality',1),sense=setting('sense',1),zoom=setting('zoom',.8),teamSize=[2,3,6].includes(setting('teamSize',6))?setting('teamSize',6):6,fillBots=setting('fillBots',true)!==false;
let nextShot=0,tap=0,skillBuffer=0,hookBuffer=0,ultBuffer=0,wasSliding=false,reloadQueued=false,pressed=false,aim=false,shotFrame=false,playingSince=0,justDead=false,joined=0,tipTimer,soloFreeze=false,shownResult=false,lastOpen=-10,skillLock=0;
import {playback} from './motion.js';
import {createSoundSettings} from './soundSettings.js';
const audioOptions=createSoundSettings(sound,setting,store,tell);
const visual=playback(),battleAudio=createBattleAudio(sound);
const ui={fps:0,feed:[],hook:0,hurt:0,hit:0,crackFlash:0,ammo:30,reload:0,large:false,net:'',netColor:aqua,near,closest};
const preview=unit('soldier',0,0,'');Object.assign(preview,{x:119,y:3.88,z:43,pitch:-.095,yaw:-1.51});
const buttons=$('gameBtns'),portrait=$('home'),layer=$('layer'),panel=$('panel');
function tell(s,d=1750){
 clearTimeout(tipTimer);$('toast').textContent=s;$('toast').hidden=!s;tipTimer=setTimeout(()=>$('toast').hidden=true,d)
}
function selectHero(h){
 hero=h;preview.hero=h;let p=profiles[h];
 $('soldiers').querySelectorAll('button').forEach((b,i)=>{b.classList.toggle('on',h===i);b.setAttribute('aria-pressed',h===i)});
 $('ability').textContent='Q　'+p[1];$('ability').style.color=p[9];$('cd').textContent='冷却 '+p[7]+' 秒';
 $('description').textContent=p[8];
 if($('ultAbility')){$('ultAbility').textContent='★　'+(p[10]||'终极绝招');$('ultDesc').textContent=p[11]||''}
 if($('skillBox'))$('skillBox').style.borderLeftColor=p[9];
 $('heroName').textContent=p[0];$('type').textContent='LEGEND  /  '+jobs[h];
 $('gunName').textContent=p[2];store('class',h)
}
function syncSquadBar(){
 const bar=$('squadBar');if(!bar)return;
 bar.querySelectorAll('[data-team]').forEach(b=>{
  const on=+b.dataset.team===teamSize;
  b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);
  b.disabled=!!invite;
 });
 const bt=$('botToggle');
 if(bt){
  bt.textContent=fillBots?'人机补位: 开':'纯真人待机';
  bt.classList.toggle('on',fillBots);
  bt.classList.toggle('pvp',!fillBots);
  bt.setAttribute('aria-pressed',fillBots);
  bt.disabled=!!invite;
 }
}
function drawArena(){
 if(!peerOnly&&$('boot').hidden)regions.show(invite);
 syncSquadBar();
 const m=world(index),rule=playlists[m.rule];
 $('modeLabel').textContent=teamSize+' V '+teamSize+'　/　'+rule.title+(fillBots?'':' · 纯真人');
 $('ruleHint').textContent=rule.short+'　/　进化护甲 · 裂境空投　/　先得 100 分获胜';
 $('mapTitle').textContent=m.name;$('detail').textContent=mapCaps[index]+'   ·   '+m.w+' × '+m.d+' 米';
 const ctx=$('thumb').getContext('2d');ctx.clearRect(0,0,226,120);sketch(ctx,m,226,120,1);
 $('mapLink').textContent=invite?'房间指定':'模式与地图';$('arena').disabled=!!invite;
 $('host').textContent=invite?'退出邀请':web?'创建联机房':'好友直连';
 $('host').hidden=peerOnly&&!invite;
 $('friends').hidden=!web||!!invite;
 $('friends').textContent=peerOnly?'创建好友房':'好友直连';
 $('play').textContent=invite?'加入战斗':'立即作战';
 $('inviteInfo').innerHTML=invite?(invite.peer?'<b>好友直连</b>　已收到邀请，正在连接房主。':'<b>好友邀请</b>　选好战员，加入朋友的战局。'):peerOnly?'单人练习选「立即作战」。与朋友一起玩，创建好友房后把链接发给他们。':web?'支持 2v2 / 3v3 / 6v6。创建联机房或好友直连房后，发链接即可跨网开黑。':'单人作战无需联网。好友直连可创建房间或输入房间码。';
}
function showPanel(key,contents,wide=false){
 if(!menu)tell('');
 menu=key;panel.className=wide?'wide':key==='options'?'controls':'';panel.innerHTML=contents;layer.hidden=false
}
function hidePanel(){menu='';layer.hidden=true}
function pick(group=variant(index),plan=false){
 if(invite)return;
 const rule=playlists[group];
 const cards=rule.ids.map(n=>{
   const m=world(n);
   const art=plan?'<canvas width="480" height="270"></canvas>':'<img width="480" height="270" src="'+postcards[n]+'" alt="">';
   return '<button data-map="'+n+'" class="'+(n===index?'selected':'')+'">'+
     '<div class="mapPhoto">'+art+(n===index?'<span>已选择</span>':'')+'</div>'+
     '<div class="place"><b>'+m.name+'</b><small>'+m.w+' × '+m.d+' m</small></div>'+
     '<span class="specialty">'+mapCaps[n]+'</span><p>'+mapText[n]+'</p></button>'
 }).join('');
 showPanel('pick','<div class="kicker">RIFTLINE　/　'+teamSize+' V '+teamSize+'</div>'+
   '<div class="pickHead"><h2>模式与地图</h2><button id="switchPlan">'+(plan?'查看实景':'查看路线')+'</button></div>'+
   '<div class="tabs">'+playlists.map((r,i)=>'<button class="'+(i===group?'selected':'')+'" data-group="'+i+'">'+r.title+'</button>').join('')+'</div>'+
   '<p>'+rule.desc+'</p><div class="maps">'+cards+'</div>'+
   '<div class="row mapActions"><small>'+(plan?'虚线为两队地面路线，金色标记为机关。':'所有地图均已配置进化护甲、弹射跳板、超频充能站与裂境空投争夺。')+'</small><button id="closeP">返回</button></div>',true);
 $('switchPlan').onclick=()=>pick(group,!plan);
 panel.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>pick(+b.dataset.group,plan));
 panel.querySelectorAll('[data-map]').forEach(b=>{
   const n=+b.dataset.map;
   if(plan)sketch(b.querySelector('canvas').getContext('2d'),world(n),480,270,1);
   b.onclick=()=>{index=n;drawArena();hidePanel()}
 });$('closeP').onclick=hidePanel
}
function deactivate(){
 active=false;resetCombat();ui.large=false;walk?.setActive(false)
}
function activate(){
 active=true;walk.setActive(true);v.focus({preventScroll:true});if(navigator.userActivation?.isActive)walk.capture();
}
function pause(){
 if(mode!=='play'||shownResult)return;
 deactivate();soloFreeze=!session.online;buttons.hidden=true;options(true)
}
function resume(){
 if(mode!=='play')return;
 hidePanel();soloFreeze=false;buttons.hidden=false;prevFrame=performance.now();activate()
}
function options(ingame=false){
 const lines=[['W / '+walk.backKey,'前进 / 后退'],['A / D','左移 / 右移'],['Shift','疾跑'],['空格 ×2','二段跳 / 踩跳板飞跃'],['贴墙按住空格','蹬墙跑'],['C / Ctrl','滑铲 · 跳起保速'],['W + 空格','翻越边缘'],[walk.hookKey,'钩爪 · 再按松开'],['Q','角色战术技能'],['X','终极绝招 (100% 释放)'],['E','操作机关 / 夺取裂境空投'],['鼠标左 / 右','开火 / 开镜'],['对准黄梯按 W','爬上车顶'],['R','换弹'],['M','战术全景地图'],['P / ESC','菜单']];
 showPanel('options','<div class="kicker">RIFTLINE</div><h2>'+(ingame?session.online?'战斗菜单':'已暂停':'作战设置')+'</h2>'+
 '<div class="config"><section class="controlsPanel"><div class="sectionHead"><h3>操作与画面</h3></div>'+
 '<label>移动按键<select id="movement"><option value="wasd">WASD　·　F 钩爪</option><option value="wafd">WAFD　·　S 钩爪</option></select></label>'+
 '<label>渲染上限<select id="preset">'+['竞技 · 1080p','高清 · 1440p','超清 · 4K'].map((k,i)=>'<option value="'+i+'" '+(quality===i?'selected':'')+'>'+k+'</option>').join('')+'</select></label>'+
 '<label>转向灵敏度<input type="range" min="0.3" max="2" step=".05" value="'+sense+'" id="sense"><span id="mult">'+sense.toFixed(2)+'</span></label>'+
 '<label>开镜灵敏度<input type="range" min="0.3" max="1.4" step="0.05" id="zoom" value="'+zoom+'"><span id="zoomVal">'+zoom.toFixed(2)+'</span></label></section>'+
 audioOptions.markup()+'</div>'+
 '<div class="shortcuts"><h3>快捷键</h3><div class="keys">'+lines.map(([k,v])=>'<div><kbd>'+k+'</kbd> '+v+'</div>').join('')+'</div></div>'+
 (ingame&&session.online?'<div class="roomNote"><span>'+(roomServer?.origin===friends?'好友直连房由房主维持，离开后房间关闭。':'联机对局继续进行，房主离线后将尝试由队友接管。')+'</span><button id="shareP">'+(web?'复制邀请链接':'复制房间码')+'</button></div>':'')+
 '<div class="row actions"><button class="main" id="closeP">'+(ingame?'继续作战':'返回大厅')+'</button>'+(ingame?'<button id="homeP">返回大厅</button>':'')+'</div>');
 $('movement').value=walk.backKey==='F'?'wafd':'wasd';
 $('movement').onchange=()=>{
   const value=$('movement').value;store('movement',value);walk.setLayout(value==='wafd');
   $('hookKey').textContent=walk.hookKey;
   options(ingame)
 };
 audioOptions.bind(panel,hero);
 $('preset').title='显示分辨率取决于屏幕与浏览器窗口大小。选项为渲染像素上限。';$('preset').onchange=e=>{quality=+e.target.value;store('quality',quality);walk.quality?.(quality)};
 $('sense').oninput=e=>{sense=+e.target.value;store('sense',sense);$('mult').textContent=sense.toFixed(2)};
 $('zoom').oninput=()=>{zoom=+$('zoom').value;store('zoom',zoom);$('zoomVal').textContent=zoom.toFixed(2)};
 $('closeP').onclick=ingame?resume:hidePanel;if(ingame)$('homeP').onclick=back;if($('shareP'))$('shareP').onclick=copy
}
function openFriends(){
 if(!window.RTCPeerConnection&&!(web&&window.WebSocket&&window.crypto?.subtle)){tell('浏览器不支持直连，请用新版 Chrome 或 Edge',3300);return}
 if(web){
  showPanel('friends','<div class="kicker">RIFTLINE　/　'+teamSize+' V '+teamSize+'</div><h2>好友直连</h2>'+
   '<p>创建房间后，把自动复制的链接发给好友。点开就能加入「'+world(index).name+'」（'+teamSize+'v'+teamSize+(fillBots?' · 智能人机补位':' · 纯真人对战')+'）。</p>'+
   '<button id="friendHost" class="main">创建并复制邀请链接</button>'+
   '<p>请房主留在游戏里。优先连接房主，直连失败时自动切换备用线路。仅向信任的朋友分享链接。</p>'+
   '<div class="row"><button id="closeP">返回大厅</button></div>');
  $('closeP').onclick=hidePanel;
  $('friendHost').onclick=()=>{hidePanel();start(true,true)};
  return
 }
 showPanel('friends','<div class="kicker">RIFTLINE　/　P2P</div><h2>好友直连</h2>'+
 '<p>用免费 PeerJS 服务配对，战斗数据在玩家间直传。双方网络需允许 WebRTC 直连，房主离开后房间关闭。请只邀请信任的好友。</p>'+
 '<button id="friendHost" class="main">创建直连房　·　'+world(index).name+'</button>'+
 '<label for="friendCode">加入已有房间</label><div class="row" id="friendRow"><input id="friendCode" maxlength="360" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="粘贴直连房间码或邀请链接"><button id="friendJoin">加入</button></div>'+
 '<small id="friendHint" role="status">'+(web?'网页邀请链接也可以在独立包里粘贴。':'两人都打开游戏，把房主复制的房间码粘贴到这里。')+'</small>'+
 '<div class="row"><button id="closeP">返回大厅</button></div>');
 $('closeP').onclick=hidePanel;
 $('friendHost').onclick=()=>{hidePanel();start(true,true)};
 $('friendJoin').onclick=()=>{
   const join=readCode($('friendCode').value);
   if(!join){$('friendHint').textContent='未识别直连房间码，请复制完整的 RF21 房间码或直连链接。';return}
   invite=join;index=join.map;hidePanel();start(true,true)
 };
 $('friendCode').onkeydown=e=>{if(e.key==='Enter')$('friendJoin').click();else if(e.key==='Escape')hidePanel()}
}
function clearInvite(){
 invite=null;
 if(location.hash)try{history.replaceState(null,'',location.href.split('#')[0])}catch{}
}
function menuInit(){
 $('name').value=setting('name','突击手'+(100+floorRand(900)));
 for(let h=0;h<profiles.length;h++){
  const b=document.createElement('button');b.style.setProperty('--hc',profiles[h][9]);
  b.innerHTML='<svg viewBox="0 0 32 32"><path fill="currentColor" fill-rule="evenodd" d="'+icons[h]+'"/></svg>'+profiles[h][0];
  b.onclick=()=>selectHero(h);$('soldiers').append(b)
 }
 if($('squadBar')){
  $('squadBar').querySelectorAll('[data-team]').forEach(b=>b.onclick=()=>{
   teamSize=+b.dataset.team;store('teamSize',teamSize);drawArena()
  });
  $('botToggle').onclick=()=>{
   fillBots=!fillBots;store('fillBots',fillBots);drawArena();
   tell(fillBots?'已开启智能人机补位，随时满编激战':'已设为纯真人待机，空位留给好友加入',1800)
  }
 }
 selectHero(profiles[setting('class',0)]?setting('class',0):0);drawArena();
 $('arena').onclick=()=>pick();$('play').onclick=()=>start(!!invite,!!invite?.peer);
 $('host').onclick=()=>{if(invite){clearInvite();drawArena()}else if(web)start(true);else openFriends()};
 $('friends').onclick=openFriends;
 if(web)window.addEventListener('hashchange',()=>{
   if(mode!=='home'||session||!$('boot').hidden)return;
   const join=readCode(location.hash);
   if(join){invite=join;index=join.map;drawArena();start(true,true)}
 });
 $('menu').onclick=pause;$('copy').onclick=copy;$('settings').onclick=()=>options(false);
 const syncFs=()=>{
   const on=!!document.fullscreenElement;
   if($('fsLobby'))$('fsLobby').textContent=on?'退出全屏':'全屏防误触';
   if($('fsGame'))$('fsGame').textContent=on?'退出全屏':'全屏防误触';
   if(on)try{navigator.keyboard?.lock?.(['KeyW','KeyA','KeyS','KeyD','KeyR','KeyF','KeyQ','KeyX','Space','Escape'])?.catch(()=>{})}catch{}
   else try{navigator.keyboard?.unlock?.()}catch{}
 };
 const toggleFs=async()=>{
   try{
     if(document.fullscreenElement)await document.exitFullscreen();
     else await document.documentElement.requestFullscreen();
   }catch{tell('当前浏览器不支持网页全屏，建议按 F11 或用 C 键滑铲',2200)}
   syncFs();if(mode==='play'&&!menu)activate();
 };
 if($('fsLobby'))$('fsLobby').onclick=toggleFs;
 if($('fsGame'))$('fsGame').onclick=toggleFs;
 document.addEventListener('fullscreenchange',syncFs);
}
function floorRand(k){return Math.floor(random()*k)}
function addr(){
 const code=session.room+'-'+index;
 if(roomServer?.origin===friends){
   if(!web)return 'RF21-'+code;
   const url=new URL(location.href);
   url.search=peerOnly?'':'?v=22';
   url.hash=inviteKey?'p23-'+code+'-'+inviteKey:'p22-'+code;
   return url.href
 }
 return (roomServer?.origin||location.origin)+'/?v=22#'+code
}
async function copy(){
 if(!session?.online)return;
 const s=addr();
 try{await navigator.clipboard.writeText(s);tell(web?'房间链接已复制，发给好友即可加入':'直连房间码已复制，发给使用独立包的好友',2700)}
 catch{
  if(mode==='play'&&!menu)pause();
  if(!menu)return;
  let e=$('linkText');if(!e){e=document.createElement('input');e.id='linkText';e.style.width='100%';e.readOnly=true;panel.append(e)}
  e.value=s;e.focus();e.select();tell('已选中邀请信息，按 Ctrl + C 复制')
 }
}
let routeState=null,netCount=-1,netRefresh=0;
const magazine=new Set();
function paintNetwork(){
 const o=routeState;if(!o||!session?.online)return;
 let seats=0;
 for(const u of session.match?.units||[])if(!u.bot)seats++;
 const now=performance.now();
 if(netCount===seats&&now<netRefresh)return;
 netRefresh=now+600;
 netCount=seats;
 const selected=!session.lead&&({direct:'直连',assist:'队友转发',ws:'实时中继',edge:'边缘中继',http:'房间中继'})[session.network?.path];
 const path=(o.peerRoom&&session.lead&&o.relay?(o.live?'混合连接':'备用中继'):null)||selected||(o.bridge?'队内转发':o.live?(session.lead&&o.live<seats-1?'混合连接':'直连'):'中继');
 const n=session.network;
 ui.netColor=o.err||o.lost||n?.loss>5?gold:aqua;
 ui.net=o.err?'网络重试中':o.lost?'等待房主重新连接':seats>1?'联机 '+seats+' 人  ·  '+(o.peerRoom?'好友房  ·  ':roomServer?.label?roomServer.label+'  ·  ':'')+path:'联机房  ·  等待好友';
 ui.diag=seats>1&&n&&(n.rtt>0||n.loss>0)?(session.lead?'服务往返 ':'指令往返 ')+(n.rtt>0?round(n.rtt)+' ms':'—')+'   /   请求失败 '+round(n.loss||0)+'%':''
}
function status(o){
 if(o.peerReady){tell('好友房已就绪，按 P 可再次复制邀请',2600);return}
 if(o.peerRoom&&o.notice&&o.err&&mode==='play')tell(o.notice,3800);
 if(o.replaced){const prior=session;queueMicrotask(()=>{if(prior===session){back();tell('房主已切换，请从原邀请链接重新加入',3400)}});return}
 if(o.promoted||o.migrated){
   netCount=-1;visual.clear();magazine.clear();
   tell(o.promoted?'你已接管房间，对局继续':'已切换房主，对局继续',2400);return
 }
 if(o.shotRejected||o.shotUnconfirmed){
   if(o.rejectedIds&&session?.me?.life===playerLife&&session.me.hp>0){
     for(const cid of o.rejectedIds)if(magazine.delete(cid))ui.ammo=Math.min(profiles[hero][3],ui.ammo+1)
   }
   tell(o.shotRejected?`网络波动，${o.shotRejected} 发未执行`:`网络波动，${o.shotUnconfirmed} 发未确认`,1400);return
 }
 routeState=o;netCount=-1;paintNetwork();
 const s=$('waiting');
 if(s)s.textContent=o.notice||(o.full?'房间已满，正在等待空位':o.err?'连接失败，正在重试':o.online?'已连接，正在同步对局':'正在寻找房主，请确认对方仍在房间')
}
function home(){
 sound.tunnel(false);walk.enablePads?.(false);
 mode='home';hidePanel();buttons.hidden=true;portrait.hidden=false;hud.clear();ui.feed=[];
 walk.load(world(4),[78,43,3.88]);walk.stop();fx.reset();walk.camera.fov=35;walk.camera.updateProjectionMatrix();drawArena()
}
function back(){
 session?.stop();session=null;
 if(invite)clearInvite()
 tell('');home()
}
function newLife(){
 const me=session.me;
 walk.respawn([me.x,me.z,me.y],me.yaw,-.055);
 magazine.clear();playerLife=me.life;ui.hit=ui.hitSum=ui.bloom=ui.localShot=ui.contact=ui.crackFlash=0;ui.hitTarget=null;ui.crit=ui.blocked=ui.fatal=ui.cracked=ui.shieldHit=false;ui.ammo=profiles[hero][3];ui.reload=0;nextShot=0;ui.hook=0;ui.hurt=0;justDead=false;gun.reset();
 resetCombat()
}
function ready(){
 ui.feed.length=0;
 const me=session.me;if(!me)return;
 arena=session.match.map;mode='play';hidePanel();buttons.hidden=false;portrait.hidden=true;
 if(web&&!history.state?.riftGuard)try{history.pushState({riftGuard:1},'',location.href)}catch{}
 $('copy').hidden=!session.online;$('copy').textContent=web?'复制邀请链接':'复制房间码';
 walk.enablePads?.(!!session.match.apex);
 walk.camera.fov=72;walk.camera.updateProjectionMatrix();walk.load(arena,[me.x,me.z,me.y]);fx.reset();
 ui.diag='';ui.net='联机房  ·  连接中';ui.netColor=gold;netCount=-1;ui.feed=[];ui.hit=ui.hurt=ui.crackFlash=0;ui.large=false;ui.online=session.online;
 newLife();activate();soloFreeze=false;shownResult=false;visual.clear();battleAudio.clear();skillLock=0;
 frameCount=frameSum=0;ui.fps=0;prevFrame=lastStamp=playingSince=performance.now();
 const sq=session.match.teamSize||teamSize;
 if(web&&invite?.peer&&!navigator.userActivation?.hasBeenActive)tell('已加入好友房　·　点击画面控制准星',4200);
 else tell(arena.name+'　/　'+sq+'v'+sq+' '+playlists[arena.rule].title+'　·　进化护甲已激活',1900)
}
function start(remote,p2p=false){
 roomServer=remote?p2p?{origin:friends,label:'好友直连'}:regions.select():null;
 if(roomServer?.error){tell(roomServer.error,1800);return}
 if(!web||navigator.userActivation?.hasBeenActive)sound.unlock();
 const name=$('name').value.trim().slice(0,9)||'突击手';store('name',name);
 session?.stop();hero=+hero;routeState=null;netCount=-1;
 for(let j=0;j<8;j++)world(index,[!!(j&1),!!(j&2),!!(j&4)]);
 inviteKey=web&&p2p&&window.crypto?.subtle?(invite?invite.secret:Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')):undefined;
 const effectiveFill=remote?fillBots:true;
 let cur=roomSession({id:invite?.room,map:index,hero,name,remote,inviteKey,origin:roomServer?.origin,apex:true,teamSize,fillBots:effectiveFill,event:onEvent,ready:()=>{if(session===cur)ready()},status:o=>{if(session===cur)status(o)}});session=cur;
 session.start();if(cur.lead)ready();else{
  mode='wait';portrait.hidden=true;
  showPanel('wait','<div class="kicker">联机房</div><h2>正在加入战斗</h2><p id="waiting">等待房主同步场景…</p><div class="row"><button id="cancel">返回大厅</button></div>');$('cancel').onclick=back
 }
 joined=performance.now();
 if(cur.lead&&remote)copy()
}
function closest(i){
 const all=arena.triggers[i],p=walk.player;
 return all.reduce((a,b)=>hypot(p.x-a[0],p.z-a[1])<hypot(p.x-b[0],p.z-b[1])?a:b)
}
function near(){
 if(!arena)return -1;
 let r=5.2,idx=-1;const p=walk.player;
 for(let i=0;i<arena.actions.length;i++)if(!arena.flags[i]){
   const [x,z]=closest(i),d=hypot(p.x-x,p.z-z,p.y-.7);
   if(d<r){idx=i;r=d}
 }
 return idx
}
function crashWindow(n,p){
 if(!active||mode!=='play'||!session?.me?.hp||session.interrupted||arena?.flags[n]!==false||
    !arena.triggers[n]?.some(([x,z])=>hypot(p.x-x,p.z-z)<6.3))return false;
 return !!session.command('e',n,p)
}
function interact(){
 if(!active||!session?.me?.hp||mode!=='play')return;
 const dp=session.match?.drop,p=walk.player;
 if(session.match?.apex&&dp?.open&&hypot(p.x-dp.x,p.z-dp.z)<5.1&&Math.abs(p.y-(dp.y||0))<3.2){
   session.command('e',99,p);sound.play('use');return
 }
 const n=near();
 if(n>=0){session.command('e',n,p);sound.play('use')}
 else tell('靠近空投舱或黄色机关再按 E，按 M 查看地图')
}
// Render the guest's own tracer on the firing frame. Only a real host
// event can play a hit sound, show damage or grant a kill.
function localTrace(me,cid){
 if(cid&&!session.lead)magazine.add(cid);
 if(session.lead||!cid||!ui.people)return;
 const p=previewShot(session.match.map,me,ui.people);
 const x=me.x+.6*sin(me.yaw)+.19*cos(me.yaw),z=me.z-.6*cos(me.yaw)+.19*sin(me.yaw);
 fx.shot({x,y:walk.player.eyeY-.15+sin(me.pitch)*.6,z},p,me.team,false,me.arc>0);
 ui.localShot=cid;
 ui.contact=p.contact?0.115:0
}
function onEvent(e){
 if(!session?.me)return;
 const ms=session.match,me=session.me,a=ms.units.find(u=>u.id===e.from),b=ms.units.find(u=>u.id===e.to);
 if(e.type==='ray'&&a){
   const src=a.bot&&!session.lead?ui.people?.find(v=>v.id===a.id&&v.life===a.life)||a:a;
   let x=src.x+.6*sin(src.yaw),z=src.z-.6*cos(src.yaw),y=src.y+(src.slide?.81:1.39);
   if(a===me){x+=.19*cos(a.yaw);z+=.19*sin(a.yaw);y=walk.player.eyeY-.15+sin(a.pitch)*.6}
   if((e.life!=null&&a.life!==e.life)||ms.time-e.at>.55)return;
   battleAudio.shot(ms,me,src,e);
   if(e.trace===false||a===me&&!session.lead&&e.cid!=null&&e.cid<=ui.localShot)return;
   fx.shot({x,y,z},e,a.team,e.burst,e.arc);
   if(e.burst)battleAudio.worldCue(ms,me,'explosion',e)
 }
 if(e.type==='hit'&&e.delayed){
  if(a===me)tell('延迟确认　'+(e.dead?'已击倒':'命中')+'　'+e.damage+' 伤害',1350);
  return
 }
 if(e.type==='hit'&&a&&b){
  if(e.cracked||e.shieldHit)fx.shieldHit?.({x:b.x,y:b.y+1.15,z:b.z},b.evoTier||0,!!e.cracked);
  if(b===me){
   ui.hurt=.31;sound.play(e.cracked?'crack':'hurt');
   if(e.cracked)tell('⚠ 护甲碎裂！寻找掩体恢复护甲',1350)
  }
  if(a===me){if(e.cid===ui.localShot)ui.contact=0;
   // Group pellets and short bursts by victim. A kill on a later pellet
   // still plays its own confirmation. Never infer damage from a local ray.
   const follow=ui.hitTarget===b.id&&ui.hit>0&&!ui.fatal;
   const pellet=follow&&e.cid!=null&&ui.hitId===e.cid;
   ui.hitTarget=b.id;ui.hitId=e.cid;ui.hitSum=(follow?ui.hitSum:0)+e.damage;
   ui.crit=!!(e.crit||pellet&&ui.crit);ui.blocked=!!e.blocked;
   ui.cracked=!!(e.cracked||pellet&&ui.cracked);ui.shieldHit=!!e.shieldHit&&!ui.cracked;
   if(e.cracked)ui.crackFlash=.35;
   ui.dmg=e.damage;ui.hit=e.dead?.32:.22;ui.fatal=e.dead;
   if(!pellet||e.dead)sound.play(e.dead?'kill':e.cracked?'crack':e.crit?'critical':e.blocked?'deflect':'hit');
   if(e.dead)tell('击倒 '+b.name+(e.loot?'　夺取 '+e.loot+' 份情报':'    +'+(e.points||3))+(e.royal?'　全队战技刷新':''),1300)}
  if(e.dead)ui.feed.push({t:a.name+'   ×   '+b.name,c:a.team?red:aqua,end:performance.now()+3650})
 }
 if(e.type==='evo'&&a===me){
  sound.play('ult');
  tell('进化护甲升级　·　'+['白甲 LV1','蓝甲 LV2','紫甲 LV3','神话红甲 LV4'][e.tier]+' ('+e.max+')',1900)
 }
 if(e.type==='ult'){
  if(a===me)tell('★ 终极绝招　·　'+(profiles[e.hero]?.[10]||'已释放'),1450);
  else{
   battleAudio.worldCue(ms,me,'ult',e);
   if(e.name)ui.feed.push({t:(e.team===me.team?'★ ':'⚠ ')+e.name+'  '+(profiles[e.hero]?.[10]||'终极技'),c:e.team===me.team?aqua:red,end:performance.now()+3400})
  }
 }
 if(e.type==='drop'){
  if(e.state==='inbound')tell('⚡ 裂境空投即将降落　·　争夺进化护甲与 +12 分',2300);
  else if(e.state==='landed'){battleAudio.worldCue(ms,me,'explosion',e);tell('📦 裂境空投已降落！靠近按 E 夺取',2400)}
  else if(e.state==='claimed'){
   sound.play(e.team===me.team?'ult':'hurt');
   tell((e.team===me.team?'我方 ':'敌方 ')+(e.name||'战员')+' 夺取裂境空投！全队护甲进化 +12 分',2500)
  }
 }
 if(e.type==='charge'&&a===me){sound.play('skill');tell('⚡ 超频充能　·　终极技 +35% / 护甲恢复',1250)}
 if(e.type==='bank'&&a===me)tell('情报上传成功　+'+e.value,1600);
 if(e.type==='shift')tell('据点已转移　前往 '+tags[e.zone]+' 点',1800);
 if(e.type==='open'){
  if(!ms.map.actions[e.n])return;
  const [x,z]=closest(e.n);
  const panels=ms.map.boxes.filter(b=>b.trigger===e.n&&b.y<.38);
  // Some switches (the foundry press and furnace) are several metres away.
  const panel=panels.sort((a,b)=>hypot(a.x-x,a.z-z)-hypot(b.x-x,b.z-z))[0];
  const impact=panel||{x,z};
  const broken=panel?.kind==='break'||panel?.kind==='glass';
  if(panel?.kind==='door')fx.raise(panel);
  if(broken)fx.breakAt({x:impact.x,y:1.25,z:impact.z},panel);
  if(broken||a!==me)battleAudio.worldCue(ms,me,panel?.kind==='glass'?'glass':broken?'break':'use',impact);
  if(ms.map.id===4&&e.n===3){
    battleAudio.worldCue(ms,me,'explosion',{x:184,y:.7,z:29});
    for(let z=24;z<=34;z+=5)fx.breakAt({x:184,y:.35,z});
  }
  if(ms.map.id===4&&e.n>=2)tell(['检修玻璃已碎　·　车厢打通','尾桥已断　·　改走中桥','车钩解锁　·　货运平台展开','列车转入支线　·　指挥车直通桥展开'][e.n-2],2100);
  else tell(ms.map.actions[e.n].label+(a===me&&ms.map.rule===0?'　·　战技已刷新':'　·　通道已开放'));
 }
 if(e.type==='join')tell(e.name+' 已加入'+(e.team?'红队':'蓝队'));
 if(e.type==='skill'&&a){
   if(a===me)tell(profiles[me.hero][1],780);
   else battleAudio.worldCue(ms,me,'skill',a)
 }
}
function finish(){
 shownResult=true;deactivate();buttons.hidden=true;
 const ms=session.match,me=session.me;
 const won=ms.win===me.team;
 sound.play(won?'victory':'loss');
 showPanel('end','<div class="kicker">'+arena.name+'　/　行动结束</div><h2>'+(ms.win===2?'双方平局':won?'战斗胜利':'战斗失利')+'</h2><div class="row"><h2 style="color:'+aqua+'">'+ms.scores[0]+'</h2><h2> / </h2><h2 style="color:'+red+'">'+ms.scores[1]+'</h2></div><p>你的战绩　击倒 '+me.k+'　阵亡 '+me.d+'　｜　用时 '+Math.round(ms.time)+' 秒</p><div class="row"><button class="main" id="again">'+(session.lead?'再来一局':'回到大厅')+'</button><button id="more">选择地图</button></div>');
 $('again').onclick=session.lead?()=>session.restart():back;$('more').onclick=()=>{back();pick()}
}
function resetCombat(){
 pressed=aim=wasSliding=reloadQueued=false;tap=skillBuffer=hookBuffer=ultBuffer=0
}
function ability(){
 const u=session.me;
 if(u.cd>0||skillLock>0)return false;
 if(hero===0&&!walk.dash())return false;
 if(hero===0)walk.boost?.(1.24,2.2);
 if(hero===5){walk.dash?.();walk.boost?.(1.32,2.2)}
 if(hero===6){walk.jet?.(12.2);walk.boost?.(1.16,1.8)}
 if(hero===8){walk.dash?.();walk.boost?.(1.22,1.6)}
 if(hero===9){walk.dash?.();walk.boost?.(1.25,1.8)}
 session.command('q',null,walk.player);skillLock=.6;sound.play('skill');return true
}
function ultimate(){
 const u=session?.me;
 if(!u?.hp||!session.match?.apex)return false;
 if((u.ult||0)<100){tell('终极绝招充能中　'+Math.floor(u.ult||0)+'%',900);return true}
 if(hero===0||hero===6||hero===8||hero===9)walk.boost?.(1.28,8);
 if(hero===6)walk.jet?.(13.2);
 session.command('x',null,walk.player);sound.play('ult');return true
}
function hookPress(){
 if(walk.hooked){walk.grapple();return true}
 if(ui.hook>0)return false;
 if(walk.grapple()){ui.hook=4.5;sound.play('grapple')}
 else tell('瞄准 45 米内的固定结构',980);
 return true
}
function reload(){
 if(ui.reload||ui.ammo===profiles[hero][3])return;
 ui.reload=.001;sound.play('reload')
}
function inputs(){
 window.addEventListener('pointerdown',sound.unlock,true);
 window.addEventListener('keydown',e=>{if(!e.repeat)sound.unlock()},true);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sound.unlock()});
 v.addEventListener('contextmenu',e=>e.preventDefault());
 // Prevent accidental Ctrl+W (Slide + Forward), Ctrl+R, or accidental tab close from killing an active match.
 window.addEventListener('beforeunload',e=>{
   if(mode==='play'||mode==='wait'||session?.online){e.preventDefault();e.returnValue=''}
 });
 // Block gaming-mouse thumb Back/Forward side buttons (buttons 3 & 4) from navigating out of the match.
 const blockSideBtn=e=>{if((mode==='play'||mode==='wait')&&(e.button===3||e.button===4)){e.preventDefault();e.stopPropagation()}};
 window.addEventListener('mousedown',blockSideBtn,true);
 window.addEventListener('mouseup',blockSideBtn,true);
 window.addEventListener('auxclick',blockSideBtn,true);
 window.addEventListener('popstate',()=>{
   if(mode==='play'||mode==='wait'){
     try{history.pushState({riftGuard:1},'',location.href)}catch{}
     tell('已拦截后退键防闪退　·　按 P 打开菜单返回大厅',1800)
   }
 });
 // Keep multiplayer P2P / relay heartbeat alive when a player briefly alt-tabs to WeChat/QQ (rAF pauses in hidden tabs).
 setInterval(()=>{
   if(!document.hidden||!session?.online)return;
   const now=performance.now(),dt=min(.09,max(.001,(now-prevFrame)/1000));
   prevFrame=now;
   try{session.step(dt)}catch{}
 },120);
 // Pointer events only bracket the whole mouse chord. Mouse events report every button transition.
 v.addEventListener('mousedown',e=>{
   if(!active||ui.large||!session?.me?.hp)return;
   // A deliberate trigger or scope press interrupts a partial reload. Empty
   // magazines still need their complete reload before a shot is possible.
   if((e.button===0||e.button===2)&&ui.ammo>0){ui.reload=0;reloadQueued=false}
   if(e.button===0){pressed=true;tap=.105}
   if(e.button===2)aim=true
 });
 window.addEventListener('mouseup',e=>{
   if(e.button===0)pressed=false;
   if(e.button===2)aim=false
 },true);
 const cancel=resetCombat;
 window.addEventListener('pointercancel',cancel);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
 document.addEventListener('pointerlockchange',()=>{$('gameBtns').hidden=!!document.pointerLockElement||mode!=='play'||!!menu;if(!document.pointerLockElement){cancel();if(active&&mode==='play'&&!menu&&session?.me?.hp)pause()}});
 window.addEventListener('blur',()=>{resetCombat();if(mode==='play'&&!menu&&!session?.online)pause()});
 window.addEventListener('keydown',e=>{
   const key=walk.controlCode(e);
   if(e.target.tagName==='INPUT'&&e.target.type!=='range')return;
   // Block browser shortcuts when holding Ctrl to slide during a match (even while dead/respawning).
   if(mode==='play'&&e.ctrlKey&&['KeyW','KeyR','KeyS','KeyD','KeyF','KeyA','KeyE','KeyQ','KeyX','KeyG','KeyH','KeyJ','KeyP'].includes(key)){
     e.preventDefault();
   }
   if(e.altKey||e.repeat||e.metaKey)return;
   if(key==='Escape'||key==='KeyP'){
    if(menu==='options')return mode==='play'?resume():hidePanel();
    if(menu==='pick'||menu==='friends')return hidePanel(); 
    if(mode==='play'&&!menu)pause();return
   }
   if(!active||mode!=='play'||!session?.me?.hp)return;
   if(key==='Enter'&&session.lead&&!session.armed){session.engage();tell('作战开始，好友仍可加入');return}
   if(key==='KeyM'){ui.large=!ui.large;resetCombat();return}
   if(ui.large)return;
   if(['KeyR','KeyF','KeyQ','KeyX'].includes(key))e.preventDefault();
   if(key==='KeyR'){if(tap>0)reloadQueued=true;else reload()}
   if(key==='KeyF')hookBuffer=hookPress()?0:.115;
   if(key==='KeyQ')skillBuffer=ability()?0:.115;
   if(key==='KeyX')ultBuffer=ultimate()?0:.115;
 });
 window.addEventListener('pagehide',()=>session?.stop())
}
function combat(dt){
 const me=session.me,p=walk.player;
 ui.interrupted=session.interrupted;
 if(me.life!==playerLife)newLife();
 if(!me.hp){
   justDead=true;resetCombat();
 }else if(active){
   for(let k of ['x','y','z','yaw','pitch'])me[k]=p[k];me.speed=walk.speed;me.slide=walk.sliding;
   me.footing=walk.runningWall?2:walk.grounded?0:1;
   if(me.ultOn>0&&(me.hero===0||me.hero===6))walk.boost?.(1.26,.2);
   const spec=profiles[hero];
   ui.hook=max(0,ui.hook-dt);skillLock=max(0,skillLock-dt);
   if(skillBuffer>0)skillBuffer=ability()?0:skillBuffer-dt;
   if(hookBuffer>0)hookBuffer=hookPress()?0:hookBuffer-dt;
   if(walk.sliding&&!wasSliding)sound.play('slide');
   wasSliding=walk.sliding;
   if(ui.reload){
    ui.reload+=dt/spec[6];if(ui.reload>=1){magazine.clear();ui.reload=0;ui.ammo=spec[3]}
   }
   nextShot=nextShot>0?max(-.016,nextShot-dt):0;
   if((tap>0||pressed)&&!ui.interrupted&&!ui.large&&nextShot<=0&&ui.reload===0){
    if(ui.ammo>0){
     ui.bloom=Math.min(13,(ui.bloom||0)+([5.6,3.8,9.3,6.2,12.5,6.4,3.4,4.5,8.6,6][hero]??5.6));
     tap=0;localTrace(me,session.command('f',aim,undefined,visual.time,visual.playerTime));sound.play('shot'+hero,1,{gunGroup:'selfGun'});shotFrame=true;ui.ammo--;nextShot+=spec[5];
     if(ui.ammo<4)sound.play('lastRound',.68,{rate:1.15-ui.ammo*.095})
    }else reload()
   }
   if(tap>0)tap=max(0,tap-dt);
   if(reloadQueued&&!tap){reloadQueued=false;reload()}
 }
}
function actors(dt){
 const me=session.me,ms=session.match;
 walk.worldTime(ms.time,dt);
 // Portal, lights, HUD and reflections share the train's clock and carriage position.
 const phase=ms.time%60+(walk.player.x-108)/36;
 ui.portal=ms.map.id===4?phase:-10;
 sound.tunnel(ui.portal>=12&&ui.portal<21);
 ui.people=visual.update(ms,me,session.lead,dt);
 battleAudio.update(ms,me,ui.people,dt);
 squad.update(ui.people,dt,me.team,walk.camera,ms.map.id===4);
 fx.syncArena?.(ms,me,dt)
}
function draw(now){
 try{
  const dt=min(.09,max(.001,(now-prevFrame)/1000));prevFrame=now;
  if(mode!=='play'){
   if(now-displayLag>(walk.software?130:33)){
    displayLag=now;
    walk.frame(.034,()=>{
     const cam=walk.camera;const aspect=cam.aspect,wide=aspect>1.18;
     cam.position.set(115.62,4.88,45.55);cam.lookAt(wide?118.1:119,4.83,wide?41.95:43);
     if(wide)cam.setViewOffset(innerWidth,innerHeight,innerWidth*.048,0,innerWidth,innerHeight);
     else if(cam.view?.enabled)cam.clearViewOffset();
     cam.updateMatrixWorld();preview.yaw=-1.52+.095*sin(now*.00066);squad.update([preview],.034,0)
    })
   }
   session?.step(dt);
   return
  }
  const me=session?.me,ms=session?.match;
  if(!me||!ms)return;
  if(session.online&&ms.win>=0)session.step(dt);
  if(!soloFreeze&&!shownResult){
   if(walk.camera.view?.enabled)walk.camera.clearViewOffset();
   if(arena!==ms.map){arena=ms.map;walk.load(arena,false)}
   if(!me.hp&&!justDead)walk.setActive(false,true);
   if(me.hp&&justDead&&active)walk.setActive(true);
   if(ultBuffer>0)ultBuffer=ultimate()?0:max(0,ultBuffer-dt);
   walk.setAim(aim&&!ui.reload,sense,zoom);shotFrame=false;
   walk.frame(dt,()=>{
    combat(dt);session.step(dt);actors(dt);fx.step(dt);
   });
   if(me.hp)gun.draw(dt,{ammo:ui.ammo,ads:aim&&!ui.reload,run:walk.speed>6.7&&!pressed,slide:walk.sliding,speed:walk.speed,reload:ui.reload,fire:shotFrame,weapon:hero,tunnel:ui.portal>=12&&ui.portal<21,air:!walk.grounded,hook:walk.hooked});
   if(ui.contact>0)ui.contact=me.ack>=ui.localShot?0:ui.contact-dt;
   ui.bloom*=Math.exp(-dt*(aim?23:15));ui.hit-=dt;ui.hurt-=dt;if(ui.crackFlash>0)ui.crackFlash=max(0,ui.crackFlash-dt);
   frameCount++;frameSum+=dt;
   if(now-lastStamp>600){ui.fps=round(1000*frameCount/(now-lastStamp));frameSum=frameCount=0;lastStamp=now}
   if(session.online)paintNetwork();
   ui.feed=ui.feed.slice(-5);Object.assign(ui,{me,ms,walk,ads:aim&&!ui.reload,wait:!session.armed,isNew:now-playingSince<8000});hud.draw(ui);
   if(ms.win!==-1)finish()
  }
 }catch(err){
  console.error(err);
 }finally{
  requestAnimationFrame(draw);
 }
}
async function setup(){
 walk=createWalk(v,interact,crashWindow,pad=>{
  sound.play('pad');
  fx.shieldHit?.({x:pad.x,y:(pad.y||0)+.25,z:pad.z},1,true)
 });
 walk.quality?.(quality);
 walk.setLayout(setting('movement','wasd')==='wafd');$('hookKey').textContent=walk.hookKey;
 gun=createGun(walk.renderer);fx=createFX(walk.scene);const raw=atob(__UNIT__),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 [squad]=await Promise.all([createSquad(walk.scene,bytes.buffer),textures()]);
 menuInit();inputs();home();
 // Compile the tracer, debris and reticle passes while the loading screen is still up.
 const startFx=new T.Vector3(79,5,45),hitFx=new T.Vector3(92,5,41);
 fx.shot(startFx,hitFx,0,true);fx.step(.016);walk.frame(.016);
 gun.draw(.016,{weapon:hero,fire:true,ads:true,ammo:profiles[hero][3],speed:0,reload:0});
 fx.reset();gun.reset();walk.frame(.016);hud.prime(world(4),walk);
 if(typeof __DEV__!=='undefined'&&__DEV__)window.__game={get session(){return session},get ms(){return session?.match},get me(){return session?.me},get mode(){return mode},get ui(){return ui},walk,world,ready,start,back,interact};
 $('boot').hidden=true;
 if(web&&invite?.peer)start(true,true);
 requestAnimationFrame(draw);
 if(!peerOnly&&!invite?.peer)setTimeout(()=>regions.show(invite),0)
}
setup().catch(e=>{$('loading').textContent='无法启动 3D 场景，请在支持 WebGL 2 的电脑浏览器中开启硬件加速。';console.error(e)})
