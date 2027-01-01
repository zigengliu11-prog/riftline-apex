'use strict';
// Serve only the compiled game. Never expose the source tree or local config.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {spawnSync,spawn}=require('node:child_process');
const dev=process.argv.includes('--dev');
const dir=dev?'.preview':'dist',root=__dirname,page=path.join(root,dir,'index.html');
const host='127.0.0.1';
const fingerprint=()=>['make.cjs','package-lock.json',...fs.readdirSync(path.join(root,'src')).sort().map(f=>'src/'+f)].map(f=>{
  const s=fs.statSync(path.join(root,f));return f+':'+s.mtimeMs+':'+s.size
}).join('|');
function preview(port=4173){
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid port');
 let last='',data;
 function contents(){
  const stamp=dev?fingerprint():String(fs.statSync(page).mtimeMs);
  if(stamp!==last){
   if(dev){
    const res=spawnSync(process.execPath,['make.cjs','--dev','--static'],{cwd:root,stdio:'inherit',windowsHide:true});
    if(res.status!==0)throw Error('Build failed. Check terminal output and reload.')
   }
   data=fs.readFileSync(page);last=stamp
  }
  return data
 }
 contents();
 const server=http.createServer((request,response)=>{
  const pathname=request.url.split('?')[0];
  if(request.method!=='GET'&&request.method!=='HEAD'){response.writeHead(405);return response.end()}
  if(!['/','/index.html'].includes(pathname)){response.writeHead(404);return response.end()}
  try{
   const html=contents();
   response.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':html.length,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
   response.end(request.method==='HEAD'?undefined:html)
  }catch(err){console.error(err.message);response.writeHead(500);response.end('Build failed. See terminal.')}
 });
 return new Promise((resolve,reject)=>{
  server.once('error',reject);
  server.listen(port,host,()=>resolve({server,url:'http://'+host+':'+server.address().port+'/'}))
 })
}
module.exports=preview;
if(require.main===module){
 const open=process.argv.includes('--open');
 const port=Number(process.env.PORT||4173);
 preview(port).catch(err=>{if(open&&err.code==='EADDRINUSE')return preview(0);throw err}).then(({url})=>{
  console.log('RIFTLINE   '+url);
  console.log(dev?'Edit src/ and reload the page to rebuild.':'Running the compiled game.');
  console.log('Press Ctrl+C to stop.');
  if(open&&process.platform==='win32'){
   const reader=spawn('explorer.exe',[url],{stdio:'ignore',windowsHide:true});
   reader.on('error',()=>console.log('Open the displayed URL in Chrome or Edge.'));
   reader.unref()
  }
 }).catch(err=>{console.error(err.message);process.exitCode=1})
}
