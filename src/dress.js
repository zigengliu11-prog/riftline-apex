import * as T from 'three';
import {base} from './coords.js';
import {train} from './train.js';
import {railSequence} from './railFX.js';
import {shellFinish,floorFinish,groundMarkings,atmosphere} from './finishes.js';
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const palettes=[
 {fog:0xc5d4de,sky:0x3874a5,sun:0xffe5bf,wall:0xe1d8ca,side:0x6a879a,metal:0x375262,accent:0x087787,pitch:0x77868d},
 {fog:0xe3f6fd,sky:0x6fb4cc,sun:0xf6fcff,wall:0xe4f0ef,side:0x8eaebd,metal:0x30485e,accent:0x2663d5,pitch:0x91a5b3},
 {fog:0x4a5e88,sky:0x070f25,sun:0xf4e4ff,wall:0xb1b7d1,side:0x8383a4,metal:0x2e364f,accent:0xbe5136,pitch:0x4d5973},
 {fog:0xffdaa4,sky:0x818da3,sun:0xffccb2,wall:0xbcbcb7,side:0x867968,metal:0x3f4852,accent:0xc7571c,pitch:0x76685f},
 {fog:0x8193ab,sky:0x1c629e,sun:0xffe4bd,wall:0xd8dce0,side:0x697e95,metal:0x22374b,accent:0xb13e2b,pitch:0x788b98}
];
for (const [fog,sky,sun,wall,side,metal,accent,pitch] of [
 [0xb5cbd1,0x234465,0xffdeb3,0xc3c8c6,0x62757d,0x293749,0xc44d25,0x626966],
 [0xffd6ae,0x527ba1,0xffe0be,0xece0c5,0xaa8a65,0x61503b,0xa4581d,0xac8c66],
 [0xe6f0ff,0x4382af,0xffebd0,0xdfe6e5,0x5e7484,0x212c47,0x1853ab,0x6b737f],
 [0xb0c9ce,0x577698,0xffe1bf,0x9eb3b3,0x576775,0x203b44,0xd48d1c,0x475258],
 [0xc9ccd7,0x324269,0xffcf98,0xc2b5a6,0x935a46,0x413a3b,0x177267,0x61656d],
 [0xadcce8,0x3f709c,0xffdbb3,0xcac5b8,0x606d73,0x263049,0xcb4633,0x657783],
 [0xe6edee,0x558bc7,0xfff0d3,0xf2eee1,0x8a9aaa,0x233347,0x35859f,0x94999a],
 [0xf4d3b2,0x446e92,0xffdfb4,0xe8c496,0xb88156,0x623a28,0x236665,0x9b7654],
 [0xd5d1b7,0x5c94a8,0xffe1c2,0xd6cfad,0x7f835d,0x323d30,0x994930,0x9f9066],
 [0xb0c7d7,0x4e83b4,0xffe6c3,0xc8c3bd,0x6e7269,0x2c4748,0xbe6731,0x928876],
 [0x93b6c8,0x214468,0xe5e9ff,0xabc8c8,0x50747d,0x284051,0xe48f31,0x475863]
])palettes.push({fog,sky,sun,wall,side,metal,accent,pitch});
let roughPixels,panorama,wear,pits,coast;
export async function textures(){
  const loader=new T.TextureLoader();
  [panorama,wear,pits,coast]=await Promise.all([__RIDGE__,__COAT__,__PITS__,__COAST__].map(b=>loader.loadAsync('data:image/webp;base64,'+b)));
  coast.colorSpace=T.SRGBColorSpace;coast.wrapS=T.MirroredRepeatWrapping;
  panorama.colorSpace=T.SRGBColorSpace;panorama.wrapS=T.RepeatWrapping;
  for (let t of [wear,pits]){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;}
}
function microSurface(){
  // A tiled monochrome microdetail layer. Packed R = greeble noise, G = weathering, B = hairline scratches.
  const size=256,bits=roughPixels||new Uint8Array(size*size*4);
  if(!roughPixels){
  let seed=35;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const w=new Float32Array(size*size);
  for(let step=2;step<=128;step*=2){
    const n=size/step,values=Float32Array.from({length:n*n},random);
    for(let z=0;z<size;z++){
      const zz=Math.floor(z/step),b=z/step-zz,k0=zz*n,k1=(zz+1)%n*n;
      for(let x=0;x<size;x++){
        const x0=Math.floor(x/step),x1=(x0+1)%n,a=x/step-x0;
        const v0=values[x0+k0]+a*(values[x1+k0]-values[x0+k0]);
        const v1=values[x0+k1]+a*(values[x1+k1]-values[x0+k1]);
        w[z*size+x]+=v0+b*(v1-v0)-.5;
      }
    }
  }
  for(let i=0;i<size*size;i++){
    bits[4*i]=random()*255;bits[4*i+1]=clamp(128+w[i]*74,0,255);bits[4*i+3]=255;
  }
  for(let i=0;i<90;i++){
    const base=random()*size*size|0,inc=random()>.47?1:size,len=2+random()*8;
    for(let j=0;j<len;j++)bits[((base+inc*j)%(size*size))*4+2]=random()*180;
  }
    roughPixels=bits;
  }
  const tile=new T.DataTexture(bits,size,size,T.RGBAFormat);
  tile.wrapS=tile.wrapT=T.RepeatWrapping;
  tile.minFilter=T.LinearMipmapLinearFilter;tile.magFilter=T.LinearFilter;tile.generateMipmaps=true;tile.needsUpdate=true;
  return tile;
}
function markings(scene,map){
  // One atlas, one call for all local unit numbers, bay placards and warning panels.
  const bitmap=document.createElement('canvas');bitmap.width=1024;bitmap.height=1024;
  const c=bitmap.getContext('2d'),pos=[],normals=[],uv=[],indices=[];
  const named=[['MIRROR','MARKET','PLAZA','GARAGE'],['SECURITY','LAB','ISOLATION','ACCESS'],['ORBITAL','SERVICE','DOCK','CORE'],['FORGE','ASSEMBLY','CAUTION','BAY'],['IRON LINE','FREIGHT','TRANSFER','COMMAND']];
  for(let i=0;i<16;i++){
    c.save();c.translate(i%4*256,Math.floor(i/4)*256);
    c.strokeStyle='#f4f3df';c.textAlign='center';c.fillStyle='#f4f3df';
    if(i<8){
      c.font='900 176px Arial';c.fillText('0'+(i+1),128,181,218);
      c.fillRect(17,44,55,8);c.fillRect(183,194,55,8);
      c.font='800 15px Arial';c.fillText(named[map.id]?.[0]||'ZONE',63,206);
      c.globalCompositeOperation='destination-out';c.fillRect(16,136,224,4);
      for(let j=0;j<800;j++)c.fillRect((j*251%271),(317*j*j)%256,j%9,1.2);
    }else if(i===8){
      c.fillStyle='#20262c';c.fillRect(0,0,256,256);c.fillStyle='#ffc141';c.transform(1,0,-.12,1,0,0);
      for(let j=0;j<310;j+=64)c.fillRect(j,0,32,256);
    }else if(i>=9&&i<=12){
      c.fillStyle='#112132';c.fillRect(0,0,256,256);
      c.fillStyle=i===11?'#fec340':'#82e6ff';c.fillRect(6,7,244,15);c.fillRect(6,235,244,14);
      c.font='900 110px Arial';c.fillStyle='#f7f9ef';c.fillText(named[map.id]?.[i-9]||'ACCESS',128,166,216);
    }else if(i===13){
      c.fillStyle='#1e252c';c.fillRect(0,0,256,256);c.fillStyle='#ffb044';c.fillRect(2,5,37,246);
      c.fillStyle='#f6f2ec';for(let j=0;j<15;j++)c.fillRect(56,21+j*14,(j*39%141)+47,7);
      c.fillStyle='#d95030';c.fillRect(55,236,183,12);
    }else{
      c.fillStyle='#1b232b';c.fillRect(0,0,256,256);
      for(let j=0;j<8;j++){
        c.fillStyle='#495560';c.fillRect(9,10+j*30,238,13);
        c.fillStyle='#9ca5ad';c.fillRect(9,10+j*30,238,3);
      }
    }
    c.restore();
  }
  const tex=new T.CanvasTexture(bitmap);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  function panel(x,y,z,h,w,index,dx,dz){
    const k=pos.length/3,pad=.002;
    const u=(index%4)*.25,v=1-Math.floor(index/4)*.25;
    for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      pos.push(x+dz*a*w*.5,y+b*h*.5,z-dx*a*w*.5);
      normals.push(dx,0,dz);uv.push(u+(a===1?.25-pad:pad),v-(b===1?pad:.25-pad));
    }
    indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  let seq=0;
  const ranges=[];
  for(const b of map.boxes){
    const first=indices.length;
    const {x,z,w,d,y,h,kind:k}=b;
    const along=w>d,len=Math.max(w,d);
    const number=map.id===4?clamp(Math.floor((x-8)/25),0,7):Math.floor((x+z)*.29)%8;
    for(let i of [-1,1]){
      const nx=along?0:i,nz=along?i:0;
      const sticker=(offset,height,width,tall,index)=>panel(x+(nx?(w/2+.029)*i:offset),y+height,z+(nz?(d/2+.029)*i:offset),tall,width,index,nx,nz);
      if(k==='wall'&&h>=3&&len>4.5){
        if(map.id===4){
          if(!along || Math.sign(z-(z<29?15:43))!==i)continue;
          if(len>9.95)sticker(0,1.98,2.05,2.06,number);
          else sticker(0,1.61,1.25,.68,14);
          sticker(-len*.33,2.47,.96,.57,14);
          sticker(len*.36,.87,.65,.35,13);
        }else if((seq++%3)===0){
          sticker(0,2.5,3.7,.85,9+number%4);
        }
      }else if(k==='cargo'||k==='cover'){
        if(h>1&&len>1.2){
          sticker(-len*.27,h*.52,.55,.35,13);
          sticker(len*.26,.49*h,Math.min(.7,len*.31),Math.min(.41,h*.29),14);
        }
      }else if(k==='rail'&&h>1&&len>2.1){
        for(let j=1.75;j<len-.85;j+=4.5)sticker(j-len*.5,.53*h,1.15,.16,8);
      }else if(k==='door'||k==='break'){
        sticker(0,.48,Math.min(len*.85,2.7),.26,8);
        sticker(0,h*.68,Math.min(len*.75,2.35),.45,11);
      }
    }
    if(b.rule&&indices.length>first)ranges.push([b.rule,first,indices.length]);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);
  map.parts?.panels(geo,ranges);
  const signs=new T.Mesh(geo,new T.MeshLambertMaterial({map:tex,alphaTest:.45}));
  signs.receiveShadow=true;scene.add(signs);
}
function shellMaterial(){ 
  const m=new T.MeshStandardMaterial({roughness:.52,metalness:.28,envMapIntensity:1.15});
  const tex=microSurface();tex.anisotropy=4;
  m.addEventListener('dispose',()=>tex.dispose());
  m.onBeforeCompile=s=>{
    s.uniforms.roughTile={value:tex};s.uniforms.uCoat={value:wear};s.uniforms.uPits={value:pits};
    const vary='varying vec3 globalPos, facePos, edgeDist, planeNormal;\n';
    s.vertexShader=vary+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      globalPos=(instanceMatrix*vec4(position,1.)).xyz;
      facePos=position*dims;
      edgeDist=.5*dims;
      planeNormal=abs(normal);
    `);
    s.fragmentShader='uniform sampler2D roughTile, uCoat, uPits;\n'+vary+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 uv=planeNormal.y>.5?globalPos.xz:(planeNormal.x>.5?globalPos.zy:globalPos.xy);
      vec3 margins=edgeDist-abs(facePos)+planeNormal*100.;
      float edge=min(min(margins.x,margins.y),margins.z);
      vec2 grid=abs(fract(uv*.5+.5)-.5)*2.;
      vec2 fw=max(fwidth(uv),vec2(.002));
      float seam=1.-min(smoothstep(0.,fw.x+.018,grid.x),smoothstep(0.,fw.y+.018,grid.y));
      float fade=1.-smoothstep(.045,.28,max(fw.x,fw.y));
      vec3 rough=texture2D(roughTile,uv*vec2(.34,.25)).rgb;
      vec2 paintUV=uv*vec2(.25,.31);
      vec3 coat=texture2D(uCoat,paintUV).rgb;
      vec2 scratch=texture2D(uPits,paintUV).xy*2.-1.;
      float stain=texture2D(roughTile,uv*vec2(.115,.044)).g-.5;
      float bevel=1.-smoothstep(0.,.045+fwidth(edge),edge);
      float cornerAO=smoothstep(.0,.38,edge);
      float bolt=1.-smoothstep(.012,.023+fw.x*.4,length(grid-vec2(.084)));
      float worn=step(.68,rough.g+rough.b*.56+bevel*.14);
      float grain=clamp(dot(coat,vec3(.72,.23,.05))-.4,-.35,.35);
      float wearMark=smoothstep(.53,.91,coat.r+bevel*.18+rough.g*.12);
      diffuseColor.rgb*=1.+grain*.62-seam*.52*fade+((rough.r-.5)*.16+(rough.g-.5)*.13+stain*.22);
      diffuseColor.rgb*=.84+.16*cornerAO;
      diffuseColor.rgb+=vec3(.18,.21,.24)*worn*fade*(bevel+rough.b);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.38,.40,.43),wearMark*.22);
      diffuseColor.rgb*=1.-bolt*.64*fade;
      diffuseColor.rgb+=vec3(.14,.16,.18)*(1.-smoothstep(0.,.038+fwidth(edge),edge))*fade;
      diffuseColor.rgb*=mix(.72,1.03,smoothstep(.04,1.35,edgeDist.y+facePos.y+planeNormal.y*4.));
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float panelRough=clamp(.64-.28*worn-.18*bevel+(rough.g-.5)*.22+seam*.24,.18,.92);
      roughnessFactor=panelRough;
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      metalnessFactor=clamp(.22+.46*worn+.22*bevel,.08,.85);
    `).replace('#include <normal_fragment_maps>',`
       #include <normal_fragment_maps>
       vec3 dp1=dFdx(-vViewPosition),dp2=dFdy(-vViewPosition);
       vec2 du1=dFdx(uv),du2=dFdy(uv);
       vec3 tx=cross(dp2,normal),ty=cross(normal,dp1);
       vec3 ts=tx*du1.x+ty*du2.x,bs=tx*du1.y+ty*du2.y;
       normal=normalize(normal+((scratch.x*ts+scratch.y*bs)*.52)*inversesqrt(max(1e-14,max(dot(ts,ts),dot(bs,bs))))*fade);
    `);
  };
  return m;
}
// Background geometry is in the trains' common local frame. The foreground supports
// travel at the full train speed, the far peak ring follows the camera at infinity.
// Distant tree crowns have their lighting baked into a mask. Only two batches per
// patch are needed, independent of the number of trees on either bank.
function canopyTex(pine){
  const png=document.createElement('canvas');png.width=320;png.height=448;
  const c=png.getContext('2d');
  let seed=pine?891:6500;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  function branch(x,y,u,v,w,color){
    c.strokeStyle=color;c.beginPath();c.lineWidth=w;c.moveTo(x,y);c.lineTo(u,v);c.stroke()
  }
  c.lineCap='round';
  branch(160,452,158,184,13,'#322e28');branch(156,452,157,145,5,'#746043');
  const crowns=[];
  if(pine){
    branch(160,252,160,13,6,'#574630');
    for(let i=0;i<96;i++){
      const a=(i+.3)/96,side=i%2?-1:1;
      const w=(.38+.58*rnd())*126*(.12+.88*Math.pow(a,.73));
      const up=(rnd()*.45+.08)*w;
      let y=11+338*a;
      branch(160,y,160+side*w,y+up,4,'#3a4836');
      for(let j=0;j<6;j++)crowns.push([160+side*w*j/5,y+up*Math.pow(j/5,.8)-5,(.5+.52*rnd())*w*.24+4,rnd()*.19+.11*(1-a)+.036*j]);
    }
  }else{
    for(let i=0;i<29;i++){
      let a=rnd()*6.28,r=Math.sqrt(rnd());
      let x=155+Math.cos(a)*r*106,y=195+Math.sin(a)*r*129;
      branch(160,324,x,y,4+rnd()*6,'#453d2d');
      for(let b=0;b<5;b++){
        const dx=rnd()*47-24,dy=-rnd()*40;
        crowns.push([x+dx,y+dy,16+rnd()*24,(345-y-dy)*.001+.14*rnd()-.075*dx/35])
      }
    }
  }
  const tones=pine?['#162e31','#204539','#305c3f','#456f46','#658541','#73994d','#90aa52','#acc569','#ccdf78']:['#1e4037','#315b39','#476e32','#618b34','#80a92c','#9abb39','#b7d443','#d8ea61','#ecf888'];
  for(const [x,y,w,k] of crowns.sort((a,b)=>b[1]-a[1])){
    c.fillStyle=tones[Math.max(0,Math.floor(k*8-.15))];
    c.beginPath();c.ellipse(x,y,w*.83,w*.78,0,0,6.29);c.fill();
    for(let i=0;i<52;i++){
      const a=rnd()*6.28,r=Math.sqrt(rnd()),dx=r*Math.cos(a),dy=r*Math.sin(a);
      c.fillStyle=tones[clamp(Math.floor(k*9+2.6*rnd()-dy*2-dx),0,8)];
      const b=w*(.055+rnd()*.21);
      c.beginPath();c.ellipse(x+dx*w,y+dy*w,b,b*(pine?1.56:.88),.6*dx,0,6.29);c.fill();
    }
  }
  const tex=new T.CanvasTexture(png);tex.colorSpace=T.SRGBColorSpace;return tex;
}
const crossingSites=[83,103,117,152,184];
function deckGround(c){
  for(const z of [15,43]){
    const tint=z<29?'#903c38':'#315a85';
    c.save();c.translate(8,z);
    c.fillStyle='#263443';c.fillRect(0,-7,200,14);
    for(let x=0;x<200;x+=2.5){
      for(let i=-3;i<=3;i++){
        const shade=Math.floor(117+7*Math.sin(x*71+i*27));
        c.fillStyle='rgb('+shade+','+(shade+11)+','+(shade+19)+')';
        c.fillRect(x+.04,i*2-.95,2.42,1.91);
        c.fillStyle='rgba(255,255,255,.25)';c.fillRect(x+.05,i*2-.95,2.39,.077);
        for(const dx of [.17,2.33])for(const s of [-1,1]){
          c.fillStyle='#262d38';c.fillRect(x+dx,i*2+s*.75,.13,.12);
        }
      }
    }
    for(const s of [-1,1]){
      c.fillStyle='#293549';c.fillRect(0,s*5.9-.97,200,1.94);
      c.fillStyle='#f9b639';c.fillRect(0,s*5.9+.74,200,.1);c.fillRect(0,s*5.9-.85,200,.1);
      for(let x=.1;x<200;x+=.29){
        c.fillStyle='#627582';c.fillRect(x,s*5.9-.63,.165,1.26);
      }
      c.fillStyle=tint;c.fillRect(0,s*3.3-.32,200,.64);
      c.fillStyle='#dadaca';
      for(let x=.45;x<200;x+=3.5)c.fillRect(x,s*3.3-.046,1.88,.092);
    }
    for(let i=0;i<8;i++){
      const x=i*25;
      c.save();c.translate(x+12.5,0);c.rotate(Math.PI/2);
      c.fillStyle='rgba(245,247,238,.72)';c.font='900 2.2px Arial';c.textAlign='center';
      c.fillText('0'+(i+1),0,.5);
      c.fillRect(-1.29,1,2.58,.1);
      c.restore();
      for(let g of [x+1,x+24]){
        c.fillStyle='#2b343f';c.fillRect(g-.27,-5,.54,10);
        for(let j=-4.9;j<5;j+=.9){
          c.fillStyle='#f9b52c';
          c.beginPath();c.moveTo(g-.26,j);c.lineTo(g+.27,j+.44);c.lineTo(g+.27,j+.82);c.lineTo(g-.26,j+.38);c.fill();
        }
      }
    }
    c.restore();
  }
  for(const x of crossingSites){
    c.save();c.translate(x,29);
    c.fillStyle='#ffb318';c.fillRect(-3,-7.3,6,14.6);
    c.fillStyle='#192938';c.fillRect(-2.13,-7.3,4.26,14.6);
    for(let i=-7;i<7;i+=.49){
      c.fillStyle='#5d6d77';c.fillRect(-2.01,i,4.02,.35);
    }
    c.strokeStyle='#ffd04f';c.lineWidth=.24;
    for(let i=-5;i<=6;i+=2.4){c.beginPath();c.moveTo(-1,i+.56);c.lineTo(0,i);c.lineTo(1,i+.56);c.stroke();}
    c.restore();
  }
}
function alpine(scene,sky,sequence){
  let seed=6231;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const light=new T.Color();
  const woods=new T.Group(),temp=new T.Matrix4(),tone=new T.Color(),scale=new T.Vector3();
  const trees=[[],[]],period=640;
  const slope=(x,s,r)=>{
    const a=x*Math.PI*2/period;
    return -32+(r-35)*.242 + Math.sin(a*4+s*2.1)*6.3+Math.cos(a*7+s*r*.034)*4.2+Math.sin(a*14+s)*1.2;
  };
  for(const sign of [-1,1]){
    const geo=new T.PlaneGeometry(period,144,104,32);
    const a=geo.attributes.position,color=new T.BufferAttribute(new Float32Array(a.count*3),3);
    for(let i=0;i<a.count;i++){
      const x=a.getX(i),r=a.getY(i)+107,y=slope(x,sign,r);
      a.setXYZ(i,x,y,29+sign*r);
      tone.set(0x273d3d).lerp(light.set(0x688540),rand()*.52+.15*Math.sin(x*.2+r*.31));
      if(y<-24)tone.set(0x776d5c).multiplyScalar(.63+rand()*.6);
      color.setXYZ(i,tone.r,tone.g,tone.b);
    }
    geo.setAttribute('color',color);geo.computeVertexNormals();
    woods.add(new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));
    for(let i=0;i<1230;i++){
      const x=(rand()-.5)*period,r=50+rand()*118,y=slope(x,sign,r);
      if(y<-26)continue;
      const type=rand()<.4+.26*Math.sin(x*.056+sign*4)?0:1;
      const height=(.46+rand()*.9)*(type?13.4:10.5);
      const tint=light.set(type?0x608989:0x83ad86).lerp(tone.set(0xfffbd5),rand()*.86+.11);
      const phi=rand()*Math.PI;
      for(let j=0;j<2;j++){
        const mat=temp.makeRotationY(phi+Math.PI*.5*j).scale(scale.set(height*(type?.37+rand()*.24:.85+rand()*.4),height,1));
        mat.setPosition(x,y+.46*height,29+sign*r);trees[type].push([mat.clone(),tint.clone()])
      }
    }
  }
  trees.forEach((parts,type)=>{
    const mat=new T.MeshBasicMaterial({side:T.DoubleSide,map:canopyTex(type),alphaTest:.39});
    const batch=new T.InstancedMesh(new T.PlaneGeometry(),mat,parts.length);
    parts.forEach(([m,c],i)=>{batch.setMatrixAt(i,m);batch.setColorAt(i,c)});
    woods.add(batch);
  });
  const woods2=woods.clone();scene.add(woods,woods2);
  const supports=[],beams=[];
  const beam=(a,x,y,z,w,h,d,color)=>a.push([x,y,z,w,h,d,color]);
  for(let i=-11;i<=21;i++){
    const x=i*24;
    // High contact line gantries. They travel with the bridge, never with a
    // carriage. All transverse members clear the playable space and overhead cabs.
    if(i%4===0){
      for(const h of [14.61,16.12])beam(supports,x,h,29,.61,.24,49.2,0x495769);
      for(let j=-5;j<=5;j++)beam(supports,x,15.38,29+j*4.64,.23,1.52,.18,0x405066);
      for(const s of [-1,1]){
        beam(supports,x,14.59,29+s*24,.68,3.42,.8,0x364753);
        beam(supports,x,15.23,29+s*14,.79,1.71,4.68,0x243341);
        beam(supports,x,15.69,29+s*14,.86,.31,4.1,0x738391);
        beam(beams,x,14.91,29+s*14,.85,.42,3.86,s===1?0x9fe6ff:0xffae4b);
        beam(supports,x,13.96,29+s*24,.76,.39,.84,0xe8a229);
      }
    }
    for(const side of [-1,1]){
      const z=29+side*14,out=29+side*24;
      beam(supports,x,-16,z,3.5,27,5.8,0x647184);
      beam(supports,x,-4.8,z,6.2,2.7,9.2,0x556474);
      beam(supports,x,-3.4,z,24,.8,9,0x626877);
      for(let k=-2;k<=2;k++)beam(supports,x+4.8*k,-2.95,z,.46,.29,10,0x2d3a44);
      if(i%2)continue;
      beam(supports,x,4.7,out,.17,18,.19,0x34435c);
      beam(supports,x+.44,4.7,out,.17,18,.19,0x435569);
      beam(supports,x,11.4,out+side*1.9,.25,.24,6.4,0x53647a);
      beam(supports,x,11.3,out+side*4,.35,1,.4,0x28475c);
      for(let yy=0;yy<=9;yy+=1.9)beam(supports,x+.23,yy,out,.48,.18,.22,0x34465b);
      beam(beams,x,.3,out,.66,.8,.41,0xffbd30);
      beam(beams,x,10.45,out+side*4,.29,.22,.27,0xff7548);
    }
  }
  const track=new T.Group();
  for(const items of [supports,beams]){
    const elem=new T.InstancedMesh(new T.BoxGeometry(1,1,1),items===beams?new T.MeshBasicMaterial():new T.MeshLambertMaterial(),items.length);
    items.forEach(([x,y,z,w,h,d,color],i)=>{
      elem.setMatrixAt(i,temp.makeScale(w,h,d).setPosition(x,y,z));elem.setColorAt(i,tone.set(color));
    });
    track.add(elem);
  }
  for(const sign of [-1,1])for(const offset of [9.97,13.4]){
    const line=new T.Mesh(new T.BoxGeometry(750,.065,.06),new T.MeshBasicMaterial({color:0x273342}));
    line.position.set(108,offset,29+sign*28);scene.add(line);
  }
  scene.add(track);
  let t=0;
  sky.userData.parallax=(dt,camera)=>{
    t+=dt;track.position.x=-(t*36%96);
    const offset=((camera.position.x+t*16)%period+period)%period;
    woods.position.x=camera.position.x-offset;
    woods2.position.x=woods.position.x+period;
    sequence(camera);
  };
}
function surroundings(scene,map,pal){
  const mountain=[11,14].includes(map.id),storm=[5,9,15].includes(map.id),late=[3,6,12,13].includes(map.id);
  const azimuth=[-.83,-.49,-2.21,-2.51,-.28,.43,-1.03,1.88,-2.33,.77,-1.85,.52,-.97,1.95,.87,-.51][map.id];
  const sunRay=new T.Vector3(Math.sin(azimuth),late?.55:storm?.78:1.13,Math.cos(azimuth)).normalize();
  const sky=new T.Mesh(new T.SphereGeometry(630,30,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{uRidge:{value:mountain?panorama:coast},uSolar:{value:sunRay},uClimate:{value:late?2:storm?1:0},uArc:{value:map.id*.413},uSky:{value:new T.Color(pal.sky)},uHaze:{value:new T.Color(pal.fog)},uSpace:{value:map.id===2?1:0},uAlps:{value:map.id===4?2:[11,14].includes(map.id)?1:0}},
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,fragmentShader:`
      varying vec3 dir;
      uniform vec3 uSky,uHaze;
      uniform sampler2D uRidge;
      uniform float uSpace,uAlps,uArc,uClimate;
      uniform vec3 uSolar;
      float hash21(vec2 p){
        vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float haze(vec2 uv){
        vec2 i=floor(uv), f=fract(uv); f=f*f*(3.-2.*f);
        return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
      }
      void main(){
        vec3 n=normalize(dir),s=normalize(vec3(-.52,1.,-.4));
        vec3 col=mix(uHaze,uSky,smoothstep(-.05,.72,n.y));

        float glow=max(0.,dot(n,s));
        col+=vec3(1.,.9,.74)*(.56*pow(glow,9.)+.33*pow(glow,200.)+1.3*smoothstep(.9984,.999,glow));
        if(uSpace<.5 && uAlps<.5){
          vec2 coord=vec2(atan(n.z,n.x)/3.14159265+uArc,.192+asin(n.y)*.595);
          vec3 photo=texture2D(uRidge,vec2(coord.x,clamp(coord.y,.046,.982))).rgb;
          float sunDot=max(0.,dot(n,uSolar));
          vec3 sunTint=vec3(1.,.83,.55);
          if(uClimate>1.5){
           float sunset=1.-smoothstep(.0,.73,n.y);
           photo=photo*mix(vec3(.65,.81,1.),vec3(1.45,.82,.55),sunset);
           photo+=vec3(.78,.24,.058)*sunset*(.44+.56*sunDot);
          }else if(uClimate>.5){
           float gray=dot(photo,vec3(.24,.62,.14));
           photo=mix(vec3(.043,.066,.118),vec3(.62,.76,.84),smoothstep(.11,.98,gray))*.76+photo*.12;
           sunTint=vec3(.89,.86,.77)*.48;
          }
          col=mix(uHaze,photo,smoothstep(-.045,.155,n.y)*.96);
          col+=sunTint*(.33*pow(sunDot,12.)+.65*pow(sunDot,170.)+1.6*smoothstep(.9992,.9997,sunDot));
        }
        if(uSpace>.5){
          vec3 planet=vec3(.94,.34,.1);
          float radial=length(n-planet);
          vec3 planetN=normalize(n-planet+planet*sqrt(max(0.,.043-radial*radial)));
          float core=(1.-smoothstep(.192,.218,radial));
          float day=pow(max(.0,dot(planetN,normalize(vec3(-.74,.9,.2)))),1.5);
          float bands=haze(n.yz*59.)*.6+haze(n.yz*110.)*.4;
          col=mix(col,vec3(.035,.083,.17)+day*vec3(.21,.36,.54)*(.78+bands),core);
          col+=vec3(.23,.55,.9)*exp(-abs(radial-.208)*211.)*(.15+day);
          vec2 st=n.xy*640.;
          vec2 q=floor(st);
          float hash=fract(sin(dot(q,vec2(25.13,71.81)))*4182.);
          col+=step(.996,hash)*(1.-smoothstep(0.,.17,length(fract(st)-.5)));
        }
        if(uAlps>1.5){
          float ridge=.168+asin(n.y)*.83;
          float u=atan(n.z,n.x)/3.14159265+.815;
          float v=ridge<.018?.018+(.018-ridge)*.41:ridge;
          vec3 view=texture2D(uRidge,vec2(u,clamp(v,.006,.996))).rgb;
          col=mix(view,vec3(.083,.285,.745),smoothstep(.78,1.18,ridge));
          col=mix(col,vec3(.16,.41,.54),smoothstep(.0,.12,-ridge));
        }else if(uAlps>.5){
          vec3 r=normalize(vec3(n.x,n.y*.78+.031,n.z));
          vec2 tuv=vec2(atan(r.z,r.x)/6.283185+.814,asin(r.y)/3.14159+.5);
          vec3 mount=texture2D(uRidge,tuv).rgb;
          col=mix(mount*vec3(1.05,1.13,1.2),vec3(.34,.56,.81),.065);
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `
  }));
  sky.renderOrder=-2;
  scene.add(sky);
  scene.fog=new T.FogExp2(map.id===4?0x94b9df:pal.fog, map.id===4?.0042:(storm?.88:.75)/Math.max(132,map.w*.79));
  const train=map.id===4;
  const sun=new T.DirectionalLight(train?0xffe5be:pal.sun,train?3.08:late?3.66:storm?2.18:2.88);
  const x=map.w*.5,z=map.d*.5,r=Math.hypot(x,z)+18;
  sun.target.position.set(x,0,z);
  if(train)sun.position.set(x-.28*r*2,r*2,z+.98*r*2);
  else sun.position.copy(sun.target.position).addScaledVector(sunRay,2.5*r);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-r,right:r,bottom:-r,top:r,near:.5,far:r*5});
  sun.shadow.camera.updateProjectionMatrix();
  const res=2048;
  sun.shadow.mapSize.set(res,res);sun.shadow.bias=train?-.000048:-.00024;sun.shadow.normalBias=train?.024:.062;
  if(train){
    const fill=new T.DirectionalLight(0xc2dfff,.86);
    const hemi=new T.HemisphereLight(0xbad7ff,0xffdebd,1.42);
    fill.position.set(.84,.39,-.86);
    scene.add(fill,hemi);
    alpine(scene,sky,railSequence(scene,sky,sun,fill,hemi));
  }
  scene.add(sun,sun.target);
  if(!train){
    const fill=new T.DirectionalLight(0xbadfff,map.id===1?.5:.38);
    fill.position.set(-sunRay.x,.38,-sunRay.z);
    scene.add(fill,new T.HemisphereLight(map.id===2?0xb8c5ff:0xc1defe,late?0xddb295:0xa5998b,map.id===1?2.44:map.id===15?1.94:1.36));
    atmosphere(scene,map,sky)
  }
  return sky;
}
// The two decks and five bridge sites share the original full-resolution
// surface. Plane coordinates and UVs also preserve the detail shader's phase.
function trainFloor(map){
  const positions=[],normals=[],uv=[];
  function quad(left,right,near,far){
    for(const [x,z] of [[left,near],[left,far],[right,far],[right,near]]){
      positions.push(x-map.w*.5,map.d*.5-z,0);
      normals.push(0,0,1);
      uv.push(x/map.w,1-z/map.d);
    }
  }
  quad(8,208,8,22);
  quad(8,208,36,50);
  for(const x of crossingSites)quad(x-3,x+3,22,36);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const index=new T.Uint16BufferAttribute(new Uint16Array((2+crossingSites.length)*6),1);
  index.setUsage(T.DynamicDrawUsage);
  geometry.setIndex(index);
  function write(offset,v){
    const a=index.array;
    a[offset]=v;a[offset+1]=v+1;a[offset+2]=v+2;
    a[offset+3]=v;a[offset+4]=v+2;a[offset+5]=v+3;
  }
  write(0,0);write(6,4);
  let visible=-1;
  function update(next){
    let mask=0;
    for(const tile of next.tiles)if(tile.kind==='track'){
      const i=crossingSites.indexOf(tile.x);
      if(i>=0)mask|=1<<i;
    }
    if(mask===visible)return;
    visible=mask;
    let count=12;
    for(let i=0;i<crossingSites.length;i++)if(mask&(1<<i)){
      write(count,8+i*4);count+=6;
    }
    geometry.setDrawRange(0,count);
    index.needsUpdate=true;
  }
  update(map);
  return {geometry,update};
}
function paintGround(scene,map,pal,renderer){
  const maxTex=Math.min(2048,renderer.capabilities.maxTextureSize||2048);
  const scale=map.id===4?Math.min(18,Math.floor((renderer.capabilities.maxTextureSize||4096)/map.w)):Math.min(12,maxTex/Math.max(map.w,map.d));
  const paint=document.createElement('canvas');
  paint.width=Math.round(map.w*scale);paint.height=Math.round(map.d*scale);
  const c=paint.getContext('2d');
  c.scale(scale,scale);
  const ink={road:'#4d5962',paint:'#cac9b9',room:map.id===1?'#c3d3db':'#a1a39e',zone:'#428e95',stripe:'#faba50',track:'#535967',void:'#202d3b'};
  c.fillStyle='#'+pal.pitch.toString(16).padStart(6,'0');
  c.fillRect(0,0,map.w,map.d);
  for(const t of map.tiles||[]){
    const {w,d}=t,x=t.x-w/2,z=t.z-d/2;
    c.fillStyle=ink[t.kind]||'#7c888d';c.fillRect(x,z,w,d);
    if(t.kind==='road'||t.kind==='track'){
      const h=w>d,span=h?d:w,len=h?w:d;
      c.save();c.translate(t.x,t.z);if(!h)c.rotate(Math.PI/2);
      c.fillStyle=t.kind==='track'?'#858c8b':'#dbcc95';
      for(let i=-1;i<=1;i+=2)c.fillRect(-len/2,span*.41*i-.08,len,.16);
      c.fillStyle='#cdd0bc';
      for(let i=-len/2;i<len/2-1;i+=4.5)c.fillRect(i,-.09,1.7,.18);
      c.restore();
    }
  }
  c.strokeStyle='rgba(31,47,50,.22)';c.lineWidth=.044;
  c.beginPath();
  for(let i=0;i<map.w;i+=2){c.moveTo(i,0);c.lineTo(i,map.d)}
  for(let i=0;i<map.d;i+=2){c.moveTo(0,i);c.lineTo(map.w,i)}
  c.stroke();
  c.strokeStyle='#e3ad48';c.lineWidth=.27;
  c.strokeRect(.28,.28,map.w-.56,map.d-.56);
  c.globalAlpha=.9;c.strokeStyle='#fce198';c.setLineDash([.92,.72]);
  c.strokeRect(.75,.75,map.w-1.5,map.d-1.5);c.setLineDash([]);
  if(map.id===4){c.globalAlpha=1;deckGround(c);}else groundMarkings(c,map);
  function ring(p,color,rad){
    c.beginPath();c.arc(p[0],p[1],rad,0,Math.PI*2);
    c.strokeStyle=color;c.fillStyle=color+'46';c.lineWidth=.18;c.fill();c.stroke();
  }
  ring(map.start,'#77fbf6',3.5);ring(map.end,'#f8775a',3.5);ring(map.goal,'#6df7ef',5);
  for(const a of map.actions)ring([a.x,a.z],'#ffd666',2.1);
  for(const b of map.boxes){
    if(b.y>.4||b.kind==='step')continue;
    c.fillStyle='rgba(18,25,36,.088)';
    for(const e of [.16,.37,.69,1.12])c.fillRect(b.x-b.w/2-e,b.z-b.d/2-e,b.w+e*2,b.d+e*2);
  }
  if(map.id===4){
    // The indexed floor itself clips the river, so no alpha mask is needed.
    const waterMat=new T.MeshBasicMaterial({color:0x34767e,transparent:true,depthWrite:false});
    const wave=microSurface();waterMat.addEventListener('dispose',()=>wave.dispose());
    waterMat.onBeforeCompile=s=>{
     s.uniforms.spray={value:wave};
     s.vertexShader='varying vec2 bedUV;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n bedUV=uv;');
     s.fragmentShader='varying vec2 bedUV; uniform sampler2D spray;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 ripple=texture2D(spray,bedUV*vec2(19.,8.)).rgb;
      vec3 current=texture2D(spray,bedUV*vec2(5.,5.4)).rgb;
      diffuseColor.rgb*=.75+.47*ripple.g+.4*current.g;
      diffuseColor.rgb+=vec3(.41,.51,.48)*smoothstep(.68,.92,.45*current.g+.55*ripple.r);
      diffuseColor.a=1.-smoothstep(.31,.495,max(abs(bedUV.x-.5),abs(bedUV.y-.5)));
     `);
    };
    const water=new T.Mesh(new T.PlaneGeometry(670,244),waterMat);
    water.rotation.x=-Math.PI/2;water.position.set(map.w*.5,-27,map.d*.5);scene.add(water);
  }
  const tex=new T.CanvasTexture(paint);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const deck=map.id===4?trainFloor(map):null;
  const floor=new T.Mesh(deck?.geometry??new T.PlaneGeometry(map.w,map.d),new T.MeshStandardMaterial({
    map:tex,alphaTest:deck?0:.28,roughness:deck?.42:.64,metalness:deck?.46:.16,envMapIntensity:deck?1.25:1.05
  }));
  const noise=microSurface();
  floor.material.onBeforeCompile=s=>{
    s.uniforms.surface={value:noise};
    s.vertexShader='varying vec2 floorPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfloorPos=position.xy;');
    s.fragmentShader='uniform sampler2D surface;varying vec2 floorPos;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 surfaceDetail=texture2D(surface,floorPos*.28).rgb;
      vec3 scuff=texture2D(surface,floorPos*vec2(.052,.16)).rgb;
      diffuseColor.rgb*=1.+.19*(surfaceDetail.g-.5)+.15*(scuff.g-.5)+.21*(surfaceDetail.r-.5);
      diffuseColor.rgb+=.064*surfaceDetail.b;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+(scuff.g-.5)*.18-(surfaceDetail.b)*.15,.16,.88);
    `);
  };
  if(map.id!==4)floorFinish(floor.material,map);
  floor.material.addEventListener('dispose',()=>noise.dispose());
  floor.rotation.x=-Math.PI/2;floor.position.set(map.w*.5,0,map.d*.5);floor.receiveShadow=true;
  scene.add(floor);
  return deck?.update;
}
// Signed, one-based switch numbers. Zero is permanent. A negative number
// means this piece disappears when that switch is activated.
const crossingRule=x=>({83:5,103:1,117:6,184:-4})[x]||0;
const shown=(rule,flags)=>!rule||!!flags[Math.abs(rule)-1]===(rule>0);
export function trainShellPlan(){
  // This drawing plan includes all bridges and intact panels. The original
  // map remains authoritative for navigation, collision, shots and actions.
  const plan=base(4,[true,false,false,false,true,true]);
  train(plan);
  for(const b of plan.boxes){
    if(b.kind==='rail'&&b.z===29)b.rule=crossingRule(crossingSites.find(x=>Math.abs(x-b.x)<3));
    else if(b.kind==='glass')b.rule=-3;
    else if(b.kind==='break')b.rule=b.trigger===3?-4:-2;
  }
  // Each retracted bridge closes exactly the 6 m gap in both long railings.
  for(const x of crossingSites)if(crossingRule(x))for(const z of [22,36]){
    plan.box(x,z,6,.32,1.45,'rail');
    plan.boxes.at(-1).rule=-crossingRule(x);
  }
  const changes=[];
  plan.parts={
    apply(flags){for(const f of changes)f(flags)},
    pane(mesh,rule){changes.push(flags=>{mesh.visible=shown(rule,flags)})},
    panels(geometry,ranges){
      // The atlas and vertex data never change. Only the hidden stickers'
      // triangles become degenerate, keeping neighbouring faces intact.
      const index=geometry.index;
      for(const [rule,from,to] of ranges){
        const saved=index.array.slice(from,to);
        let active=true;
        changes.push(flags=>{
          const visible=shown(rule,flags);
          if(active===visible)return;
          active=visible;
          if(visible)index.array.set(saved,from);
          else index.array.fill(0,from,to);
          index.addUpdateRange(from,to-from);index.needsUpdate=true;
        });
      }
    },
    instances(mesh,items){
      // The occasional movers are sorted to the tail before filling this
      // batch. Keep the static prefix in place on both the CPU and GPU.
      const first=items.findIndex(a=>a[7]);
      if(first<0)return;
      mesh.computeBoundingSphere();
      const tail=items.slice(first);
      const matrix=mesh.instanceMatrix,color=mesh.instanceColor;
      const m=matrix.array.slice(first*16),c=color.array.slice(first*3);
      let previous=-1,used=0;
      for(const a of tail)used|=1<<(Math.abs(a[7])-1);
      changes.push(flags=>{
        let state=0;
        for(let i=0;i<flags.length;i++)if(flags[i])state|=1<<i;
        if(previous===(state&used))return;
        previous=state&used;
        let n=first;
        for(let i=0;i<tail.length;i++)if(shown(tail[i][7],flags)){
          for(let j=0;j<16;j++)matrix.array[n*16+j]=m[i*16+j];
          for(let j=0;j<3;j++)color.array[n*3+j]=c[i*3+j];
          n++;
        }
        mesh.count=n;
        if(n>first){
          matrix.addUpdateRange(first*16,(n-first)*16);
          color.addUpdateRange(first*3,(n-first)*3);
          matrix.needsUpdate=color.needsUpdate=true;
        }
      });
    }
  };
  return plan;
}
function structures(scene,map,pal){
  const solid=[],trim=[],lamp=[],far=[];
  let rule=0;
  const add=(dst,x,y,z,w,h,d,color,condition=rule)=>{
    if(w>0&&h>0&&d>0)dst.push([x,y+h*.5,z,w,h,d,color,condition]);
  };
  const colors={wall:pal.wall,block:pal.side,cover:pal.metal,glass:0x4eabbc,door:0xc17725,break:0xd05c2a,
    deck:pal.side,step:0x8c9ca5,cargo:pal.accent,beam:pal.metal,rail:0xe5aa41};
  for(const b of map.boxes){
    rule=b.rule||0;
    const {x,z,h,w,d,kind:k}=b,y=b.y||0;
    if(k==='locomotive')continue;
    const train=map.id===4;
    const paint=z<29?0xba392e:0x2e5f91;
    const color=train?(k==='console'?0x2e3f51:k==='wall'?paint:k==='rail'?0x344657:k==='deck'?0x667784:k==='cargo'?(z<29?0x783421:0x345070):colors[k]||pal.wall):colors[k]||pal.wall;
    const freight=[pal.accent,0x596863,0xa83d27,0x346080,0x9b7144,0x3b6266];
    const finish=!train&&k==='cargo'?freight[Math.abs(Math.floor(x*7+z*13+y*19))%6]:color;
    if(train&&k==='glass'){
      // The removable panel remains conspicuous against a bright exit. Keep
      // the hazard bars and edge seals in the ordinary opaque trim batch.
      const pane=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshPhongMaterial({
        color:0x7cc7e1,specular:0xe5f7ff,shininess:54,transparent:true,opacity:.38,depthWrite:false
      }));
      pane.position.set(x,y+h/2,z);pane.raycast=()=>{};scene.add(pane);
      map.parts?.pane(pane,rule);
      for(const j of [.33,.39,.8])add(trim,x,y+h*j,z,w+.028,.038,d+.018,0xb6d4d5);
    }else add(solid,x,y,z,w,h,d,finish);
    function band(offset,size,shade,glow=false){
      if(offset<0||offset>=h||size<.001)return;
      add(glow?lamp:trim,x,y+offset,z,w+.018,Math.min(size,h-offset),d+.018,shade);
    }
    if(train&&k==='console'){
      const index=x<100?5:6;
      const led=(x,y,z,w,h,d)=>{
        if(map.parts||map.flags[index-1])add(lamp,x,y,z,w,h,d,0x65ffc9,index);
        if(map.parts||!map.flags[index-1])add(lamp,x,y,z,w,h,d,0xffb332,-index);
      };
      band(.03,.18,0x182431);led(x,.32,z,w+.018,.06,d+.018);band(.97,.13,0x53697a);
      for(const sign of [-1,1]){
        const Z=z+sign*(d*.5+.015);
        add(trim,x,.55,Z,w*.83,.42,.045,0x0c1724);
        led(x-.17,.64,Z+sign*.027,.21,.22,.021);
        for(let j=0;j<3;j++)add(lamp,x+.106,.66+j*.074,Z+sign*.027,.13+j*.026,.029,.024,0x81d7fb);
      }
      led(x,h,z,.11,.028,.12);
      for(const j of [-1,1])add(lamp,x+j*.19,h,z,.11,.028,.12,0x9caabb);
    }else if(train&&k==='rail'){
      band(.04,.15,0x212a34);band(h-.13,.11,0xffb01d);
      const n=Math.max(1,Math.floor(Math.max(w,d)/4.5));
      for(let j=0;j<n;j++){
        const a=(j+.5)/n-.5;
        add(trim,x+(w>d?a*w:0),y,z+(w>d?0:a*d),w>d?.11:w+.08,h,w>d?d+.08:.11,0x1e2c3b);
        add(lamp,x+(w>d?a*w:0),y+h*.76,z+(w>d?0:a*d),w>d?.12:w+.09,.08,w>d?d+.09:.12,0xffbd4e);
      }
    }else if(train&&k==='wall'){
      const n=Math.max(1,Math.floor(Math.max(w,d)/3.1));
      band(0,.28,pal.metal);band(.44,.08,0x253449);
      band(h-.38,.33,0x202d3e);band(h-.36,.036,0xa4b3bf);
      for(let j=0;j<=n;j++){
        const f=(j/n-.5)*(Math.max(w,d)-.22);
        add(trim,x+(w>d?f:0),y,z+(w>d?0:f),w>d?.1:w+.034,h,w>d?d+.034:.1,j%2?0x334052:0x242a34);
        add(trim,x+(w>d?f:0),y+.1,z+(w>d?0:f),w>d?.26:w+.045,.58,w>d?d+.045:.26,0x303840);
        add(lamp,x+(w>d?f:0),y+h-.23,z+(w>d?0:f),w>d?.34:w+.062,.075,w>d?d+.062:.34,z<29?0xff9974:0x82e0ff);
      }
    }else if(k==='block'){
      // Quarry and range rock benches use industrial retaining trim; tall urban blocks use recessed ribbon windows.
      band(0,.33,pal.metal);band(h-.4,.3,pal.metal);
      if([6,13,14].includes(map.id)&&h<9.5){
        band(h-.14,.08,0xe6b44c);
        if(h>3.5)band(h*.5,.18,pal.metal);
      }else{
        for(let f=2;f<h-1;f+=3.6){
          band(f,1.03,0x24374a);band(f+1.01,.11,pal.wall);
          band(f+.78,.07,0x4c8197);
        }
      }
      if(Math.min(w,d)>2)for(const i of [-1,1])for(const j of [-1,1])
        add(trim,x+i*(w/2-.18),y,z+j*(d/2-.18),.4,h,.4,pal.metal);
    }else if(k==='wall'&&h>1){
      band(.03,.24,pal.metal);band(h-.35,.26,pal.accent);
      if(h>2.6){band(1.04,.095,pal.accent);band(1.18,.052,pal.side);}
      if(map.id===1||map.id===2)band(h-.51,.076,0xc3f7ff,true);
      const n=Math.floor(Math.max(w,d)/6.5);
      if(n&&h>3)for(let j=0;j<n;j++){
        const u=(j+.5)/n-.5;
        add(trim,w>d?x+u*w:x,y,w>d?z:z+u*d,w>d?.08:w+.03,h,w>d?d+.03:.08,pal.side);
      }
    }else if(k==='cargo'||k==='cover'){
      band(.02,.13,pal.metal);band(h-.12,.12,0x263443);band(h-.24,.054,0xffd569);
      if(train){
        const wide=w>d,n=Math.ceil(Math.max(w,d)/.29);
        for(let i=1;i<n;i++){
          const f=(i/n-.5)*(Math.max(w,d)-.22);
          add(trim,x+(wide?f:0),y+.19,z+(wide?0:f),wide?.051:w+.024,h-.48,wide?d+.024:.051,0x172533);
        }
      }
      if(Math.min(w,d)>.3)for(const i of [-1,1])for(const j of [-1,1])
        add(trim,x+i*(w*.5-.06),y,z+j*(d*.5-.06),.16,h,.16,k==='cargo'?pal.metal:pal.side);
    }else if(k==='step')band(h-.064,.058,0xf0c358);
    else if(k==='glass'||k==='door'||k==='break'){
      band(0,.13,pal.metal);band(h-.16,.16,pal.metal);
      if(k==='door'){
        for(let i=.25;i<h-.2;i+=.34)band(i,.04,0x784928);
        band(h*.6,.13,0xffed86,true);
      }else if(k==='break'){
        for(let j=.24;j<h-.31;j+=.7)band(j,.11,0xffb234,true);
      }else band(h*.5,.08,0xbefaff,true);
    }else if(k==='deck'){
      band(h-.11,.08,0xeec273);
      if(y>=2.1&&w>=3&&d>=3){
        const n=Math.max(1,Math.floor(w/7)),m=Math.max(1,Math.floor(d/7));
        for(let j=0;j<n;j++)for(let l=0;l<m;l++){
          add(lamp,x+w*((j+.5)/n-.5),y-.02,z+d*((l+.5)/m-.5),Math.min(w*.65,4.3),.025,.24,0xd2ffff);
        }
      }
    }
  }
  rule=0;
  if(map.id===4)markings(scene,map);
  // Perimeter lip and skyline are outside the playfield.
  if(map.id!==4)for(const dir of [-1,1]){
    add(far,map.w*.5,-.1,dir>0?map.d+.12:-.12,map.w,.97,.23,pal.metal);
    add(far,dir>0?map.w+.12:-.12,-.1,map.d*.5,.23,.97,map.d,pal.metal);
  }
  if(map.id===4){
    for(let side of [-1,1]){
      const z=29+side*14;
      add(far,108,-2.6,z,200,2.58,14,0x41525e);
      add(far,108,-2.62,z,200,.34,14.1,0x182632);
      add(far,108,-1.03,z,200,.18,14.1,0xf2b838);
    }
    for(const t of map.tiles)if(t.kind==='track'){
      rule=crossingRule(t.x);
      add(far,t.x,-.45,t.z,t.w,.42,t.d,0x495664);
      for(const s of [-1,1]){
        const x=t.x+s*2.86;
        add(trim,x,-.71,29,.32,.57,13.82,0x1f3344);
        add(trim,x,-.49,29,.37,.23,13.96,0xe7a52d);
        for(let j=0;j<7;j++){
          add(trim,x,-.68,23+j*2,.52,.82,.21,0x455260);
          add(lamp,x,-.46,23+j*2,.56,.21,.18,t.x===184?0xff7f42:0x9ae1ff);
        }
      }
    }
    // Telescoping docking rails with lock jaws that retract when the track
    // tile is present. Dress both shores of each possible crossing.
    rule=0;
    for(const x of crossingSites){
      const open=map.tiles.some(t=>t.kind==='track'&&t.x===x);
      const toggle=map.parts?crossingRule(x):0;
      for(const side of [-1,1]){
        const z=29+side*7;
        for(const sign of [-1,1]){
          const X=x+sign*2.93;
          add(trim,X,-1.81,z,.67,1.76,.7,0x233043);
          add(trim,X,-1.33,z-side*.3,.47,.51,.45,0xf1a52b);
          add(trim,X,-1.21,z-side*.53,.24,.29,.22,0x647586);
          add(trim,X,1.17,z,.32,.13,.4,0x172533);
          add(lamp,X,1.31,z,.21,.11,.33,open?0x73edff:0xff643d,toggle);
          if(open&&!toggle)continue;
          if(toggle)add(lamp,X,1.31,z,.21,.11,.33,0xff643d,-toggle);
          const L=x+sign*1.32;
          add(trim,L,-.66,z-side*.68,2.52,.4,1.54,0x293544,-toggle);
          add(trim,L,-.53,z-side*1.41,2.55,.18,.16,0xffae2b,-toggle);
          for(let j=0;j<4;j++)add(trim,L+.54-j*.36,-.26,z-side*.88,.17,.08,1.04,0x617080,-toggle);
        }
      }
    }
  }
  if([0,3,5,7,9,10,12,15].includes(map.id)){
    for(let n=0;n<100;n++){
      const a=n*2.4,f=Math.sin(n*34.1)*.5+.5;
      const x=map.w*.5+Math.cos(a)*(map.w*.5+25+f*34)*1.34,z=map.d*.5+Math.sin(a)*(map.d*.5+25+f*34)*1.34;
      const h=10+f*f*56,w=9+11*f;
      add(far,x,-7,z,w,h,15,pal.side);
      add(far,x,h-7,z,w*.65,2,8,pal.metal);
      add(far,x,h-5,z,.3,f*9,.3,pal.metal);
      for(let j=4;j<h-11;j+=4)add(far,x,j,z,w+.02,.86,15.02,0x324459);
    }
  }
  function batch(items,material,shadow,receive){
    if(!items.length)return;
    if(map.parts)items.sort((a,b)=>Math.abs(a[7])-Math.abs(b[7]));
    const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material,items.length);
    const matrix=new T.Matrix4(),col=new T.Color();
    for(let i=0;i<items.length;i++){
      const [x,y,z,w,h,d,color]=items[i];
      mesh.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,y,z));mesh.setColorAt(i,col.set(color));
    }
    if(items===solid&&map.id!==4)shellFinish(material,mesh,map);
    map.parts?.instances(mesh,items);
    mesh.castShadow=shadow;mesh.receiveShadow=receive;
    scene.add(mesh);
  }
  batch(solid,shellMaterial(),true,true);
  batch(trim,new T.MeshStandardMaterial({roughness:.38,metalness:.58,envMapIntensity:1.15}),false,true);
  batch(lamp,new T.MeshBasicMaterial(),false,false);
  batch(far,new T.MeshLambertMaterial(),false,false);
}
function release(scene){
  scene?.traverse(o=>{
    if(o.isInstancedMesh)o.dispose();
    if(o.isDirectionalLight)o.shadow.dispose();
    if(!o.isSprite)o.geometry?.dispose();
    if(o.material){
      if(o.material.map&&!o.material.map.userData?.shared)o.material.map.dispose();
      o.material.dispose();
    }
  });
}

export {palettes,surroundings,paintGround,structures,release};
