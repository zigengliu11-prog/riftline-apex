import assert from 'node:assert/strict';
import {readCode} from '../src/friends.js';
import {rescue} from '../src/rescue.js';
const room='ab'.repeat(12),secret='d9'.repeat(16);
for(let map=0;map<16;map++){
 const addr='#p23-'+room+'-'+map+'-'+secret;
 for(const prefix of ['','https://example.com/s/demo/','https://example.com/?v=22'])
   assert.deepEqual(readCode(prefix+addr),{room,map,peer:true,secret});
 for(const tail of ['0','#','/','?v=1'])assert(!readCode(addr+tail));
 assert(!readCode(addr.slice(0,-1)));
 assert.deepEqual(readCode('#p22-'+room+'-'+map),{room,map,peer:true})
}
assert(!readCode('#p23-'+room+'-16-'+secret));
assert(!readCode('#p23-'+room+'-1'));
assert(!readCode('#p23-'+room+'-0-'+secret.replace('d','g')));
assert(!readCode('https://example.com/#extra#p23-'+room+'-1-'+secret));
assert.equal(rescue({room,id:'lead',lead:true}),null);
console.log('PASS 16 V23 maps, nested links, V22 compatibility, malformed invites and no fallback on legacy codes')
