const tabs=[
  {id:'core',title:'脚步与枪声',rows:[
    ['self','我的脚步','step0'],['ally','队友脚步','step1'],['enemy','敌人脚步','step2'],
    ['selfGun','我的枪声','shot0'],['allyGun','队友枪声','allyGun'],['enemyGun','敌人枪声','enemyGun']
  ]},
  {id:'combat',title:'战斗反馈',rows:[
    ['reload','武器换弹'],['hit','命中提示'],['kill','击倒提示'],
    ['hurt','受到攻击'],['skill','角色战技'],['explosion','爆炸冲击']
  ]},
  {id:'action',title:'行动与结算',rows:[
    ['slide','滑铲'],['grapple','钩爪'],['use','操作机关'],
    ['break','场景破坏'],['victory','胜利结算'],['loss','失败结算']
  ]}
];
const all=tabs.flatMap(tab=>tab.rows);
const mainKeys=new Set(tabs[0].rows.map(([k])=>k));
const percent=n=>Number.isFinite(n)?Math.max(0,Math.min(150,Math.round(n))):100;
const speaker=`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
 <path d="M3 9h4l5-4v14l-5-4H3z"/><path class="waves" d="M15.5 9a5 5 0 0 1 0 6M18 6a8.5 8.5 0 0 1 0 12"/>
 <path class="cross" d="M16 9.5l5 5m-5 0 5-5"/></svg>`;
function styles(){
  if(document.getElementById('soundSettingsCSS'))return;
  const style=document.createElement('style');style.id='soundSettingsCSS';
  style.textContent=`
.mixer.soundSettings{grid-template-rows:36px 38px auto;align-content:start;--row:35px}
.mixer .mixTabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-bottom:1px solid var(--rule)}
#panel .mixer .mixTabs button{position:relative;padding:5px 0 7px;border:0;background:none;color:#afc4d5;font-weight:600;font-size:13px}
#panel .mixer .mixTabs button:hover{color:#f2fbff;background:#81ddee0c}
#panel .mixer .mixTabs [aria-selected=true]{color:var(--cyan);background:linear-gradient(0deg,#54e6fb21,transparent)}
.mixer .mixTabs [aria-selected=true]::after{content:"";position:absolute;inset:auto 0 -1px;height:2px;background:var(--cyan)}
.mixer .mixRows{align-self:start;display:grid;grid-template-rows:repeat(6,var(--row));align-items:center;padding-top:3px}
.mixer .mixRows .fader{grid-template-columns:23px 62px minmax(0,1fr) 42px 60px;gap:9px;font-size:14px}
.mixer .mixRows .fader:nth-child(5)::before{content:none}
.mixer .mixRows .fader label{white-space:nowrap;cursor:pointer}
.mixer .mixRows output{font-variant-numeric:tabular-nums}
.mixer .mixRows .silent output{color:var(--hi);opacity:1}
.mixer .mixRows .silent input{--accent:var(--hi)}
#panel .mixer .mixRows button{padding:4px 6px}
#panel .mixer .mixRows .mixToggle{background:none;border:0;width:23px;height:28px;padding:1px}
.mixer .mixRows .mixToggle svg{display:block;width:18px;height:18px;color:#aecad9}
.mixer .mixRows .mixToggle:hover svg{color:var(--cyan)}
.mixer .mixRows .silent .mixToggle{opacity:1}
.mixer .mixRows .silent .mixToggle svg{color:var(--hi)}
.mixer .mixRows .mixToggle .cross,.mixer .mixRows .silent .waves{display:none}
.mixer .mixRows .silent .cross{display:block}
#panel .mixer .mixRows [data-hear]{font-size:12px;letter-spacing:.03em}
#panel .mixer .mixRows [data-hear]:active{color:var(--cyan);border-color:var(--cyan)}
@media(max-height:760px){
 .mixer.soundSettings{grid-template-rows:31px 34px auto;--row:32px}
}
@media(max-width:890px){
 .mixer.soundSettings{--row:37px}
}
@media(max-width:510px){
 .mixer .mixRows .fader{grid-template-columns:20px 53px minmax(0,1fr) 36px 43px;gap:5px;font-size:13px}
 .mixer .mixRows output{font-size:13px}
 #panel .mixer .mixRows button{padding:4px 1px}
 #panel .mixer .mixRows .mixToggle{width:20px}
 #panel .mixer .mixTabs button{font-size:12px}
}
`;
  document.head.append(style)
}
function rows(tab){
  return tab.rows.map(([key,label,cue=key])=>`<div class="fader" data-mix-key="${key}">
    <button type="button" class="mixToggle" data-mix-mute="${key}" aria-label="静音${label}">${speaker}</button>
    <label for="mix-${key}">${label}</label>
    <input type="range" min="0" max="150" step="1" id="mix-${key}">
    <output for="mix-${key}" id="pct-${key}"></output>
    <button type="button" data-hear="${cue}" aria-label="试听${label}"><svg viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" d="M2 1v10l9-5z"/></svg>试听</button>
  </div>`).join('')
}

export function createSoundSettings(sound,setting,store,tell){
  styles();
  // Keep the existing six levels under their original key, including saved zeros.
  const old=setting('mix',{}),effects=setting('mixEffects',{}),saved=setting('mixAudible',{});
  const mix={},prior={};
  let muted=!!setting('muted',false);
  function save(){
    const first={},rest={};
    for(const [key] of all)(mainKeys.has(key)?first:rest)[key]=mix[key];
    store('mix',first);store('mixEffects',rest)
  }
  for(const [key] of all){
    const n=mainKeys.has(key)?old[key]??(key.endsWith('Gun')?old.gun:undefined):effects[key];
    mix[key]=percent(n);prior[key]=percent(saved[key])||100;
    sound.setLevel(key,mix[key]/100)
  }
  if(Number.isFinite(old.gun))save();
  if(muted)sound.mute(true);

  function markup(){
    const buttons=tabs.map(tab=>`<button type="button" role="tab" data-mix-tab="${tab.id}" id="mixTab-${tab.id}" aria-controls="mixRows">${tab.title}</button>`).join('');
    return `<section class="mixer soundSettings" aria-label="分项音量">
      <div class="sectionHead"><h3>音量调节</h3>
        <button type="button" id="resetMix" title="将全部 18 项音量恢复为 100%">全部重置</button>
        <button type="button" id="mute" aria-label="总音效"></button>
      </div>
      <div class="mixTabs" role="tablist" aria-label="音效分类">${buttons}</div>
      <div id="mixRows" class="mixRows" role="tabpanel"></div>
    </section>`
  }
  function bind(panel,hero){
    const root=panel.querySelector('.mixer'),page=root.querySelector('#mixRows');
    const master=root.querySelector('#mute'),buttons=[...root.querySelectorAll('[data-mix-tab]')];
    function showMaster(){
      master.textContent=muted?'音效已关':'音效已开';
      master.setAttribute('aria-pressed',String(!muted));
      root.classList.toggle('muted',muted)
    }
    function display(row){
      const key=row.dataset.mixKey,n=mix[key],range=row.querySelector('input'),button=row.querySelector('.mixToggle');
      range.value=n;range.setAttribute('aria-valuetext',n+'%');
      range.style.setProperty('--fill',(n/1.5)+'%');
      row.querySelector('output').textContent=n+'%';
      row.classList.toggle('silent',!n);
      button.setAttribute('aria-pressed',String(!n));
      button.title=n?'单独静音':'恢复到 '+prior[key]+'%'
    }
    function change(row,n){
      const key=row.dataset.mixKey;
      if(!n&&mix[key]){prior[key]=mix[key];store('mixAudible',prior)}
      mix[key]=n;sound.setLevel(key,n/100);display(row);save()
    }
    function preview(key,label,cue){
      if(muted)return tell('请先打开音效');
      if(!mix[key])return tell(label+'已静音，点击喇叭恢复音量');
      sound.unlock();
      const opts={channel:'demo:'+key,gap:.07,preview:true,pan:0};
      if(key.endsWith('Gun')){
        const own=key==='selfGun',enemy=key==='enemyGun';
        sound.play('shot'+hero,own?1:enemy?.87:.69,{...opts,gunGroup:key,pan:own?0:enemy?.33:-.33,rate:own?1:enemy?.965:1.024})
      }else sound.play(cue,key==='self'||key==='ally'||key==='enemy'?.95:1,opts)
    }
    function select(index){
      const tab=tabs[index];
      buttons.forEach((b,i)=>{b.tabIndex=i===index?0:-1;b.setAttribute('aria-selected',String(i===index))});
      page.setAttribute('aria-labelledby',buttons[index].id);
      page.innerHTML=rows(tab);
      [...page.children].forEach((row,i)=>{
        const [key,label,cue=key]=tab.rows[i];
        display(row);
        row.querySelector('input').oninput=e=>change(row,e.target.valueAsNumber);
        row.querySelector('.mixToggle').onclick=()=>change(row,mix[key]?0:prior[key]);
        row.querySelector('[data-hear]').onclick=()=>preview(key,label,cue)
      })
    }
    buttons.forEach((b,i)=>{
      b.onclick=()=>select(i);
      b.onkeydown=e=>{
        const n=buttons.length;
        const next={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[e.key];
        if(next==null)return;
        e.preventDefault();e.stopPropagation();select(next);buttons[next].focus()
      }
    });
    root.querySelector('#resetMix').onclick=()=>{
      for(const [key] of all){mix[key]=prior[key]=100;sound.setLevel(key,1)}
      save();store('mixAudible',prior);
      [...page.children].forEach(display);
      tell('已将全部 18 项音量恢复为 100%'+(muted?'，总音效仍关闭':''))
    };
    master.onclick=()=>{
      muted=!muted;store('muted',muted);sound.mute(muted);showMaster();
      if(!muted)sound.unlock()
    };
    showMaster();select(0)
  }
  return {markup,bind}
}
