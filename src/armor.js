import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from 'three';
import {rollingStock} from './rolling.js';

// Extra display geometry lives on the train shells, outside each doorway and
// below the traversal surface. Nothing is put into the movement or shot index.
const iron=0x272e36,coal=0x151e28,ironBlue=0x364451,steel=0x78858d,edge=0xa1a4a1,
  yellow=0xffb534,copper=0x985929,rust=0x633f2d;
const both=[-1,1], PI=Math.PI;
function batch(){
  const pos=[],normal=[],color=[],uv=[],ix=[];
  const v=new T.Vector3(),u=new T.Vector3(),n=new T.Vector3(),shade=new T.Color();
  let serial=0;
  function face(path,c){
    u.set(path[1][0]-path[0][0],path[1][1]-path[0][1],path[1][2]-path[0][2]);
    v.set(path[2][0]-path[0][0],path[2][1]-path[0][1],path[2][2]-path[0][2]);
    n.crossVectors(u,v).normalize();
    shade.setHex(c).multiplyScalar(.965+.055*Math.sin(++serial*7.17));
    const id=pos.length/3;
    for(const [x,y,z] of path){
      pos.push(x,y,z);normal.push(n.x,n.y,n.z);color.push(shade.r,shade.g,shade.b);
      uv.push(Math.abs(n.x)>.6?z:x,Math.abs(n.y)>.6?z:y);
    }
    for(let i=1;i+1<path.length;i++)ix.push(id,id+i,id+i+1);
  }
  // Extrude a counterclockwise polyline. Back faces pressed against the
  // existing side shell are deliberately left out. A bevel picks up skylight.
  function panel(path,z,thickness,paint,side=iron,tilt=0){
    const mid=path.reduce((v,p)=>v+p[1],0)/path.length;
    const outside=path.map(([x,y])=>[x,y,z+thickness+(mid-y)*tilt]);
    const back=path.map(([x,y])=>[x,y,z]);
    face(outside,paint);
    for(let i=0;i<path.length;i++){
      const j=(i+1)%path.length;
      face([back[i],back[j],outside[j],outside[i]],i===2?steel:side);
    }
  }
  function box(x,y,z,w,h,d,c,s=iron){
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2;
    panel([[l,b],[r,b],[r,t],[l,t]],z,d,c,s);
  }
  function rod(x1,y1,x2,y2,z,d,t,c,s=iron){
    const k=d*.5/Math.hypot(x2-x1,y2-y1),dx=(x2-x1)*k,dy=(y2-y1)*k;
    panel([[x1+dy,y1-dx],[x2+dy,y2-dx],[x2-dy,y2+dx],[x1-dy,y1+dx]],z,t,c,s);
  }
  function round(x,y,z,r,d,c,side=iron,sides=12){
    const p=[];
    for(let i=0;i<sides;i++){
      const a=i*PI*2/sides;p.push([x+r*Math.cos(a),y+r*Math.sin(a)]);
    }
    if(d>.01)panel(p,z,d,c,side);else face(p.map(([x,y])=>[x,y,z+d]),c);
  }
  function geometry(){
    const g=new T.BufferGeometry();
    for(const [name,values,size] of [['position',pos,3],['normal',normal,3],['color',color,3],['uv',uv,2]])
      g.setAttribute(name,new T.Float32BufferAttribute(values,size));
    g.setIndex(ix);return g;
  }
  return {box,rod,round,panel,face,geometry};
}
function bogie(){
  const {panel,box,round,rod,geometry}=batch();
  // Each bogie is a paired wheelset with worn wear ring, hub, swing arm,
  // hydraulic rams and a laminated leaf spring pack in a steel casting.
  panel([[-2.61,-1.63],[-2.08,-2.31],[2.08,-2.31],[2.61,-1.63],[2.61,-.41],[-2.61,-.41]],.03,.14,coal);
  box(0,-.68,.18,5.97,.33,.18,ironBlue);
  box(0,-.53,.34,5.98,.065,.05,steel);
  box(0,-1.39,.18,3.7,.46,.22,ironBlue);
  for(const sign of both){
    const x=1.54*sign;
    round(x,-2.11,.14,.82,.32,steel,iron,16);
    round(x,-2.11,.468,.741,.036,0x212933,iron,16);
    round(x,-2.11,.51,.59,0,0x424d55,iron,12);
    round(x,-2.11,.516,.49,0,0x252e32,iron,12);
    // Recessed brake shoe, hub, two heavy axle clamps.
    round(x,-2.11,.52,.295,.12,steel,ironBlue,10);
    round(x,-2.11,.645,.224,.045,iron,coal,8);
    round(x,-2.11,.692,.136,.02,0x8a877b,steel,6);
    for(let i=0;i<6;i++)round(x+.40*Math.cos(PI*i/3),-2.11+.40*Math.sin(PI*i/3),.525,.041,0,0x11161e,coal,6);
    const ramp=2.18*sign;
    rod(ramp,-.89,1.66*sign,-1.95,.535,.22,.11,0x3b4a58);
    rod(ramp,-.89,1.87*sign,-1.56,.65,.087,.036,edge);
    box(ramp,-.88,.43,.51,.25,.27,ironBlue);
    round(ramp,-.88,.707,.087,0,edge,steel,6);
    box(.56*sign,-1.03,.41,.26,.56,.13,coal);
    for(let k=0;k<5;k++)box(.56*sign,-.82-.09*k,.54,.28,.051,.046,k%2?0x737f88:0x52616b);
    for(let k=0;k<3;k++)rod(.014,-1.61-k*.079,sign*(1.22-k*.14),-1.35-k*.079,.56,.066,.07,k===0?steel:ironBlue);
    box(sign*1.23,-1.32,.51,.16,.25,.146,rust);
  }
  box(0,-1.64,.44,.37,.54,.29,iron);
  box(0,-1.62,.735,.3,.21,.01,steel);
  round(0,-1.62,.75,.068,0,coal,steel,6);
  return geometry();
}
function carriage(){
  const {panel,box,round,rod,geometry}=batch();
  // Brake reservoir, coupler, service cabling and side access panel.
  box(0,-.286,.035,24.72,.36,.17,0x262f39);
  box(0,-.076,.16,24.72,.086,.057,steel);
  box(0,-1.88,.053,8.52,1.08,.16,iron);
  for(const s of both){
    box(s*2.13,-1.88,.21,4.16,.87,.043,0x414d58);
    box(s*2.13,-1.88,.27,2.96,.52,.035,coal);
    for(let n=0;n<5;n++)box(s*2.13,-1.66-.093*n,.31,2.92,.05,.044,0x5a646c);
    box(s*11.8,-1.43,.056,.97,1.74,.32,0x121a22);
    for(let n=0;n<5;n++)box(s*11.8,-.79-.282*n,.38,.78,.11,.13,ironBlue);
    rod(4.08*s,-1.15,3.69*s,-.65,.16,.1,.076,steel);
    rod(4.15*s,-1.28,3.81*s,-.82,.18,.055,.092,copper);
    box(s*4.17,-1.19,.25,.13,.4,.065,coal);
    box(s*9.1,-.315,.21,2.56,.23,.018,coal);
    for(let j=-2;j<=2;j++)rod(s*9.1+j*.447-.112,-.43,s*9.1+j*.447+.112,-.20,.235,.18,.018,yellow);
    box(s*6,-.29,.228,.86,.15,.032,0xe2c36a);
    for(const h of [-1.54,-2.17])round(3.94*s,h,.273,.055,0,steel,coal,6);
  }
  for(let i=0;i<3;i++){
    box(0,-.61-.215*i,.081,7.4,.144,.12,[ironBlue,copper,0x272d36][i]);
    box(0,-.563-.215*i,.21,7.4,.027,.028,[steel,0xcc875e,ironBlue][i]);
  }
  for(let j=-1;j<=1;j++)box(j*3.43,-.82,.245,.16,.85,.06,steel);
  return geometry();
}
function wallPiece(length,paint,tint){
  const {panel,box,round,rod,geometry}=batch(),h=length*.5;
  // Preserve a central gap around the painted unit number and an open
  // inspection window around the existing ventilation and warning decals.
  box(0,3.39,.028,length-.2,.29,.06,coal);
  box(0,3.57,.037,length-.17,.053,.114,steel);
  box(0,.41,.021,length-.26,.21,.09,0x292e34);
  for(const k of both){
    const end=k*(h-.184);
    box(end,1.94,.02,.205,3.06,.118,iron);
    box(end,2.27,.14,.078,1.64,.018,steel);
    box(end,1.12,.14,.087,.43,.03,yellow);
    const inner=1.164,outer=h-.36,w=outer-inner;
    const xmin=k<0?-outer:inner,xmax=k<0?-inner:outer;
    if(w<=.36)continue;
    const cap=Math.min(.34,w*.24);
    const high=k<0?2.031:3.18,lo=k<0?.56:1.17;
    // Face of the shell slopes back towards the roof. The side edge is a dark
    // seam and each upper lip has a brighter exposed steel return.
    panel([[xmin,lo+cap],[xmin+cap,lo],[xmax-.10,lo],[xmax,lo+.10],
      [xmax,high-cap],[xmax-cap,high],[xmin+.09,high],[xmin,high-.09]],.017,.145,paint,coal,.064);
    rod(xmin+.14,high-.04,xmax-cap-.02,high-.04,.108,.027,.021,tint);
    if(w>1.2){
      const at=k*(inner+.32);
      box(at,1.64,.095,.25,.84,.137,0x242c34);
      for(const s of both){
        const y=1.64+s*.218;
        box(at,y,.24,.226,.188,.036,steel);
        round(at,y,.279,.046,0,iron,coal,6);
      }
      box(at,1.64,.23,.139,.31,.083,0x455160,coal);
      for(const x of [xmin+.32,xmax-.32]){
        for(const y of [high-.21,lo+.22]){
          const z=.167+((high+lo)*.5-y)*.064;
          round(x,y,z,.062,0,0x252c34,coal,6);
          round(x,y,z+.006,.033,0,0xc4c3b6,coal,6);
        }
      }
    }
    if(w>3){
      const at=k*(outer-.49);
      box(at,2.93,.11,.65,.223,.034,coal);
      for(let j=-1;j<=1;j++)rod(at+j*.184-.056,2.85,at+j*.184+.056,3.006,.166,.091,.016,yellow);
    }
  }
  for(let j=-1;j<=1;j++){
    box(j*1.05,3.4,.09,.85,.117,.065,ironBlue);
    box(j*1.05,3.43,.156,.7,.046,.018,j===0?0xf8c872:steel);
  }
  return geometry();
}
function railBed(sign){
  const {box,geometry}=batch();
  // Extend the cross-ties' existing bridge beam to the outboard wheel line.
  // Only continuous stringers belong to this frame. Ties move with the bridge.
  box(0,-3.46,-3.08,720,.68,3.66,ironBlue);
  box(0,-3.73,.58,720,.08,.055,steel);
  box(0,-3.225,.58,720,.105,.074,iron);
  box(0,-3.08,-.09,720,.105,.59,coal);
  box(0,-2.997,.07,720,.125,.43,steel);
  box(0,-2.966,.5,720,.046,.038,edge);
  const g=geometry();
  if(sign<0)g.rotateY(PI);
  return g.translate(108,0,29-sign*6.95);
}
function weather(){
  const n=256,data=new Uint8Array(n*n*4);
  let seed=721;
  function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  for(let i=0;i<n*n*4;i+=4){
    const val=179+rnd()*75;data.set([val,val,val,255],i);
  }
  for(let k=0;k<600;k++){
    const x=Math.floor(rnd()*n),y=Math.floor(rnd()*n),len=3+rnd()*35;
    for(let j=0;j<len;j++){
      const i=4*(((y+j)%n)*n+x),v=data[i]*(.52+.48*j/len);
      data.set([v,v*.96,v*.91,255],i);
    }
  }
  const t=new T.DataTexture(data,n,n,T.RGBAFormat);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(.58,.58);
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;
  return t;
}
export function armor(scene,map){
  if(map.id!==4)return;
  rollingStock(scene,map);
  const mat=new T.MeshPhongMaterial({map:weather(),vertexColors:true,specular:0x464440,shininess:20});
  function add(mesh){
    mesh.receiveShadow=true;mesh.raycast=()=>{};scene.add(mesh);
  }
  const frame=new T.InstancedMesh(carriage(),mat,16),wheels=new T.InstancedMesh(bogie(),mat,32),mx=new T.Matrix4();
  let a=0,b=0;
  for(const side of both)for(let i=0;i<8;i++){
    const z=29-side*6.95,x=20.5+i*25;
    mx.makeRotationY(side>0?0:PI);
    frame.setMatrixAt(a++,mx.setPosition(x,0,z));
    for(const s of both)wheels.setMatrixAt(b++,mx.setPosition(x+s*7.44,0,z));
  }
  add(frame);add(wheels);
  const pieces=both.map(railBed);
  for(const wall of map.boxes){
    if(wall.kind!=='wall'||wall.w<4.5||wall.d>.55||wall.h<3.4)continue;
    const red=wall.z<29,s=Math.sign(wall.z-(red?15:43));
    const g=wallPiece(wall.w,red?0xab4133:0x365e81,red?0xe78b70:0x93adc9);
    if(s<0){
      g.scale(1,1,-1);
      const a=g.index.array;
      for(let i=0;i<a.length;i+=3){const j=a[i];a[i]=a[i+1];a[i+1]=j}
    }
    pieces.push(g.translate(wall.x,0,wall.z+s*wall.d*.5));
  }
  if(pieces.length)add(new T.Mesh(mergeGeometries(pieces,false),mat));
  for(const g of pieces)g.dispose();
}

