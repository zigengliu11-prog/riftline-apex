import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {allowedRegions,sampleRegion,bestRegion} from '../src/regions.js';
import {readCode} from '../src/friends.js';
const src=readFileSync(new URL('./relay.js',new URL('../src/',import.meta.url)),'utf8');
const {subscribe,deliver}=Function(src.slice(src.indexOf('const isSeq='),src.indexOf('function socketResponse('))+';return {subscribe,deliver}')();
const recv=[], s={readyState:1,bufferedAmount:0,send(m){recv.push(JSON.parse(m)[0][1].n)}};
const host={s,room:'test',id:'lead',selective:true,targets:new Map()};
subscribe(host,[['guest','box',0]],1000);
function packet(n,through,ask,at){deliver('box','test','guest',{n,through,ask},at)}
packet(1,3,null,1020);
packet(2,3,null,1100);
packet(3,3,3,1300);
packet(4,3,3,1610);
packet(5,3,5,1800);
packet(6,3,2,1900);
packet(7,4,null,1940);
packet(8,4,4,2240);
packet(9,5,null,2250);
packet(10,5,5,2300);
assert.deepEqual(recv,[1,3,7,8,9]);
console.log('PASS bounded receipt nudges, repeated, future, older requests and ordinary movement');
const room='a3'.repeat(12);
for(const code of ['RF21-'+room+'-15','https://demo.example/?v=21#p21-'+room+'-15','#p21-'+room+'-15','#p22-'+room+'-15','https://example.test/arena/play/#p22-'+room+'-15'])assert.deepEqual(readCode(code),{room,map:15,peer:true});
for(const code of ['RF21-'+room+'-16','RF21-'+room.slice(1)+'-7','https://demo.example/?v=21#'+room+'-4','bad','#p22-'+room+'-16','#p22-'+room+'-4/foo'])assert(!readCode(code));
const origins=allowedRegions({cn:'https://cn.test',jp:'https://jp.test',sg:'https://cn.test',test:'https://bad.test'},'https://app.test');
assert.deepEqual(origins.map(o=>o.id),['cn','jp']);
let tick=0;
for(const item of origins){
 const ping=await sampleRegion(item,async()=>{tick+=item.id==='cn'?19:93;return {ok:true,json:()=>({ok:true,region:item.id,build:22})}},()=>tick);
 assert.equal(ping,item.id==='cn'?19:93);item.state='ready';item.rtt=ping
}
assert.equal(bestRegion(origins,'auto','https://jp.test').id,'cn');
assert.equal(await sampleRegion(origins[0],async()=>({ok:true,json:()=>({ok:true,region:'cn',build:17})})),null);
console.log('PASS invite validation, configured regions, fastest node and mismatched version');
