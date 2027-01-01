import * as T from 'three';

// Applied once to each profession's private geometry in bind space, before
// GPU upload. The base glTF and all animation tracks remain untouched.
const finished=new WeakSet();
const profiles=[
 // hips, abdomen, upper torso, biceps, gauntlets, thighs, calves, boots, helmet
 [ .98, .92, 1.02, .99, .93, 1.02, .87,.96, .98],
 [1.06,1.08, 1.08,1.04,1.04, 1.06, .93,1.03, .98],
 [ .95, .93, 1.00, .95, .92,  .99, .90,.94, .94],
 [ .99, .94,  .97, .94, .95, 1.00, .88,.96, .97],
 [1.09,1.07, 1.04,1.03,1.06, 1.07, .95,1.04, .98],
 [ .94, .90,  .98, .93, .94,  .97, .88,.94, .95],
 [ .97, .93, 1.03, .98, .96, 1.00, .89,.97, .97],
 [ .98, .95,  .99, .95, .97, 1.01, .90,.97, .96],
 [1.01, .97, 1.03,1.00, .98, 1.02, .91,.99, .97],
 [1.08,1.04, 1.11,1.06,1.08, 1.07, .96,1.05, .99]
];
function smooth(lo,hi,x){
  const f=Math.min(1,Math.max(0,(x-lo)/(hi-lo)));return f*f*(3-2*f);
}
function fit(g,links,role,suit=false,side=[]){
  const A=g.attributes,p=A.position,s=A.skinIndex,w=A.skinWeight,normal=A.normal;
  const [hip,mid,rib,upper,fore,leg,shin,sole,dome]=profiles[role]||profiles[0];
  const n=new T.Vector3();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),u=Math.abs(x);
    const k=z<101?(side[s.getComponent(i,0)]||Math.sign(x)):Math.sign(x);
    let ox=0,oy=0,oz=0,xx=1,yy=1,zz=1;
    for(let c=0;c<4;c++){
      const amount=w.getComponent(i,c);
      if(amount<.00001)continue;
      const name=links[s.getComponent(i,c)],a=amount;
      let sx=0,sy=0,sz=0,cx=0,cy=0,cz=0;
      // Rescale each cross-section about the nearest bone, not the model's
      // origin. This keeps the hands, eyewear and boot soles at their sockets.
      if(name==='Hips'){
        sx=hip-1;sy=sx*.86;
        oz+=a*sx*3.1*smooth(88,107,z);
      }else if(name==='Spine'||name==='Spine1'||name==='Spine2'){
        const h=smooth(116,143,z),neck=smooth(148,165,z);
        sx=(mid+(rib-mid)*h-1)*(1-.77*neck);
        sy=sx*(y<0?.59:.7);cy=-1;
        if(role===0||role===6)ox+=k*a*smooth(126,146,z)*smooth(8,19,u)*(1-neck)*.72;
        if((role===4||role===9)&&x<0)ox-=a*smooth(12,19,u)*1.29*(1-neck);
      }else if(name==='Arm'||name==='ForeArm'||name==='Shoulder'){
        sx=(rib-1)*.68*(1-smooth(24,41,u));
        sy=((upper-1)+(fore-upper)*smooth(37,50,u))*(1-smooth(57,66,u));
        if((role===4||role===9)&&x<0)sy+=.05*(1-smooth(26,54,u));
        cy=-5.85;cz=147.9;sz=sy*.83;
      }else if(name==='Leg'||name==='UpLeg'){
        cx=10*k;cy=1.8*(1-smooth(24,63,z));
        sy=(shin-1)+(leg-shin)*smooth(50,75,z);
        sx=sy;
        ox+=a*k*sy*1.72*smooth(12,24,z);
      }else if(name==='Foot'||name==='ToeBase'){
        cx=10.5*k;cy=-2;
        sx=sole-1;sy=sx*.58;sz=sx*.41;
      }else if(name==='Head'){
        const back=1-smooth(-2,9,y);
        const arch=smooth(170,180,z);
        sx=(dome-1)*Math.max(arch,back);sy=(dome-1)*back*.73;
        sz=-.075;cz=169;
        oy-=a*back*arch*(role===2||role===5?1.2:role===4||role===9?1.5:.28);
      }
      ox+=a*sx*(x-cx);oy+=a*sy*(y-cy);oz+=a*sz*(z-cz);
      xx+=a*sx;yy+=a*sy;zz+=a*sz;
    }
    if(suit&&z>18&&z<100){
      // Keep the body inside the sewn outer trousers, keeping the joint
      // itself at full width where it is exposed by a bent knee.
      const shell=.39*smooth(18,27,z)*(1-smooth(43,52,z))
                 +.38*smooth(57,66,z)*(1-smooth(87,99,z));
      ox-=(x+ox-k*10)*shell;
      oy-=(y+oy-1.8)*shell;
    }
    p.setXYZ(i,x+ox,y+oy,z+oz);
    n.fromBufferAttribute(normal,i);n.set(n.x/xx,n.y/yy,n.z/zz).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  p.needsUpdate=normal.needsUpdate=true;
  g.computeBoundingBox();g.computeBoundingSphere();finished.add(g);
}

// Add new geometry to the existing skinned kit batch, without adding a draw
// call or changing the skinning pipeline. All lengths below are centimetres.
function equipment(g,ids,id){
  const p=[],rgb=[],skin=[],sw=[],lum=[],idx=[];
  const rot=new T.Euler(),v=new T.Vector3(),t=new T.Color();
  const carbon=0x1b2129,steel=0x8d9aa3,black=0x0f1318,belt=0x393d42,brass=0xe0a64b;
  const tone=[0xff8c28,0x36c5ff,0xb97aff,0x3df0a8,0xff5a3c,0x7c6bff,0xffc23d,0x4de1ff,0xff9e44,0xff385c][id]||0xff8c28;
  const dark=[0x2c323b,0x27384a,0x232130,0x283d36,0x332726,0x191826,0x223348,0x273b54,0x2c2521,0x1f171b][id]||0x2c323b;
  const plate=[0xf0ece4,0xd6e3ee,0x584c73,0xe4f2ec,0xb83e2f,0x43386b,0xe6b13e,0xeaf2fa,0xc98a3b,0x8f1f30][id]||0x837355;
  let part='Head';
  function push(col,x,y,z,led=0){
    t.setHex(col);
    p.push(x,y,z);rgb.push(t.r,t.g,t.b);
    skin.push(ids[part],0,0,0);sw.push(1,0,0,0);lum.push(led);
  }
  function shape(geom,col,x,y,z,rx=0,ry=0,rz=0,led=0){
    const start=p.length/3;
    rot.set(rx,ry,rz,'ZYX');
    for(let i=0;i<geom.attributes.position.count;i++){
      v.fromBufferAttribute(geom.attributes.position,i).applyEuler(rot);
      push(col,x+v.x,y+v.y,z+v.z,led);
    }
    for(const j of geom.index.array)idx.push(j+start);
    geom.dispose();
  }
  function box(col,x,y,z,w,d,h,rx=0,ry=0,rz=0,led=0){
    shape(new T.BoxGeometry(w,d,h),col,x,y,z,rx,ry,rz,led);
  }
  function ring(col,x,y,z,r,len,led=0,theta=0){
    shape(new T.CylinderGeometry(r,r,len,12),col,x,y,z,0,0,theta,led);
  }
  // Open or closed tailored shells from rows of [z,radiusX,radiusY,centerY].
  function sheet(col,rows,cut=0,count=14,ex=.82,fold=0){
    const power=t=>Math.sign(t)*Math.pow(Math.abs(t),ex);
    // A separate lining avoids averaging opposed normals at the open edge.
    for(let lining=0;lining<=(cut?1:0);lining++){
      const start=p.length/3;
      for(let j=0;j<rows.length;j++){
        const [z,w,d,y=0]=rows[j];
        for(let k=0;k<=count;k++){
          const angle=cut+(Math.PI*2-2*cut)*k/count,bias=1+fold*Math.cos(angle*7);
          push(lining?carbon:col,w*power(Math.sin(angle))*bias,y+d*power(Math.cos(angle))*bias,z);
          if(k&&j){
            const b=start+j*(count+1)+k,lo=b-count-1;
            if(lining)idx.push(lo-1,b,b-1,lo-1,lo,b);
            else idx.push(lo-1,b-1,b,lo-1,b,lo);
          }
        }
      }
    }
  }
  if(id===0){
    // Wide low-profile amber split lens under the assault visor.
    for(const s of [-1,1]){
      box(carbon,4.15*s,10.55,169.1,9,3.2,5.35,0,.11*s,.22*s);
      box(0x985223,4.15*s,12.16,169.15,7.55,.88,3.72,0,.11*s,.22*s,2);
      box(0xffac46,4.12*s,12.56,170.56,5.6,.46,.21,0,.11*s,.22*s,.55);
      box(dark,9.8*s,3.2,168,1.3,10.5,2.3,.29,0,.13*s);
      box(tone,8.35*s,-7.7,175,2,4.5,1.1,.08,.26*s,.15,.4);
    }
    sheet(plate,[[175,9.6,12.8,-1.4],[177,10,14,-1],[179,9,11.2,-2],[181,7.7,9.8,-2],[184,4.7,6,-3],[184.5,.5,1,-4]],0,12,.71);
    box(tone,0,-1,184.1,6.3,10,1.5);
    for(let j=-1;j<=1;j++)box(black,0,-2+j*2.2,185,4,.83,.56);
  }else if(id===1){
    // Squared siege crown, bolted slab cheeks and a narrow blue slit.
    sheet(plate,[[173,11.7,13,-1],[175,12.3,15.1,-1.15],[177.7,12.3,14.5,-1.8],[182,10.5,12,-2.8],[185,7,9,-3.6],[186.5,.4,.4,-3.6]],0,18,.65);
    sheet(dark,[[176.1,12.5,15.4,-1.55],[176.99,12.52,15.4,-1.55]],0,18,.65);
    box(dark,0,-1,185.13,6.9,14.5,2.84,-.13);
    for(let j=-2;j<=2;j++)box(carbon,0,-.47+j*2.12,186.87-.31*j,6.1,1.42,.84,-.13);
    box(black,0,13.85,173.61,19.5,1.2,1.4);
    box(tone,0,14.6,173.58,11.8,.78,.56,0,0,0,.72);
    for(const s of [-1,1]){
      box(dark,s*9.8,8.1,166.7,4.45,8.6,10.2,-.05,.25*s,.5*s);
      box(plate,s*9.1,11.8,166.4,3.65,2,8.4,-.05,.25*s,.5*s);
      for(const h of [164,168])ring(steel,s*8.64,12.8,h,.57,1);
      for(let k=0;k<3;k++)box(black,s*9.2,8.8-k*3.4,181.7,.9,2.7,1.4,0,.58*s);
    }
  }else if(id===2){
    // Recon: folded stealth hood + glowing hunter crown
    sheet(0x282338,[[151,15.9,16,-2],[157,14,16.5,-1.3],[164,13,16,-1],[171,12.7,17,-1.4],[177,12.3,16.7,-1],[181,11.4,15.6,-.3],[185,8,10,-2.9],[187,1.8,4,-5]],.67,20,.82,.051);
    sheet(plate,[[174.5,11.5,14.7,-1.1],[177,12.7,16.5,-1.2],[183,10.5,13,-2.5],[187,6,7.4,-4],[188.3,.8,1.2,-5]],0,18,.84,.03);
    box(tone,0,14.7,175.8,7.2,1.3,1.1,0,0,0,.58);
    part='Spine2';
    sheet(dark,[[136,23.5,22,-4],[143,23.5,21,-4],[151,20.5,19,-3],[157,15.9,15,-2]],.97,18,.92,.059);
  }else if(id===3){
    // Medic: twin transparent emerald protective lenses & ivory crown
    for(const s of [-1,1]){
      const a=s*.13;
      ring(carbon,4.1*s,10.5,168.85,3.66,4.1,0,a);
      ring(plate,4.04*s,12.1,168.85,3.36,1.38,0,a);
      ring(0x125a48,4.04*s,12.95,168.85,2.94,.67,2,a);
      ring(tone,2.89*s,13.31,169.9,.55,.25,.68,a);
      box(dark,s*10.5,-6,175.5,2.6,8.5,3,.16,.19*s);
    }
    box(plate,0,10.8,162.23,9.4,4.5,4.2,-.11);
    for(let i=-1;i<=1;i++)box(dark,0,13.1,162.2+i*.94,6.2,.5,.41);
  }else if(id===4){
    // Breacher: crimson-black blast shroud & molten visor trim
    sheet(dark,[[174,11.6,14,-1],[177,12.5,15,-1],[182,10.2,12.4,-1.7],[185,7.5,8,-3],[186.3,1,1,-3]],0,16,.73);
    sheet(plate,[[176,12.6,15.1,-1],[177.1,12.7,15.4,-1],[177.73,12.6,15,-1]],0,16,.73);
    box(black,0,13.35,173.3,22,3.81,2.33,-.14);
    box(tone,0,15.26,173.5,18,.68,.68,0,0,0,.62);
    box(0x2e1818,0,12.23,169.58,17,3.57,5.68);
    for(const s of [-1,1]){
      box(carbon,s*10.52,-4.1,180.3,2.1,12.5,5.1,0,-.29*s);
      for(let i=-1;i<=1;i++)box(plate,s*11.43,-3+i*3.3,180.6,1.4,1.45,3.8,0,-.29*s);
      box(0x853320,4.35*s,14.21,169.6,7.81,.63,3.58,0,-s*.06,0,2);
    }
    part='Spine2';sheet(0x3a2424,[[138,22,17,-5],[149,24,19,-6],[155,22,17,-6],[160,18,16,-5]],1.26,15,.67,.025);
  }else if(id===5){
    // 5 幽影: Voidwalker sleek phase helmet + glowing cyan-violet temporal fins
    sheet(dark,[[156,14.2,15,-1.5],[165,12.6,15.6,-1],[174,11.8,15.8,-.8],[181,10.2,13.8,-2],[186,5.5,8.2,-3.4],[187.5,.8,1.2,-4]],.58,18,.78,.03);
    box(0x1b2d48,0,13.6,168.8,15.6,2.2,5.6,0,0,0,2);
    box(0x64f4ff,0,14.8,169.2,13.2,.45,.55,0,0,0,.95);
    for(const s of [-1,1]){
      box(plate,s*10.6,-3.5,176.5,1.4,13.5,3.4,.18,.22*s,.14*s);
      box(tone,s*11.4,-3.2,177.2,.45,11.2,.85,.18,.22*s,.14*s,.85);
    }
    part='Spine2';sheet(0x1e1b30,[[137,22,20,-3],[146,21,19,-3],[154,16.5,15.5,-2]],.88,16,.86,.04);
  }else if(id===6){
    // 6 天穹: Valkyrie aero-flight helmet with swept golden wings & HUD visor
    sheet(plate,[[173,11.2,13.5,-1],[176.5,11.8,14.8,-1.2],[181.5,9.8,12.4,-2.2],[185.5,5.8,7.8,-3.2],[186.8,.6,.8,-3.6]],0,16,.7);
    box(0x164468,0,13.2,169.2,16.8,2.6,6.2,0,0,0,2);
    box(0x5ce6ff,0,14.5,171.2,14.4,.5,.52,0,0,0,.85);
    for(const s of [-1,1]){
      box(plate,s*11.2,-5.2,178.5,1.3,16.5,4.2,.28,.18*s,-.24*s);
      box(0x5ce6ff,s*11.9,-5.8,179.4,.42,13.2,.75,.28,.18*s,-.24*s,.8);
    }
  }else if(id===7){
    // 7 电弧: Wattson insulated hood + glowing blue capacitor ear coils
    sheet(plate,[[155,14.8,15.5,-1.8],[164,13.4,15.8,-1.2],[174,12.2,15.6,-1],[181,10.4,13.4,-2.2],[186,5.8,7.8,-3.5],[187.2,.9,1.2,-4]],.74,18,.84,.025);
    for(const s of [-1,1]){
      ring(dark,s*11.2,1,168.5,4.2,2.4,0,Math.PI/2);
      ring(tone,s*12.3,1,168.5,3.4,1.1,.9,Math.PI/2);
    }
    box(tone,0,14.1,173.4,12.6,.65,.62,0,0,0,.78);
  }else if(id===8){
    // 8 幻象: Mirage holo-visor goggles + headband & dual shoulder/temple emitters
    sheet(dark,[[174,10.8,13.2,-1.2],[177,11.2,14,-1.2],[181,9.2,11.4,-2.2],[184.2,4.8,6.2,-3]],0,14,.74);
    box(plate,0,13.4,173.2,18.2,2.1,2.2);
    for(const s of [-1,1]){
      box(0x5c3d14,s*4.2,13.2,169.0,7.4,1.4,4.1,0,.1*s,0,2);
      ring(tone,s*10.4,5.2,171.5,2.1,.9,.85,Math.PI/2);
    }
  }else{
    // 9 泰坦: Revenant synthetic skull-plate visor, crimson war-crown & cheek fangs
    sheet(dark,[[172,11.5,13.8,-1],[176,12.2,15,-1.2],[181,10.4,12.8,-2.2],[185.5,6.2,8,-3.4],[187,.7,.9,-3.8]],0,16,.66);
    box(plate,0,13.8,174.4,17.4,2.8,3.2,-.12);
    for(const s of [-1,1]){
      box(tone,s*3.9,13.9,168.8,5.8,.9,2.4,0,.12*s,-.16*s,.95);
      box(plate,s*9.4,7.8,165.4,3.4,8.2,9.8,-.08,.24*s,.44*s);
      box(carbon,s*11.2,-5.4,181.2,1.8,14.4,4.4,.22,-.26*s,-.18*s);
    }
  }
  for(const s of [-1,1]){
    const side=s>0?'Right':'Left';
    part=side+'Leg';
    const x=10*s;
    if(id===1||id===4||id===9){
      // Two overlapping shin plates around the hinge of each knee.
      for(const k of [-1,1]){
        box(carbon,x+k*3.31,7.44,40.5,7.13,4.71,24.1,-.06,.01*s,-k*.29);
        box(plate,x+k*2.8,9.8,40,6.01,2.18,19.53,-.05,.015*s,-k*.29);
        for(let j=0;j<3;j++)box(dark,x+k*2.43,11.17,34+j*2.56,4.87,.71,.81,-.05,.05*s,-k*.29);
        box(dark,x+k*3.33,9,53.8,7.67,5.75,12.3,.06,.01,-k*.24);
        box(plate,x+k*2.8,11.6,54.6,6.3,1.94,8.8,.03,.01,-k*.24);
        box(tone,x+k*2.03,13.09,56.1,4.12,.69,1.15,0,-k*.11,-k*.24,.19);
      }
      part=side+'UpLeg';
      box(carbon,s*17.68,.22,81.1,9.16,13.4,22.5,0,.065*s);
      box(plate,s*22.14,.22,80.5,2.23,11.4,16.8,0,.065*s);
      for(let j=0;j<3;j++)box(dark,s*23.24,j*3-3,79.51,1,1.65,10,0,.09*s);
    }else{
      for(const k of [-1,1]){
        box(belt,x+k*3.06,8.62,54.4,6.99,4.1,10.1,.07,.03,-k*.32);
        box(dark,x+k*2.37,10.76,54.3,5.31,2.14,7.3,.12,.02,-k*.32);
        box(tone,x+k*1.81,12.1,55.8,3.73,.82,1.11,0,-k*.11,-k*.32,.14);
      }
      if(id===0){
        box(plate,17*s,-3.3,35.6,4.66,9.1,17.4,0,.016*s);
        box(carbon,17*s,-8.31,34,4.63,2.64,14.5,0,.016*s);
        for(const z of [32,35,38])box(tone,17*s,-9.67,z,3.56,.38,.83);
        box(carbon,19.3*s,-3.3,35.6,1,6.7,13.45);
        for(const z of [32,35,38])box(plate,19.8*s,-3,z,.46,4.6,.64,0,.1);
      }else if(id===3){
        part=side+'UpLeg';
        box(belt,s*18.8,.23,79,7.6,15,16);
        box(plate,s*22.45,.23,79,1.9,14.83,13.1);
        box(0x096b4d,s*23.68,.23,79,.62,8.5,2.18);
        box(0x096b4d,s*23.68,.23,79,.62,2.18,8.5);
      }
    }
  }
  // Preserve authored kit normals. Derive normals for new welded profiles
  // before appending their indices to the single skinned geometry.
  const added=new T.BufferGeometry();
  added.setAttribute('position',new T.Float32BufferAttribute(p,3));added.setIndex(idx);added.computeVertexNormals();
  const count=g.attributes.position.count;
  const values={position:p,normal:added.attributes.normal.array,color:rgb,kitGlow:lum,skinIndex:skin,skinWeight:sw};
  for(const [k,extra] of Object.entries(values)){
    const old=g.attributes[k],arr=new old.array.constructor(old.array.length+extra.length);
    arr.set(old.array);arr.set(extra,old.array.length);
    g.setAttribute(k,new T.BufferAttribute(arr,old.itemSize));
  }
  const oldEnd=g.index.count;
  g.setIndex([...g.index.array,...idx.map(i=>i+count)]);added.dispose();
  const cheap=new T.BufferGeometry();
  for(const [name,a] of Object.entries(g.attributes))cheap.setAttribute(name,a);
  cheap.setIndex([...g.index.array.slice(0,g.userData.distantCount),...g.index.array.slice(oldEnd)]);
  g.userData.low=cheap;
}
export function applyMorphology({body,hero},kit){
  const names=body.skeleton.bones.map(b=>b.name.replace(/^mixamorig:?/,''));
  const links=names.map(n=>n.replace(/^(Left|Right)/,''));
  const side=names.map(n=>n.startsWith('Left')?-1:n.startsWith('Right')?1:0);
  if(!finished.has(body.geometry))fit(body.geometry,links,hero,true,side);
  if(kit?.mesh?.geometry&&!finished.has(kit.mesh.geometry)){
    const g=kit.mesh.geometry;
    equipment(g,Object.fromEntries(names.map((s,i)=>[s,i])),hero);
    fit(g,links,hero,false,side);
  }
}
