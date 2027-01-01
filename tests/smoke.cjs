const {chromium}=require('playwright'),assert=require('node:assert/strict'),serve=require('../serve.cjs');
(async()=>{
 const {server,url}=await serve(0);let browser;
 try{
   const errors=[];
   for(const channel of ['chrome','msedge',null]){
    try{browser=await chromium.launch({...(channel?{channel}:{}),headless:true,args:['--mute-audio']});break}catch{}
   }
   if(!browser)throw Error('Install Chrome, Edge or Playwright Chromium');
   const p=await browser.newPage({viewport:{width:1440,height:810}});
   p.on('pageerror',e=>errors.push(e.name+': '+e.message));
   p.on('console',m=>{
     const t=m.text();
     if(m.type()==='error'||/WebGLProgram|Shader Error|VALIDATE_STATUS|INVALID_OPERATION/i.test(t))errors.push(t.slice(0,220));
   });
   const page=await p.goto(url);
   assert.equal(page.status(),200);
   await p.waitForSelector('#boot',{state:'hidden',timeout:45000});
   assert.equal(await p.locator('#friends').textContent(),'创建好友房');
   assert.equal(await p.locator('#mapTitle').textContent(),'钢铁大动脉');
   assert.equal((await p.request.get(url+'package.json')).status(),404);
   await p.click('#arena');
   let maps=new Set();
   for(const g of [0,1,2,3]){
     await p.click('[data-group="'+g+'"]');
     for(const id of await p.locator('[data-map]').evaluateAll(list=>list.map(b=>b.dataset.map)))maps.add(id);
   }
   assert.equal(maps.size,16);
   await p.click('[data-group="3"]');await p.click('[data-map="14"]');
   assert.equal(await p.locator('#mapTitle').textContent(),'白桦采石场');
   await p.waitForTimeout(260);
   await p.click('#arena');await p.click('[data-group="0"]');await p.click('[data-map="0"]');
   assert.equal(await p.locator('#mapTitle').textContent(),'镜像都市');
   await p.click('#play');await p.waitForSelector('#home',{state:'hidden'});
   await p.keyboard.down('w');await p.mouse.down({button:'right'});await p.mouse.down();
   await p.waitForTimeout(530);await p.mouse.up();await p.mouse.up({button:'right'});await p.keyboard.up('w');
   assert.equal(await p.locator('#soldiers button').count(),10);
   assert.equal(await p.locator('#squadBar [data-team]').count(),3);
   assert.deepEqual(errors,[]);
   console.log('PASS game boot, zero WebGL shader errors (train + quarry + urban), 16 maps, 10 Legends, 2v2/3v3/6v6 squad bar, solo input and ADS/fire smoke test')
 }finally{await browser?.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
