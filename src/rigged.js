import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { fitKit } from './kits.js';
import { fitSkin } from './skin.js';
import { applyMorphology } from './morphology.js';

const PI=Math.PI,TAU=PI*2;
const scale=1.035,clamp=(n,a=0,b=1)=>Math.min(Math.max(n,a),b),mix=(a,b,k)=>a+(b-a)*k;
const length=[.89,.755,1.115,1.035,.942,.875,.72,.83,.58,1.07];
const mounts=[.411,.389,.422,.419,.418,.405,.375,.398,.335,.425];
const accents=[0xff8c28,0x36c5ff,0xb97aff,0x3df0a8,0xff5a3c,0x7c6bff,0xffc23d,0x4de1ff,0xff9e44,0xff385c];
const finishes=[0xe8e2d8,0x89a8c4,0x63587d,0xdbeae3,0x9e3b30,0x39335c,0xdba537,0xdbe8f5,0xb87e34,0x7d1e2e];

// The carbine is baked in local metres with the stock at (0,0,0), sight above
// the barrel and muzzle on -Z. All examples share the same two grip sockets.
function receiver(n){
  const ps=[],ns=[],cs=[],indices=[],m=new T.Matrix4(),v=new T.Vector3(),c=new T.Color();
  const accent=accents[n]??accents[0],paint=finishes[n]??finishes[0],black=0x191c21,metal=0x373f48,steel=0x697581,glaze=0x324e59;
  function bake(geo,col,x,y,z,rx,ry,rz){
    m.makeRotationFromEuler(new T.Euler(rx,ry,rz)).setPosition(x,y,z);c.setHex(col);
    const {position:p,normal}=geo.attributes,off=ps.length/3;
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(m);ps.push(v.x,v.y,v.z);
      v.fromBufferAttribute(normal,i).transformDirection(m);ns.push(v.x,v.y,v.z);
      const ao=.92+.08*v.y;cs.push(c.r*ao,c.g*ao,c.b*ao);
    }
    if(geo.index)for(const k of geo.index.array)indices.push(off+k);
    else for(let i=0;i<p.count;i++)indices.push(off+i);
    geo.dispose();
  }
  function box(col,x,y,z,w,h,d,rx=0,ry=0,rz=0,r=0){
    bake(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),col,x,y,z,rx,ry,rz);
  }
  function pipe(col,x,y,z,r,h,a='z',count=9){
    bake(new T.CylinderGeometry(r,r,h,count),col,x,y,z,a==='z'?PI/2:0,0,a==='x'?PI/2:0);
  }
  // Recoil pad, telescoping armature, upper receiver, grip and trigger guard.
  if(n!==8){
    box(black,0,-.028,-.017,.059,.127,.036,.038,0,0,.008);
    box(metal,0,-.023,-.091,.05,.083,.133,.076,0,0,.009);
    box(paint,0,.012,-.095,.053,.025,.127);
    pipe(steel,0,-.005,-.177,.019,.106);
  }
  box(paint,0,.003,-.321,.065,.092,.245,0,0,0,.007);
  box(metal,0,-.025,-.331,.068,.047,.212);
  box(black,0,-.107,-.232,.04,.127,.058,-.25,0,0,.009);
  box(black,0,-.089,-.299,.021,.01,.093);box(black,0,-.067,-.339,.022,.055,.012);
  box(steel,0,-.069,-.283,.009,.037,.008,.17);
  for(const side of [-1,1]){
    box(black,side*.033,.019,-.306,.004,.02,.096);
    box(steel,side*.036,.019,-.279,.006,.014,.038);
    pipe(accent,side*.034,-.025,-.25,.01,.006,'x');
    box(steel,side*.034,-.011,-.39,.004,.009,.045);
    box(metal,side*.034,.009,-.403,.008,.045,.071);
    box(accent,side*.039,.018,-.401,.004,.006,.058);
  }
  if(n===3||n===9){
    box(metal,0,-.13,-.375,.179,.154,.11,0,0,0,.012);
    box(paint,0,-.128,-.375,.184,.107,.116);
    for(const x of [-.064,0,.064])box(black,x,-.132,-.375,.016,.136,.121);
  }else if(n===4){
    pipe(black,0,-.048,-.601,.025,.464);
    for(let i=0;i<4;i++)pipe(accent,.037,-.002,-.26-i*.035,.013,.068,'y',6);
  }else if(n===8){
    // WING-6 Heavy Revolver cylinder
    pipe(steel,0,-.012,-.31,.042,.088,'z',12);
    pipe(accent,0,-.012,-.31,.044,.018,'z',12);
  }else if(n===5){
    // VK-47 Bullpup rear mag
    box(black,0,-.118,-.135,.046,.165,.078,-.12,0,0,.006);
    box(accent,0,-.188,-.142,.048,.018,.08,-.12);
  }else{
    const depth=(n===1||n===6)?.044:.08;
    box(black,0,-.117,-.376,.048,n===6?.215:.172,depth,.14,0,0,.006);
    box(n===7?accent:steel,0,-.193,-.386,.052,.021,depth+.003,.14);
  }
  // Top and side rails, optics, hand stop and barrel assembly.
  box(black,0,.05,-.419,.052,.012,n===8?.28:.446);
  for(let i=0;i<(n===8?7:13);i++)box(metal,0,.061,-.229-i*.031,.056,.009,.017);
  box(black,0,.077,-.292,.054,.035,.087);
  if(n===2){
    pipe(black,0,.106,-.344,.033,.293);
    for(const z of [-.24,-.397])pipe(steel,0,.106,z,.037,.014);
    pipe(metal,0,.106,-.471,.045,.087);
    pipe(glaze,0,.106,-.515,.038,.004);
    pipe(black,0,.147,-.323,.02,.036,'y');
  }else{
    for(const x of [-.034,.034]) box(metal,x,.108,-.292,.009,.054,.054);
    box(metal,0,.135,-.292,.066,.011,.055);
    box(glaze,0,.11,-.302,.062,.05,.009);
    box(accent,0,.111,-.309,.008,.009,.007);
  }
  const end=length[n]??.89,tip=n===8?.46:(n===1||n===6)?.598:.661;
  box(paint,0,.004,-(tip+.423)/2,.064,.081,Math.max(.08,tip-.423),0,0,0,.008);
  if(n===7||n===9){
    for(const side of [-1,1])box(accent,side*.036,.004,-(tip+.43)/2,.008,.024,Math.max(.08,tip-.45));
  }
  if(n!==8)box(black,0,-.075,-(mounts[n]??.41)-.119,.036,.101,.058,-.16);
  pipe(metal,0,.003,-(end+tip)/2,n===4||n===9?.023:n===8?.02:.015,Math.max(.05,end-tip));
  const brake=[.101,.075,.165,.143,.064,.095,.068,.088,.045,.152][n]??.09;
  pipe(black,0,.003,-end+brake/2,.028,brake);
  pipe(accent,0,.003,-end+.81*brake,.029,.015);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(ps,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(ns,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(cs,3));
  geo.setIndex(indices);geo.computeBoundingSphere();return geo;
}
function firearmFinish(){
  const surface=new T.MeshStandardMaterial({vertexColors:true,roughness:.54,metalness:.31});
  surface.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 piece;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npiece=position;');
    shader.fragmentShader='varying vec3 piece;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 h=fract(floor(piece*vec3(520.,410.,472.))*.1031);
      h+=dot(h,h.yzx+33.33);
      float wear=fract((h.x+h.y)*h.z);
      diffuseColor.rgb*=.89+.17*wear;
      diffuseColor.rgb+=step(.963,wear)*vec3(.033);
    `);
  };
  return surface;
}
// Contact at the boot sole and broad ambient occlusion share one unlit quad.
// The two contacts follow their own foot bones so a raised foot casts no mark.
function shadowSurface(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    uniforms:{footL:{value:V()},footR:{value:V()},pose:{value:V()}},
    vertexShader:`varying vec2 p;
      void main(){p=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform vec3 footL,footR,pose;
      float foot(vec3 f){
        vec2 d=(p-f.xz)*vec2(4.9,3.52);
        float a=dot(d,d);
        float heel=1.-smoothstep(.06,.42,a);
        return (.61*heel+.39*pow(max(0.,1.-a),1.43))*clamp(1.-(f.y-.124)*5.7,0.,1.);
      }
      void main(){
        vec2 d=(p-vec2(0.,pose.x))*vec2(1.73,pose.y);
        float ao=pow(max(0.,1.-dot(d,d)),2.)*.46;
        float a=min(.88,ao+foot(footL)+foot(footR))*pose.z;
        gl_FragColor=vec4(.044,.059,.081,a);
      }`
  });
}

function softMap(flare=false){
  const n=64,data=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++){
    const u=i%n/32-1,v=Math.floor(i/n)/32-1,d=Math.hypot(u,v),a=Math.atan2(v,u);
    const flash=clamp(Math.exp(-d*5)+.5*Math.pow(Math.abs(Math.cos(a*5)),9)*Math.pow(clamp(1-d),2));
    const alpha=flare?flash:Math.pow(clamp(1-d*d),3);
    data.set([255,255,255,Math.round(255*alpha)],i*4);
  }
  const map=new T.DataTexture(data,n,n);map.magFilter=T.LinearFilter;map.minFilter=T.LinearFilter;map.needsUpdate=true;return map;
}

// Animation clips drive locomotion. Their arm and finger tracks are removed
// because those joints depend on the exact grip and aim of the selected gun.
function locomotion(animations){
  return ['Idle','Walk','Run'].map(name=>{
    const ac=animations.find(a=>a.name===name);
    return new T.AnimationClip(name,ac.duration,ac.tracks.filter(t=>
       /^mixamorig(?:Hips|(?:Left|Right)(?:UpLeg|Leg|Foot|ToeBase))\.(?:quaternion|position)$/.test(t.name)));
  });
}

// This FK cache uses the model's unscaled actor space. Only 23 joints need
// evaluation for the arm/foot solvers. Three updates world matrices once later.
const V=()=>new T.Vector3(),Q=()=>new T.Quaternion();
const target=Q(),inverse=Q(),rotation=new T.Euler();
const tmp=V(),xAxis=V(),yAxis=V(),zAxis=V(),basis=new T.Matrix4();
const upper=V(),lower=V(),axis=V(),dir=V(),pole=V(),hinge=V(),tmpQ=Q();
function absolute(node,rx=0,ry=0,rz=0,t=1){
  target.setFromEuler(rotation.set(rx,ry,rz,'YXZ')).multiply(node.bind);
  setRotation(node,target,t);
}
function setRotation(node,q,t=1){
  inverse.copy(node.parent.q).invert().multiply(q);
  if(t>=.9999)node.bone.quaternion.copy(inverse);
  else node.bone.quaternion.slerp(inverse,t);
  node.q.multiplyQuaternions(node.parent.q,node.bone.quaternion);
}
function joint(node){
  const {p,q}=node.parent;
  node.p.copy(node.bone.position).multiplyScalar(.01).applyQuaternion(q).add(p);
  node.q.multiplyQuaternions(q,node.bone.quaternion);return node;
}
function boneBasis(node,x,y,t){
  zAxis.crossVectors(x,y).normalize();
  xAxis.crossVectors(y,zAxis).normalize();
  tmpQ.setFromRotationMatrix(basis.makeBasis(xAxis,y,zAxis));
  setRotation(node,tmpQ,t);
}
function solve(a,b,c,to,ex,ey,ez,side,t,handQ){
  const la=b.bone.position.length()*.01,lb=c.bone.position.length()*.01;
  dir.subVectors(to,a.p);
  const dist=clamp(dir.length(),.042,la+lb-.002);
  dir.normalize();
  const d=(dist*dist+la*la-lb*lb)/(2*dist);
  pole.set(ex,ey,ez);
  pole.addScaledVector(dir,-dir.dot(pole)).normalize();
  hinge.copy(a.p).addScaledVector(dir,d).addScaledVector(pole,Math.sqrt(Math.max(0,la*la-d*d)));
  upper.subVectors(hinge,a.p).normalize();
  lower.subVectors(to,hinge).normalize();
  axis.crossVectors(upper,lower).normalize().multiplyScalar(side);
  boneBasis(a,axis,upper,t);joint(b);
  if(handQ){
    // Distribute forearm twist so the wrist does not have to rotate on its own.
    tmp.set(1,0,0).applyQuaternion(handQ);
    axis.lerp(tmp,.48).normalize();
  }
  boneBasis(b,axis,lower,t);joint(c);
  if(handQ)setRotation(c,handQ,t);
}
function articulateFingers(bones){
  for(const side of ['Right','Left'])for(const digit of ['Index','Middle','Ring','Pinky','Thumb']){
    for(let i=1;i<=3;i++){
      const b=bones[side+'Hand'+digit+i];if(!b)continue;
      const right=side==='Right';
      if(digit==='Thumb'){
        b.rotateY((right?1:-1)*.18);b.rotateZ(-.21);
      }else{
        const angle=right&&digit==='Index'?[0,.09,.61,.53][i]:[0,.29,1.24,1.12][i];
        b.rotateZ(angle);
      }
    }
  }
}
function skeleton(model,bones){
  const parent=bones.Hips.parent,ref={p:parent.getWorldPosition(V()),q:parent.getWorldQuaternion(Q())};
  const rig={};
  for(const [k,b] of Object.entries(bones)){
    const p=rig[b.parent.name.replace(/^mixamorig:?/,'')]||ref;
    rig[k]={parent:p,bone:b,bind:b.getWorldQuaternion(Q()),p:V(),q:Q()};
  }
  articulateFingers(bones);return rig;
}
function gripQ(sign){
  // Palms touch the two opposite sides of the receiver. Local +Y follows the
  // middle finger; +X points out of the back of the glove.
  const arm=sign===1;
  yAxis.set(-sign*.14,arm?.21:.084,-1).normalize();
  xAxis.set(sign,arm?.17:-.32,0);
  zAxis.crossVectors(xAxis,yAxis).normalize();
  xAxis.crossVectors(yAxis,zAxis).normalize();
  return Q().setFromRotationMatrix(basis.makeBasis(xAxis,yAxis,zAxis));
}
const rightGrip=gripQ(1),leftGrip=gripQ(-1),handQ=Q(),wrist=V(),ankle=V();
// Individual ready stances for the selection camera. Real-time aiming always
// follows the player's sight so opposing players can read their facing.
const ready=[
  // hip lift, spread, stagger, twist, waist pitch, rifle pitch/yaw, gaze
  [3.4,.198,.124,-.32,-.12,-.43,.22,.32],
  [2.1,.249,.095,-.23,-.08,-.22,.36,.43],
  [4.7,.159,.165,-.41,-.11,-.76,.24,.18],
  [4.6,.168,.113,-.19,-.07,-.53,.42,.48],
  [1.5,.231,.161,-.37,-.18,-.34,.17,.24],
  [4.1,.175,.148,-.38,-.13,-.52,.28,.25],
  [5.2,.188,.132,-.29,-.09,-.38,.31,.36],
  [3.9,.182,.118,-.24,-.08,-.46,.35,.41],
  [4.4,.205,.152,-.35,-.10,-.62,.19,.29],
  [1.8,.245,.142,-.31,-.15,-.28,.26,.34]
];
function shieldShellMaterial(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{uColor:{value:new T.Color(0x36c5ff)},uTime:{value:0},uPower:{value:0}},
    vertexShader:`varying vec3 vN,vP,vV;
      void main(){
        vP=position;vN=normalize(normalMatrix*normal);
        vec4 mv=modelViewMatrix*vec4(position,1.);
        vV=normalize(-mv.xyz);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`varying vec3 vN,vP,vV;uniform vec3 uColor;uniform float uTime,uPower;
      void main(){
        float fres=pow(1.-abs(dot(vN,vV)),2.2);
        float hex=abs(sin(vP.x*18.+uTime*2.)*cos(vP.y*16.-uTime*3.)*cos(vP.z*18.));
        float grid=smoothstep(.42,.62,hex);
        float wave=.5+.5*sin(vP.y*11.-uTime*7.);
        float a=uPower*(fres*.68+grid*.22+wave*.12)*(1.-smoothstep(.72,.98,abs(vP.y)));
        gl_FragColor=vec4(uColor*(1.15+grid*.55),clamp(a,0.,.82));
      }`
  });
}
function pose(a,u,dt){
  const {root,mixer,actions,gun,rig:r,pairs,shadow,fire,aura}=a;
  const preview=u.id==='soldier';
  const stance=ready[a.hero]||ready[0];
  const live=u.hp>0,first=!a.ready,fast=first?1:1-Math.exp(-dt*21),ease=first?1:1-Math.exp(-dt*13);
  if(u.hp<a.hp||(u.shield??0)<(a.shield??0))a.impact=1;
  a.shield=u.shield??0;
  if(live&&(a.hp<=0||u.life!==a.life)){
    a.down=a.air=a.hit=a.impact=a.slide=a.strafe=a.motion=a.run=a.kick=a.muzzle=0;a.reverse=1
  }
  const vertical=(u.y-root.position.y)/Math.max(.002,dt);
  a.air=mix(a.air,!first&&live&&Math.abs(vertical)>2.6&&Math.abs(vertical)<30?1:0,ease);
  a.down=live?0:first?1:Math.min(1,a.down+dt*1.71);
  a.life=u.life;a.hp=u.hp;a.age+=dt;
  a.hit=mix(a.hit,a.impact,1-Math.exp(-dt*35));a.impact=Math.max(0,a.impact-dt*5);
  const death=a.down*a.down*(3-2*a.down),up=1-death;
  a.slide=mix(a.slide,live&&u.slide?1:0,fast);
  const slide=a.slide*up,air=a.air*up*(1-slide);
  const yaw=u.yaw||0;
  const speed=clamp(u.speed||0,0,10);
  const dx=u.x-root.position.x,dz=u.z-root.position.z;
  if(!first&&speed>1&&(Math.abs(dx)+Math.abs(dz))>.001){
    const fwd=dx*Math.sin(yaw)-dz*Math.cos(yaw);
    a.reverse=fwd<-.2*Math.hypot(dx,dz)?-1:1;
    a.strafe=mix(a.strafe,clamp((dx*Math.cos(yaw)+dz*Math.sin(yaw))/Math.hypot(dx,dz),-1,1)*a.reverse,ease);
  }else if(speed<1){a.strafe*=1-ease;a.reverse=1}
  a.motion=mix(a.motion,clamp(speed/.95)*up*(1-slide),ease);
  a.run=mix(a.run,clamp((speed-2.1)/2.1),ease);
  root.position.set(u.x,u.y,u.z);
  root.rotation.y=-yaw;
  const run=a.motion*a.run,walk=a.motion*(1-a.run);
  actions[0].setEffectiveWeight(1-a.motion);
  actions[1].setEffectiveWeight(walk).setEffectiveTimeScale(a.reverse*clamp(speed/1.6,.72,1.68));
  actions[2].setEffectiveWeight(run).setEffectiveTimeScale(a.reverse*clamp(speed/4.52,.79,1.69));
  mixer.update(dt);
  a.cool-=dt;a.muzzle=Math.max(0,a.muzzle-dt);a.kick=Math.max(0,a.kick-dt*10);
  if(live&&u.shoot&&a.cool<=0){a.cool=.097;a.muzzle=.05;a.kick=1}
  const kick=a.kick*a.kick;
  const aim=clamp(u.pitch||0,-1.22,1.27)*up;
  const stride=Math.sin(actions[2].time*TAU/.7)*run;
  const breath=Math.sin(a.age*3.07)*.006;
  const hip=r.Hips,hipBone=hip.bone;
  a.hipPose.copy(hipBone.position);a.hipRotation.copy(hipBone.quaternion);
  for(const pair of pairs){
    pair.legClip[0].copy(pair.hip.bone.quaternion);
    pair.legClip[1].copy(pair.knee.bone.quaternion);
    pair.legClip[2].copy(pair.foot.bone.quaternion);
  }
  if(slide>.001||death>.001)hipBone.position.z=mix(mix(hipBone.position.z,18,a.slide),20,death);
  if(preview)hipBone.position.z+=stance[0]-.87;
  else hipBone.position.z-=1.87*up*(1-slide)*(1-a.motion);
  if(Math.abs(a.strafe)>.001)hipBone.rotateY(-a.strafe*.83);
  joint(hip);
  const idle=clamp(1-a.motion)*(1-slide)*(1-death)*(1-air);
  const custom=clamp(slide+death+air*.87+idle*(preview?1:.64));
  if(custom>.001)absolute(hip,.23*slide+.67*death,-.13,.15*death,custom);
  const tilt=preview?stance[4]+breath:-.28-.116*run+.36*aim+.17*a.hit+.65*slide+1.71*death;
  const twist=preview?stance[3]+.032*Math.sin(a.age*1.43):-.516+.087*stride-.04*slide;
  const lean=-.02+.084*a.hit-.059*a.strafe+.144*death;
  absolute(joint(r.Spine),tilt*.69,twist*.93,lean);
  absolute(joint(r.Spine1),tilt*.92,twist,lean);
  absolute(joint(r.Spine2),tilt,twist,lean);
  absolute(joint(r.Neck),tilt*.81+.23*aim,-.105,-.164+lean);
  absolute(joint(r.Head),preview?-.096+.019*Math.sin(a.age*1.81):aim*.86-.078+.02*kick+1.481*death,
    preview?stance[7]+.071*Math.sin(a.age*.91):.02,preview?-.018:-.161+lean);
  const cp=r.Spine2.p;
  gun.quaternion.setFromEuler(rotation.set(aim-.014+.061*kick+.051*a.hit+.1*death+breath,.011+.024*stride-.5*death,-.023+lean-.142*slide+.61*death,'YXZ'));
  gun.position.set(cp.x+.107,cp.y+.121-.029*run+.021*slide-.017*death,cp.z-.063+.032*kick+.09*death);
  if(preview){
    gun.position.set(cp.x+.128,cp.y+.103+breath,cp.z-.094);
    gun.quaternion.setFromEuler(rotation.set(stance[5]+breath*2,stance[6]+.037*Math.sin(a.age*1.17),-.059,'YXZ'));
  }
  fire.visible=live&&a.muzzle>0;
  if(fire.visible)fire.scale.setScalar((.35+.21*kick)*(a.hero===4?1.44:1));
  if(aura){
    const shielded=live&&(u.guard>0||u.ultOn>0||(u.inv>0&&u.hero===5)||(a.hit>.15&&(u.shield??0)>0));
    aura.visible=!!shielded;
    if(shielded){
      const uni=aura.material.uniforms;
      uni.uTime.value=a.age;
      uni.uPower.value=u.ultOn>0?.85:u.guard>0?.78:u.inv>0?.72:a.hit*.65;
      const tierCol=[0xd8e8f8,0x36c5ff,0xb97aff,0xff385c][Math.min(3,u.evoTier|0)]||0x36c5ff;
      uni.uColor.value.setHex(u.ultOn>0?accents[a.hero]:u.inv>0&&u.hero===5?0x7c6bff:u.guard>0?0x36c5ff:tierCol);
      aura.position.y=slide>.3?.62:.96;
      aura.scale.set(.56,slide>.3?.58:.94,.52);
    }
  }
  shadow.material.uniforms.pose.value.set(-.13*slide+.16*death,1.53-.49*slide-.6*death,clamp(1-1.45*air));
  shadow.visible=air<.68;
  for(const part of pairs){
    const {sign,shoulder,arm,fore,hand}=part,right=sign===1;
    joint(shoulder);joint(arm);
    wrist.set(right?.052:-.051,right?-.128:-.092,right?-.098:-(mounts[a.hero]??.41)).applyQuaternion(gun.quaternion).add(gun.position);
    handQ.multiplyQuaternions(gun.quaternion,right?rightGrip:leftGrip);
    solve(arm,fore,hand,wrist,right?.83:-.42,-1,.41,sign,1,handQ);
    if(custom>.001){
      joint(part.hip);
      ankle.set(sign*(.143+.088*death),.126+air*(right?.15:.44),mix(right?-.744:-.472,-.73,death)+air*(right?1.024:.116));
      ankle.x=mix(ankle.x,sign*((preview?stance[1]:.193)+breath*.34),idle);
      ankle.z=mix(ankle.z,sign*(preview?stance[2]:.215),idle);
      solve(part.hip,part.knee,part.foot,ankle,sign*(.15+.11*idle),.73,-1,1,custom,null);
      absolute(part.foot,.983*slide+.93*death-.57*air,-sign*.17,.33*death*sign,custom);
    }else{joint(part.hip);joint(part.knee);joint(part.foot)}
    shadow.material.uniforms[right?'footR':'footL'].value.set(0,.052,0).applyQuaternion(part.foot.q).add(part.foot.p);
  }
  a.ready=true;
}
function restore(a){
  if(!a.ready)return;
  a.rig.Hips.bone.position.copy(a.hipPose);a.rig.Hips.bone.quaternion.copy(a.hipRotation);
  for(const p of a.pairs){
    p.hip.bone.quaternion.copy(p.legClip[0]);
    p.knee.bone.quaternion.copy(p.legClip[1]);
    p.foot.bone.quaternion.copy(p.legClip[2]);
  }
}

export async function createSquad(scene,bytes){
  const gltf=await new GLTFLoader().parseAsync(bytes,'');
  const src=gltf.scene,clips=locomotion(gltf.animations);
  const muzzleMap=softMap(true);
  const contactGeom=new T.PlaneGeometry(1.72,2.76);
  const shieldGeom=new T.SphereGeometry(1,16,12);
  const flareMat=new T.SpriteMaterial({map:muzzleMap,color:0xffda84,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  const gunMtl=firearmFinish();
  const guns=Array.from({length:10},(_,i)=>receiver(i)),unitsById=new Map();
  let frame=0;
  function assemble(hero,ally,slot){
    const root=new T.Group(),model=clone(src),bones={},skinned=[],clonedMaterials=[];
    let body,visor;
    model.updateMatrixWorld(true);
    model.traverse(o=>{
      if(o.isBone)bones[o.name.replace(/^mixamorig:?/,'')]=o;
      if(o.isSkinnedMesh){
        if(o.name.toLowerCase().includes('visor'))visor=o;
        else body=o;
        o.material=o.material.clone();clonedMaterials.push(o.material);skinned.push(o);
      }
    });
    const spec={model,bones,body,visor,hero,ally,scale};
    const skin=fitSkin(spec),kit=fitKit(spec);
    applyMorphology(spec,kit);
    const loadout=kit?.mesh,full=loadout?.geometry;
    const rig=skeleton(model,bones);
    model.traverse(o=>{
      if(o.isSkinnedMesh){
        o.frustumCulled=true;o.receiveShadow=true;o.castShadow=true;
        o.boundingSphere=new T.Sphere(new T.Vector3(0,0,91),150);
      }
    });
    const pairs=['Left','Right'].map((name,i)=>({
      sign:i?1:-1,shoulder:rig[name+'Shoulder'],arm:rig[name+'Arm'],fore:rig[name+'ForeArm'],hand:rig[name+'Hand'],
      hip:rig[name+'UpLeg'],knee:rig[name+'Leg'],foot:rig[name+'Foot'],legClip:[Q(),Q(),Q()]
    }));
    const gun=new T.Mesh(guns[hero]||guns[0],gunMtl),fire=new T.Sprite(flareMat);
    const shadow=new T.Mesh(contactGeom,shadowSurface());
    const aura=new T.Mesh(shieldGeom,shieldShellMaterial());
    aura.visible=false;aura.raycast=()=>{};aura.renderOrder=3;
    shadow.rotation.x=-PI/2;shadow.position.y=.018;shadow.renderOrder=1;
    gun.receiveShadow=true;gun.castShadow=true;
    fire.position.set(0,.002,-(length[hero]??.89)-.076);fire.visible=false;gun.add(fire);
    root.add(model,gun,shadow,aura);root.scale.setScalar(scale);
    root.name='Vanguard operative '+hero;scene.add(root);
    const mixer=new T.AnimationMixer(model);
    const actions=clips.map(c=>{const anim=mixer.clipAction(c);anim.time=(slot*.3187%1)*c.duration;return anim.play()});
    function dispose(){
      root.removeFromParent();mixer.stopAllAction();mixer.uncacheRoot(model);
      kit?.dispose?.();skin?.dispose?.();shadow.material.dispose();aura.material.dispose();
      for(const mat of clonedMaterials)mat.dispose();
      for(const m of skinned)m.skeleton.dispose();
    }
    return {root,rig,pairs,actions,mixer,hero,ally,gun,fire,shadow,aura,dispose,loadout,full,
      hipPose:V(),hipRotation:Q(),ready:false,hit:0,impact:0,hp:0,shield:0,down:0,slide:0,motion:0,run:0,air:0,
      kick:0,muzzle:0,cool:0,age:slot*.544,reverse:1,strafe:0};
  }
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),sphere=new T.Sphere(V(),1.86);
  function update(units,dt,localTeam,camera=null,dynamic=true){
    frame++;
    dt=clamp(Number.isFinite(dt)?dt:1/60,0,.12);
    if(camera?.isCamera)frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const u of units){
      if(!u||!Number.isFinite(u.x+u.y+u.z))continue;
      let a=unitsById.get(u.id);
      const hero=clamp(u.hero|0,0,9),ally=u.team===localTeam;
      if(!a||a.hero!==hero||a.ally!==ally){
        a?.dispose();a=assemble(hero,ally,unitsById.size);
        unitsById.set(u.id,a);
      }
      if(a.dynamic!==dynamic){
        a.dynamic=dynamic;a.root.traverse(o=>{if(o.isSkinnedMesh||o===a.gun)o.castShadow=dynamic})
      }
      a.frame=frame;
      if(u.standby||(u.hp<=0&&u.wait<.72)){a.root.visible=false;continue}
      if(camera?.isCamera&&a.ready){
        sphere.center.set(u.x,u.y+.87,u.z);
        a.root.visible=frustum.intersectsSphere(sphere);
        if(!a.root.visible){
          a.root.position.set(u.x,u.y,u.z);
          a.down=u.hp<=0?Math.min(1,a.down+dt*1.71):0;
          a.kick=0;a.muzzle=0;
          continue;
        }
      }else a.root.visible=true;
      if(a.full?.userData.low){
        const distant=camera?.isCamera&&a.root.position.distanceToSquared(camera.position)>(a.loadout.geometry===a.full?18*18:16*16);
        a.loadout.geometry=distant?a.full.userData.low:a.full;
      }
      restore(a);pose(a,u,dt);
    }
    for(const [k,a] of unitsById)if(a.frame!==frame){a.dispose();unitsById.delete(k)}
  }
  function dispose(){
    for(const a of unitsById.values())a.dispose();unitsById.clear();
    for(const g of [contactGeom,shieldGeom,muzzleMap,flareMat,gunMtl,...guns])g.dispose();
    const unique=new Set();
    src.traverse(o=>{
      if(o.isMesh){
        unique.add(o.geometry);unique.add(o.material);
        if(o.skeleton)unique.add(o.skeleton);
        for(const v of Object.values(o.material))if(v?.isTexture)unique.add(v);
      }
    });
    for(const v of unique){if(v?.isTexture)v.image?.close?.();v?.dispose?.()}
  }
  return {update,dispose};
}
