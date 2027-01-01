const esbuild=require('esbuild'),fs=require('node:fs');
process.chdir(__dirname);
const dev=process.argv.includes('--dev');
const region=process.env.RIFT_REGION_WSS||'';
if(region&&!/^wss:\/\/[a-z0-9.-]+(:[0-9]+)?\/link-ws$/i.test(region))throw Error('RIFT_REGION_WSS must be a trusted wss://.../link-ws endpoint');
const b64=n=>JSON.stringify(fs.readFileSync('src/'+n).toString('base64'));
const js=esbuild.buildSync({entryPoints:['src/app.js'],bundle:true,minify:!dev,legalComments:'inline',charset:'utf8',define:{__RIFT_REGION__:JSON.stringify(region),__DEV__:String(dev),__UNIT__:b64('rig.glb'),__RIDGE__:b64('mid.webp'),__COAST__:b64('fjord.webp'),__COAT__:b64('coat.webp'),__PITS__:b64('pits.webp')},write:false,format:'iife',target:'es2022'}).outputFiles[0].text;
const notices=['three','peerjs','eventemitter3','peerjs-js-binarypack','sdp','webrtc-adapter','@msgpack/msgpack'].map(name=>{
 const license='node_modules/'+name+'/LICENSE';
 return name+'\n'+fs.readFileSync(fs.existsSync(license)?license:license+'.md','utf8')
}).join('\n\n').replaceAll('-->','-- >');
const page=fs.readFileSync('src/frame.html','utf8').replace('</head>',()=>'<!-- Third party license notices\n'+notices+'\n-->\n</head>').replace('__CODE__',()=>js.replace(/<\/script/gi,'<\\/script'));
// The standalone web build has no /link backend. It hosts rooms via WebRTC.
if(process.argv.includes('--static')){
 const dir=dev?'.preview':'dist';
 fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(dir+'/index.html',page.replace('<html lang="zh-CN"','<html lang="zh-CN" data-peer-only'));
 console.log('packed web',page.length);process.exit(0)
}
fs.mkdirSync('regional',{recursive:true});
fs.writeFileSync('regional/Play.html',page);
if(!dev){
 const origins={};
 for(const id of ['cn','sg','jp']){
   const value=process.env['RIFT_'+id.toUpperCase()+'_ORIGIN'];
   if(!value)continue;
   const u=new URL(value);
   if(u.protocol!=='https:'||u.origin!==value)throw Error('Expected a trusted HTTPS game origin without a path');
   origins[id]=value
 }
 if(new Set(Object.values(origins)).size!==Object.keys(origins).length)throw Error('Supply distinct node origins');
 const lobby=Object.keys(origins).length?page.replace('<head>',()=>'<head><script>window.__RIFT_REGIONS__=Object.freeze('+JSON.stringify(origins)+');</script>'):page;
 const worker=fs.readFileSync('src/relay.js','utf8').replace("/*SNAPSHOT*/'preview'",()=>JSON.stringify(lobby));
 fs.mkdirSync('worker',{recursive:true});
 fs.writeFileSync('worker/index.js',worker);
}
console.log('packed',page.length)
