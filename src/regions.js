// Only operator-provisioned HTTPS origins. Do not trust URL parameters,
// invitations, local preferences or responses to supply a hostname.
const names={cn:'中国大陆',sg:'新加坡',jp:'东京'};
export function allowedRegions(raw,here){
 const result=[];
 for(const id of Object.keys(names)){
   if(typeof raw?.[id]!=='string')continue;
   try{
     const u=new URL(raw[id]);
     if(u.origin!==raw[id]||result.some(p=>p.origin===u.origin))continue;
     if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)&&['localhost','127.0.0.1'].includes(new URL(here).hostname)))continue;
     result.push({id,origin:u.origin,label:names[id],rtt:null,state:'idle'})
   }catch{}
 }
 return result
}
export function bestRegion(list,pick,here){
 if(pick!=='auto')return list.find(p=>p.id===pick&&p.state==='ready')||null;
 const good=list.filter(p=>p.state==='ready').sort((a,b)=>a.rtt-b.rtt);
 const local=good.find(p=>p.origin===here);
 return local&&local.rtt<=good[0].rtt+6?local:good[0]||null
}
export async function sampleRegion(p,request=fetch,clock=()=>performance.now()){
 const hits=[];
 for(let i=0;i<4;i++){
   const ac=new AbortController(),handle=setTimeout(()=>ac.abort(),1400);
   try{
     const start=clock();
     const r=await request(p.origin+'/ping?t='+Date.now()+'-'+i,{
       signal:ac.signal,redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'
     });
     if(!r.ok)break;
     const info=await r.json();
     if(!info.ok||info.region!==p.id||Number(info.build)!==22)break;
     if(i)hits.push(Math.max(1,Math.round(clock()-start)))
   }catch{break}finally{clearTimeout(handle)}
 }
 return hits.length>=2?hits.sort((a,b)=>a-b)[Math.floor(hits.length/2)]:null
}
export function regionPicker(root){
 const here=location.origin,list=allowedRegions(window.__RIFT_REGIONS__,here);
 const local=list.find(p=>p.origin===here);
 let picked='auto',busy=false,locked=false,last=0,started=false;
 const buttons=new Map();
 const controls=document.createElement('div'),info=document.createElement('span');
 const refresh=document.createElement('button');
 if(list.length){
   root.setAttribute('aria-label','房间服务器');
   for(const p of [{id:'auto'},...list]){
     const btn=document.createElement('button');
     btn.type='button';btn.onclick=()=>{if(!locked){picked=p.id;paint()}};
     buttons.set(p.id,btn);controls.append(btn)
   }
   refresh.type='button';refresh.textContent='重测';refresh.onclick=probe;
   info.setAttribute('aria-live','polite');root.append(controls,refresh,info)
 }
 function paint(){
   if(!list.length)return;
   root.hidden=false;
   controls.hidden=refresh.hidden=locked;
   refresh.disabled=busy;
   if(locked){info.textContent='受邀房间　/　'+(local?.label||'跟随房主');return}
   const selected=bestRegion(list,picked,here);
   const auto=buttons.get('auto');auto.textContent='自动';
   for(const p of list){
     const label=p.state==='ready'?p.rtt+' ms':p.state==='down'?'不可用':'测速中';
     const btn=buttons.get(p.id);
     btn.textContent=p.label+' '+label;
     btn.disabled=p.state!=='ready';
     btn.setAttribute('aria-label',p.label+'　'+label)
   }
   for(const [id,b] of buttons)b.setAttribute('aria-pressed',String(id===picked));
   info.textContent=busy?'正在测量到节点的往返时间…':selected?
     '建房使用'+selected.label+'，邀请链接将锁定该节点。':'未找到可用节点，请重新测速。'
 }
 async function probe(){
   if(busy||locked||!list.length)return;
   busy=started=true;
   for(const p of list)p.state='checking';
   paint();
   await Promise.all(list.map(async p=>{
     p.rtt=await sampleRegion(p);p.state=p.rtt==null?'down':'ready';paint()
   }));
   last=Date.now();busy=false;
   if(picked!=='auto'&&!bestRegion(list,picked,here))picked='auto';
   paint()
 }
 return {
   show(invite){
     locked=!!invite;
     if(!locked&&(!started||Date.now()-last>45000))probe();
     paint()
   },
   select(){
     if(locked||!list.length)return {origin:here,label:local?.label||''};
     if(Date.now()-last>90000){probe();return {error:'正在更新节点延迟，请稍后创建房间'}}
     const p=bestRegion(list,picked,here);
     if(!p||busy)return {error:busy?'节点测速中，请稍后建房':'没有可用的服务器，请点击重测'};
     return {origin:p.origin,label:p.label}
   }
 }
}
