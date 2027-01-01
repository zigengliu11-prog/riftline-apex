import * as T from 'three';
// One shared, mipmapped material sheet. Dimensions in the shader are in metres.
let sheet;
function atlas(){
 if(sheet)return sheet;
 const a=document.createElement('canvas');a.width=a.height=2048;
 const c=a.getContext('2d');
 let seed=81377;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function rect(x,y,w,h,t){c.fillStyle=t;c.fillRect(x,y,w,h)}
 function frame(x,y,w,h,t,b=3){c.lineWidth=b;c.strokeStyle=t;c.strokeRect(x,y,w,h)}
 function bolt(x,y,s=4){
   rect(x-s,y-s,2*s,2*s,'#282a2c');rect(x-s+1,y-s+1,2*s-2,2*s-3,'#b6b3a9');
   rect(x-s+1,y,2*s-2,2,'#40454c')
 }
 function bevel(x,y,w,h){
   rect(x,y,w,h,'#373c40');rect(x+2,y+2,w-4,h-6,'#c6c8c3');rect(x+4,y+5,w-8,h-10,'#828484')
 }
 function grill(x,y,w,h){
   rect(x-3,y-3,w+6,h+6,'#373739');
   for(let j=0;j<h-4;j+=9){rect(x,y+j,w,3,'#8c8f8f');rect(x,y+j+3,w,3,'#555859')}
 }
 function band(x,y,len,h){
   c.save();c.beginPath();c.rect(x,y,len,h);c.clip();rect(x,y,len,h,'#27282c');
   c.translate(x,y);c.transform(1,0,-.6,1,0,0);
   for(let j=0;j<len+h;j+=24)rect(j,0,12,h,'#f3b539');
   c.restore()
 }
 for(let i=0;i<16;i++){
  c.save();c.translate(i%4*512,Math.floor(i/4)*512);c.beginPath();c.rect(0,0,512,512);c.clip();
  rect(0,0,512,512,'#838383');
  if(i===0||i===1||i===2){
   const inc=i===1?64:32;
   for(let x=0;x<512;x+=inc){
     const b=c.createLinearGradient(x,0,x+inc,0);
     for(const [f,v]of [[0,'#666567'],[.14,'#656669'],[.27,'#a1a19f'],[.32,'#88898a'],[.77,'#848484'],[.82,'#58595c'],[.96,'#5e5e5f'],[1,'#676767']])b.addColorStop(f,v);
     rect(x,0,inc,512,b)
   }
   if(i!==2){
    for(const y of [4,475])bevel(2,y,508,33);
    for(const x of [3,485]){
     bevel(x,0,24,512);for(const y of [8,478])rect(x+3,y,17,18,'#22282c')
    }
    if(i===1){
     rect(249,34,14,442,'#202326');
     for(const x of [69,202,310,443]){
      rect(x-11,22,20,466,'#383b3d');rect(x-8,22,11,466,'#b0b4ae');rect(x-4,22,3,466,'#eaeadc');
      for(const y of [28,124,372,462])bevel(x-18,y,36,20);
      bevel(x-16,305,58,16);bolt(x,312)
     }
     for(const x of [20,457])for(let y=63;y<460;y+=117)bevel(x,y,35,18);
     rect(334,135,80,94,'#dad8c6');rect(340,141,68,12,'#3b444b');
     for(let j=0;j<6;j++)rect(340,160+j*10,37+rnd()*24,4,'#595752')
    }else{
      c.font='900 86px Arial';c.fillStyle='#e9e2d7cb';c.fillText('A / 6',44,167);
      rect(44,183,155,6,'#dbddd4');
      band(370,42,105,24);grill(376,391,89,45)
    }
   }
  }else if(i===3){
   rect(0,0,512,512,'#51575e');
   for(const x of [8,440]){
    bevel(x,4,64,502);bevel(x+9,88,46,305);band(x+5,317,54,48);
    for(const y of [29,466])bolt(x+32,y,10)
   }
   bevel(77,12,358,477);rect(102,57,308,87,'#363a3d');rect(124,71,264,22,'#161a1f');
   for(const x of [103,323]){bevel(x,126,86,71);rect(x+15,138,56,24,'#282b30')}
   for(let n=0;n<4;n++)rect(128+68*n,255,33,159,'#565c60');
   band(76,452,360,23)
  }else if(i===4||i===9||i===10||i===11){
    for(const x of [0,256]){
      if(i===4||i===11){bevel(x+2,3,252,506);bevel(x+10,11,235,83);grill(x+24,24,207,54)}
      else{rect(x+1,0,251,512,'#868787');rect(x,0,3,512,'#585859');rect(x+3,0,2,512,'#ababab')}
      for(const y of [109,490])for(const xx of [19,234])bolt(x+xx,y);
      if(i===11||i===10){
       for(let y=121;y<456;y+=71){rect(0,y,512,5,'#494e50');rect(0,y+5,512,3,'#a7a9ac')}
       if(i===11)grill(x+33,222,190,57)
      }else{
       rect(x+9,382,236,7,'#52555a');rect(x+9,389,236,4,'#a3a6aa');rect(x+15,422,74,7,'#52555a')
      }
    }
    if(i===9){rect(0,69,512,51,'#545c66');rect(0,117,512,7,'#e9fafc')}
  }else if(i===5||i===6){
    const dx=i===5?64:128,dy=i===5?32:64;
    rect(0,0,512,512,'#505359');
    for(let y=0;y<512;y+=dy)for(let x=y%(2*dy)?-dx*.5:0;x<512;x+=dx){
      const n=106+rnd()*42;rect(x,y,dx-2,dy-2,'rgb('+n+','+n+','+(n-4)+')');
      rect(x,y+dy-4,dx-2,2,'#ffffff3a');rect(x,y,dx-2,2,'#1011162e')
    }
  }else if(i===7){
    for(let x=0;x<512;x+=16){rect(x,0,3,512,'#555a5b');rect(x+4,0,2,512,'#99999a')}
    for(const y of [18,481]){bevel(0,y,512,12);for(let x=24;x<512;x+=56)bolt(x,y)}
  }else if(i===8){
    const b=c.createLinearGradient(0,0,0,512);b.addColorStop(0,'#5c899f');b.addColorStop(.38,'#98c4d1');b.addColorStop(.43,'#657f91');b.addColorStop(1,'#273c4d');
    rect(0,0,512,512,b);
    c.save();c.transform(1,0,-.53,1,0,0);for(let n=0;n<4;n++)rect(22+n*169,0,n===2?77:18,512,'#ffffff25');c.restore();
    for(let x=0;x<512;x+=128){rect(x,0,9,512,'#1c292d');rect(x+9,0,3,512,'#cdcac0')}
    for(const y of [0,416,498])rect(0,y,512,14,'#273334')
  }else if(i===13){
    for(let x=0;x<512;x+=256)for(let y=0;y<512;y+=256){
      rect(x,y,255,255,'#505154');rect(x+2,y+2,252,252,'#a7a7a8');
      rect(x+3,y+3,251,251,'rgb('+Math.round(118+rnd()*20)+',128,127)');
      for(const u of [12,244])for(const v of [12,244])bolt(x+u,y+v,2)
    }
  }else if(i===14){
    for(let y=0;y<512;y+=256)for(let x=0;x<512;x+=256){
      bevel(x,y,256,256);
      for(let j=0;j<4;j++)grill(x+16+j*57,y+14,51,228);
      for(const u of [7,249])for(const v of [13,241])bolt(x+u,y+v,3)
    }
  }
  const ground=i>=12;
  for(let n=0;n<(ground?14500:1400);n++){
    const z=rnd(),x=rnd()*512,y=rnd()*512;
    rect(x,y,ground?z*3:rnd()+.45,i===15?z*4:ground?z*3:rnd()*6,rnd()<.5?'#0a142852':'#faf9ef61')
  }
  for(let j=0;j<90;j++){
    const x=rnd()*512,y=rnd()*512;
    c.strokeStyle=rnd()<.7?'#12141928':'#ffffff27';c.lineWidth=.4+rnd()*.9;c.beginPath();c.moveTo(x,y);
    c.lineTo(x+rnd()*25-12,y+rnd()*55);c.stroke()
  }
  if(!ground){
   for(let n=0;n<95;n++){
    const x=rnd()*512,y=rnd()*50;
    rect(x,y,rnd()*5,rnd()*190,'#1519190d');rect(x,520-rnd()*82,rnd()*9,94,'#44251114')
   }
  }
  c.restore()
 }
 sheet=new T.CanvasTexture(a);sheet.flipY=false;sheet.anisotropy=4;return sheet
}
// The low-frequency plan texture follows the actual map. Microdetail uses a
// separate projection so an apron 320 m wide retains its grain at arm's length.
export function shellFinish(material,mesh,map){
 const urban=[0,9,12].includes(map.id),clean=[1,7,11].includes(map.id);
 const faces=new Float32Array(mesh.count);
 for(let i=0;i<mesh.count;i++){
   const b=map.boxes[i],k=b.kind;
   faces[i]=k==='cargo'?0:k==='cover'?3:k==='glass'?8:k==='block'?10:
    k==='deck'?14:k==='wall'?(urban?(map.id===9?5:map.id===12?6:10):clean?9:map.id===2?4:[3,5,8,10].includes(map.id)?7:11):-1
 }
 mesh.geometry.setAttribute('cladding',new T.InstancedBufferAttribute(faces,1));
 const inject=material.onBeforeCompile,tex=atlas();
 material.customProgramCacheKey=()=> 'clad-v3';
 material.onBeforeCompile=s=>{
    inject(s);
    s.uniforms.sheet={value:tex};
    s.vertexShader='attribute float cladding; varying float kind;\n'+s.vertexShader.replace('facePos=position*dims;','facePos=position*dims;kind=cladding;');
    s.fragmentShader='uniform sampler2D sheet; varying float kind;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      if(abs(kind-8.)<.1)roughnessFactor=.12;
      else if(kind<.5||abs(kind-3.)<.1)roughnessFactor=clamp(roughnessFactor*.76,.14,.74);
      else if(kind>13.5)roughnessFactor=clamp(roughnessFactor*.82,.18,.78);
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      if(abs(kind-8.)<.1)metalnessFactor=.72;
      else if(kind<.5||abs(kind-3.)<.1)metalnessFactor=clamp(metalnessFactor+.24,.28,.88);
      else if(kind>13.5)metalnessFactor=clamp(metalnessFactor+.2,.24,.85);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      if(kind>=-.1){
        vec2 span=2.*(planeNormal.y>.5?edgeDist.xz:(planeNormal.x>.5?edgeDist.zy:edgeDist.xy));
        vec2 side=planeNormal.y>.5?facePos.xz:(planeNormal.x>.5?facePos.zy:facePos.xy);
        vec2 face=vec2(.5)+side/span;
        float top=planeNormal.y;
        vec2 coord=vec2(face.x,1.-face.y);
        float tile=kind;
        if(kind<.5){
          bool endCap=planeNormal.x>.5?edgeDist.x>edgeDist.z:edgeDist.z>edgeDist.x;
          tile=top>.5?2.:endCap?1.:0.;
          if(top>.5)coord=uv*.21;
          else coord.x*=max(1.,floor(span.x/7.+.53));
        }else if(kind<3.5){
          if(top>.5){tile=14.;coord=uv*.55;}
          else coord.x*=max(1.,floor(span.x/2.9+.5));
        }else if(abs(kind-8.)<.1)coord.x*=max(1.,floor(span.x/5.+.5));
        else{
          coord=vec2(uv.x,-uv.y)*vec2(.236,.262);
          if(top>.5||kind>13.5){tile=13.;coord=uv*.32;}
        }
        vec2 tilePos=vec2(mod(tile,4.),floor(tile*.25));
        vec2 at=(tilePos+.014+.972*fract(coord))*.25;
        vec3 sampleRGB=textureGrad(sheet,at,dFdx(coord)*.243,dFdy(coord)*.243).rgb;
        float detail=1.-smoothstep(.15,.5,max(fw.x,fw.y));
        vec3 baseLayer=diffuseColor.rgb;
        float weight=(kind<3.5?.91:.67)*detail;
        diffuseColor.rgb*=mix(vec3(1.),clamp((sampleRGB-.5)*2.46+1.,.18,1.56),weight);
        if(kind<.5||abs(kind-3.)<.1){
          float pale=smoothstep(.75,.865,sampleRGB.g)*weight;
          diffuseColor.rgb=mix(diffuseColor.rgb,sampleRGB*.72,pale);
          float grime=1.-smoothstep(0.,.42+stain*.46,side.y+.5*span.y);
          diffuseColor.rgb*=1.-.40*grime*(1.-top);
        }
        if(abs(kind-8.)<.1)diffuseColor.rgb=mix(baseLayer,sampleRGB*sampleRGB*.85,.84);
        float edgeInk=1.-smoothstep(.015,fw.x+.06,edge);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.33,.31),.38*edgeInk*detail);
      }
    `);
 };
}

export function floorFinish(material,map){
 const inject=material.onBeforeCompile,tex=atlas();
 const tile=[12,13,14,14,12,12,15,13,13,12,14,13,13,15,15,14][map.id];
 const damp=[5,8,9,15].includes(map.id)?(map.id===9?1:.63):.05;
 material.customProgramCacheKey=()=> 'ground-v4';
 material.onBeforeCompile=s=>{
   inject(s);
   s.uniforms.sheet={value:tex};s.uniforms.tileId={value:tile};s.uniforms.damp={value:damp};
   s.fragmentShader='uniform sampler2D sheet;uniform float tileId,damp;\n'+s.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec2 local=floorPos*(tileId==14.?.32:.22);
     vec2 tile=vec2(mod(tileId,4.),floor(tileId*.25));
     vec3 grain=textureGrad(sheet,(tile+.006+.988*fract(local))*.25,dFdx(local)*.247,dFdy(local)*.247).rgb;
     float puddle=damp*smoothstep(.37,.63,scuff.g*.66+surfaceDetail.g*.22+scuff.r*.12);
     float fade=1.-smoothstep(.08,.64,length(fwidth(local)));
     float sharpness=tileId==14.?.85:1.2;
     vec2 cracks=abs(fract(floorPos/vec2(3.4,4.1)+.5)-.5);
     float joint=1.-smoothstep(0.,.003+.35*length(fwidth(local)),min(cracks.x,cracks.y));
     diffuseColor.rgb*=1.+(grain.r-.5)*sharpness*fade;
     diffuseColor.rgb*=1.+(scuff.r-.5)*.41+(surfaceDetail.g-.5)*.19-joint*.32*fade-puddle*.24;
    `).replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     roughnessFactor=clamp(mix(.66,.10,puddle)+joint*.16-(grain.r-.5)*.14,.09,.92);
    `).replace('#include <metalnessmap_fragment>',`
     #include <metalnessmap_fragment>
     metalnessFactor=clamp((tileId==14.?.38:.15)+puddle*.36,.06,.78);
    `).replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     float fres=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
     diffuseColor.rgb+=vec3(.14,.19,.245)*puddle*fres;
     vec2 bump=(surfaceDetail.rg-.5)*.22+(grain.r-.5)*.24;
     normal=normalize(normal+vec3(bump.x,bump.y,0.)*fade*(1.-puddle*.85));
    `);
  };
}
export function groundMarkings(c,map){
 const {w,d,id}=map;
 const indoor=id===1||id===2||id===15,rural=id===13||id===14||id===6;
 let seed=id*173+652;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 c.save();c.globalAlpha=1;
 // Rubber tracks, verge grit and drain grilles follow actual streets.
 for(const t of map.tiles){
  if(t.kind!=='road'&&t.kind!=='track'&&t.kind!=='room')continue;
  const wide=t.w>t.d,a=Math.max(t.w,t.d),b=Math.min(t.w,t.d);
  if(a<6||b<3)continue;
  c.save();c.translate(t.x,t.z);if(!wide)c.rotate(Math.PI/2);
  c.beginPath();c.rect(-a*.5,-b*.5,a,b);c.clip();
  if(t.kind==='room'){
   c.strokeStyle='#202a365e';c.lineWidth=.16;c.strokeRect(-a*.5+.41,-b*.5+.41,a-.82,b-.82);
   c.fillStyle='#d0eeff5c';c.fillRect(-a*.5+.5,-b*.5+.55,a-1,.11);
   for(let x=-a*.5+2;x<a*.5-2;x+=7){
     c.fillStyle='#1d2e37a3';c.fillRect(x,-b*.5+.5,1.35,.48);
     c.fillStyle='#9aa8aa';for(let j=0;j<8;j++)c.fillRect(x+.09+j*.15,-b*.5+.56,.057,.34)
   }
  }else{
   for(const sign of [-1,1]){
     const p=b*.5*sign;
     c.fillStyle='#1c242d80';c.fillRect(-a*.5,p*.946-.08,a,.16);
     c.fillStyle='#e2e1bd95';c.fillRect(-a*.5,p*.915-.05,a,.1);
     for(let x=-a*.5+2;x<a*.5-2;x+=13){
       c.fillStyle='#151f2ac4';c.fillRect(x,p*.79-.33,1.9,.66);
       c.fillStyle='#859499';for(let j=0;j<11;j++)c.fillRect(x+.11+j*.16,p*.79-.28,.063,.56)
     }
     for(const lane of [.23,.56]){
       for(let k=0;k<3;k++){
         c.beginPath();c.moveTo(-a*.5,p*lane+.1*k);
         const off=rnd()*1.7-.85;
         c.bezierCurveTo(-a*.23,p*lane+off,.13*a,p*lane-off,a*.5,p*lane+.06*k);
         c.strokeStyle='#10151716';c.lineWidth=.14+rnd()*.17;c.stroke()
       }
     }
     for(let x=-a*.5+8;x<a*.5-4;x+=18){
       c.save();c.translate(x,p*.55);c.scale(sign,sign);
       c.fillStyle='#edeac2a8';c.fillRect(-1,-.1,1.5,.2);
       c.beginPath();c.moveTo(.1,-.56);c.lineTo(1.08,0);c.lineTo(.1,.56);c.fill();c.restore()
     }
   }
  }
  c.restore()
 }
 for(let j=0;j<(rural?1450:660);j++){
   const x=rnd()*w,z=rnd()*d;
   c.fillStyle=j%2?'#161d240e':'#e9dcc20c';c.beginPath();
   c.ellipse(x,z,rnd()*2.7+.11,rnd()*1.35+.15,rnd()*3,0,Math.PI*2);c.fill()
 }
 for(let j=0;j<(indoor?32:520);j++){
   const x=rnd()*w,z=rnd()*d;
   c.beginPath();c.moveTo(x,z);
   let x1=x,z1=z,angle=rnd()*6.28;
   for(let k=0;k<8;k++){
     x1+=.41*Math.cos(angle);z1+=.41*Math.sin(angle);angle+=rnd()*1.7-.85;c.lineTo(x1,z1)
   }
   c.strokeStyle='#17191b47';c.lineWidth=.052;c.stroke()
 }
 for(const b of map.boxes){
   if(b.y>.1||!['cargo','door','break','glass','cover'].includes(b.kind))continue;
   const wide=b.w>b.d,L=Math.max(b.w,b.d),D=Math.min(b.w,b.d);
   c.save();c.translate(b.x,b.z);if(!wide)c.rotate(Math.PI*.5);
   for(let side=0;side<2;side++){
    c.rotate(Math.PI);const p=D/2+.32;
    if(b.trigger!=null){
      for(let i=-L*.5;i<L*.5;i+=.46){
       c.fillStyle='#161f2b';c.fillRect(i,p,.46,.44);
       c.fillStyle='#ffc44f';c.beginPath();c.moveTo(i,p);c.lineTo(i+.24,p);c.lineTo(i+.48,p+.44);c.lineTo(i+.24,p+.44);c.fill()
      }
    }else{
      c.fillStyle='#e2d9b5a4';for(const dir of [-1,1]){
        c.fillRect(dir*(L*.5+.3),p,-dir*.68,.086);
        c.fillRect(dir*(L*.5+.3),p,-dir*.1,-.48)
      }
    }
   }
   c.restore()
 }
 c.restore()
}

// Weather particles use world coordinates, with roof height baked per column.
export function atmosphere(scene,map,sky){
 const id=map.id,rain=id===9||id===5,snow=id===14||id===11;
 if(!rain&&!snow&&id!==13)return;
 const n=rain?16800:snow?8600:3600;
 const data=[],heights=[],tails=[];
 let seed=10291+id;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const roofs=map.boxes.filter(b=>b.kind==='deck'||b.kind==='block'||b.kind==='cargo'||b.kind==='wall');
 for(let j=0;j<n;j++){
   const x=map.w*rnd(),z=map.d*rnd(),phase=rnd();
   let base=0;
   for(const b of roofs)if(x>b.l-.23&&x<b.r+.23&&z>b.f-.23&&z<b.b+.23)base=Math.max(base,b.t);
   data.push(x,phase,z);heights.push(base);tails.push(0);
   if(rain){data.push(x,phase,z);heights.push(base);tails.push(1)}
 }
 const geo=new T.BufferGeometry();
 for(const [k,a,s]of [['position',data,3],['roof',heights,1],['tail',tails,1]])geo.setAttribute(k,new T.Float32BufferAttribute(a,s));
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{clock:{value:0},velocity:{value:rain?14:snow?1.24:.63},hue:{value:new T.Color(rain?0xcce1e9:snow?0xedf8ff:0xffdaa3)},opacity:{value:rain?.29:snow?.63:.38}},
  vertexShader:`
    uniform float clock,velocity;attribute float roof,tail;varying float strength;
    void main(){
      float p=fract(position.y-clock*velocity*.05);
      vec3 v=vec3(position.x-.074*tail+sin(clock*1.12+position.z)*.145,p*20.+roof+tail*.48,position.z);
      vec4 eye=modelViewMatrix*vec4(v,1.);
      strength=(1.-smoothstep(16.,59.,-eye.z))*smoothstep(1.2,6.,-eye.z)*smoothstep(0.,.1,p)*(1.-smoothstep(.8,1.,p));
      gl_Position=projectionMatrix*eye;gl_PointSize=clamp(38./max(1.,-eye.z),1.,3.);
    }`,fragmentShader:`
     uniform vec3 hue;uniform float opacity;varying float strength;
     void main(){
      gl_FragColor=vec4(hue,strength*opacity);
      #include <colorspace_fragment>
     }`
 });
 const particles=rain?new T.LineSegments(geo,mat):new T.Points(geo,mat);
 particles.frustumCulled=false;scene.add(particles);
 sky.userData.parallax=dt=>{mat.uniforms.clock.value=(mat.uniforms.clock.value+dt)%10000}
}

