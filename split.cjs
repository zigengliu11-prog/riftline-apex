const fs=require("node:fs"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const raw=fs.readFileSync('dist/index.html','utf8');
const dir="dist-split/";
fs.mkdirSync(dir,{recursive:true});
const files=[];
function write(name,code){
 const hash=crypto.createHash('sha256').update(code).digest('hex').slice(0,15);
 const filename=name+'.'+hash+'.js';
 fs.writeFileSync(dir+filename,code);files.push(filename);return filename
}
const first=raw.indexOf('<script>'),last=raw.lastIndexOf('</script>');
assert(first>0&&last>first&&raw.indexOf('data-peer-only')>0);
let js=raw.slice(first+8,last);
const chunks=[];
for(const [slot,file] of ['rig.glb','mid.webp','fjord.webp','pits.webp','coat.webp'].entries()){
 const key=JSON.stringify(fs.readFileSync('src/'+file).toString('base64'));
 assert(js.includes(key),'Expected '+file);
 js=js.replace(key,'window.riftAssets['+slot+']');
 const parts=key.slice(1,-1).match(/.{1,980000}/g);
 chunks.push(parts.map((part,index)=>write('media-'+slot+'-'+index,'window.riftAssets['+slot+']['+index+']='+JSON.stringify(part)+';')))
}
const game=write('riftline',js);
function boot(chunks,game){
 const box=document.getElementById('loading'),files=chunks.flat();
 let done=0;
 const paint=()=>{box.textContent='装载战场　'+Math.floor(100*done/(files.length+1))+'%'};
 paint();
 window.riftAssets=chunks.map(()=>[]);
 function load(url,n=0){
  return new Promise((resolve,reject)=>{
   const e=document.createElement('script');e.src=url;
   e.onload=()=>{done++;paint();resolve()};
   e.onerror=()=>{
    e.remove();
    if(n===2)return reject(new Error('resource unavailable'));
    setTimeout(()=>resolve(load(url,n+1)),450*(n+1))
   };
   document.head.appendChild(e)
  })
 }
 const hint=document.createElement('link');hint.rel='preload';hint.as='script';hint.href=game;document.head.appendChild(hint);
 Promise.all(files.map(url=>load(url))).then(()=>{
   window.riftAssets=window.riftAssets.map(parts=>parts.join(''));
   return load(game)
 }).then(()=>{
   box.textContent='正在进入战场';
   delete window.riftAssets
 }).catch(()=>{
   box.textContent='资源加载中断　';
   const again=document.createElement('button');again.textContent='重新加载';again.onclick=()=>location.reload();box.appendChild(again)
 })
}
const page=raw.slice(0,first+8)+'('+boot.toString()+')('+JSON.stringify(chunks)+','+JSON.stringify(game)+')'+raw.slice(last);
fs.writeFileSync(dir+'index.html',page);files.push('index.html');
console.log('entry bytes',Buffer.byteLength(page),'total',files.reduce((n,f)=>n+fs.statSync(dir+f).size,0),'files',files.length)
