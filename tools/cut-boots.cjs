const fs=require('fs');process.chdir(__dirname);
const buf=fs.readFileSync('footsteps.raw'),wave=new Float32Array(buf.buffer,buf.byteOffset,buf.length/4),rate=24000;
const sets=[[.22,.79,1.36,1.92,2.44,3.03],[3.67,4.15,4.63,5.11,5.59,6.05],[7.37,7.89,8.39,8.91,9.46,10.02]];
const cut=(t,i)=>{
 let first=(t-.09)*rate|0,stop=(t+.14)*rate|0;
 let peak=0;for(let k=first;k<stop;k++)peak=Math.max(peak,Math.abs(wave[k]));
 while(first<stop&&Math.abs(wave[first])<peak*.1)first++;
 const start=first-122,count=Math.round(rate*[.202,.184,.243][i]);
 const a=wave.slice(start,start+count); let rms=0;
 for(let j=0;j<a.length;j++){
   a[j]*=Math.min(1,j/82,(count-j)/1080);rms+=a[j]*a[j];
 }
 rms=Math.sqrt(rms/count);
 const volume=Math.min(.96/peak,.159/rms);
 const bytes=Buffer.alloc(count*2);
 for(let j=0;j<count;j++)bytes.writeInt16LE(Math.round(Math.max(-1,Math.min(1,a[j]*volume))*32767),j*2);
 console.log(i,(start/rate).toFixed(3),(rms*volume).toFixed(3));
 return bytes.toString('base64')
}
const takes=sets.map((g,i)=>g.map(t=>cut(t,i)));
fs.writeFileSync('../src/bootBank.js','// Original close-miked boot foley. 24 kHz, mono PCM16, grouped into six takes per perspective.\nexport const takes='+JSON.stringify(takes)+';\n')
