import * as T from 'three';
import {materialAtlas} from './skin.js';

// Additional hard-surface shells rigged to the same inverse bind pose as the
// Vanguard body. Build each role once in centimetres looking at its chest.
const cache=new Map(),V=T.Vector3,PI=Math.PI;
const graphite=0x232933,web=0x383b3a,rubber=0x13191f,iron=0x525e66,steel=0xa4afb3,white=0xe0e4dc,brass=0xeeb355;
const hues=[0xff8c28,0x36c5ff,0xb97aff,0x3df0a8,0xff5a3c,0x7c6bff,0xffc23d,0x4de1ff,0xff9e44,0xff385c];
const armour=[0xebe6dd,0x3b6a96,0x3d3552,0xe2f0ea,0x3b3233,0x27243b,0xe3ac39,0xe6f0fa,0xc28336,0x2b2025];
const hardshell=[0x2c323b,0x21354a,0x1e1c2b,0x243b34,0x261e1f,0x151422,0x1d2e42,0x21364f,0x26211e,0x181115];
function make(body,bones,id,ally){
  const tone=hues[id]??hues[0],shell=armour[id]??armour[0],dark=hardshell[id]??hardshell[0],iff=ally?0x2cf2ff:0xff442b;
  const textile=[0x343b46,0x2b3b4b,0x252333,0x2c423b,0x2f2829,0x1c1b2b,0x263547,0x2b3f57,0x302925,0x221a1e][id]??0x343b46;
  const edging=[0xff9d3b,0xd6e8f5,0xa88beb,0x8cf7d0,0xff7b54,0x64f4ff,0xffe082,0x8cf4ff,0xffcf70,0xff4d6d][id]??0xd7c6ad,latch=0xff9636;
  const names=Object.fromEntries(body.skeleton.bones.map((b,i)=>[b.name.replace(/^mixamorig:?/,''),i]));
  const positions=[],normals=[],colors=[],weights=[],indices=[],skin=[],glow=[];
  const p=new V(),n=new V(),c=new T.Color(),q=new T.Quaternion(),yAxis=new V(0,1,0);
  let binding='Spine2';
  function piece(g,tint,x,y,z,ax=0,ay=0,az=0,led=0){
    const at=g.attributes.position,na=g.attributes.normal,offset=positions.length/3;
    c.setHex(tint);
    if(ax instanceof T.Quaternion)q.copy(ax);
    else q.setFromEuler(new T.Euler(ax,ay,az,'YXZ'));
    const joint=names[binding]??0;
    for(let j=0;j<at.count;j++){
      p.fromBufferAttribute(at,j).applyQuaternion(q);n.fromBufferAttribute(na,j).applyQuaternion(q);
      // Convert to raw model frame: +Z up, +Y front, X toward right arm.
      positions.push(-p.x-x,p.z+z,p.y+y);normals.push(-n.x,n.z,n.y);
      const k=.9+.095*n.y+.038*Math.sin(j*1.48+x*24.5+z*14.1);
      colors.push(c.r*k,c.g*k,c.b*k);glow.push(led);
      skin.push(joint,0,0,0);weights.push(1,0,0,0);
    }
    if(g.index)for(let i of g.index.array)indices.push(i+offset);
    else for(let j=0;j<at.count;j++)indices.push(j+offset);
    g.dispose()
  }
  // A rounded profile specified by nonuniform transverse sections. Each row
  // controls height, shoulder radius, depth, fore/aft lean and asymmetry.
  function contour(col,x,y,z,rows,count=12,shape=.68,ay=0,az=0,led=0){
    const pos=[],idx=[],curve=t=>Math.sign(t)*Math.pow(Math.abs(t),shape);
    for(let i=0;i<rows.length;i++){
      const [height,width,depth,dz=0,dx=0]=rows[i];
      for(let j=0;j<count;j++){
        const a=(j+.5)*2*PI/count;
        const crease=led<0?.031*Math.sin(5*a+height*.18)+.038*Math.cos(3*a-height*.26):0;
        const fold=led<0?1.4*Math.sin(a+height*.19+kink(x))+.74*Math.sin(2*a-height*.24):0;
        pos.push(curve(Math.sin(a))*width*(1+crease)+dx,height+fold,curve(Math.cos(a))*depth*(1+crease)+dz);
        if(i){
          const p=i*count+j,r=i*count+(j+1)%count;
          idx.push(p-count,r-count,p,p,r-count,r)
        }
      }
    }
    const last=(rows.length-1)*count;
    for(let j=1;j<count-1;j++)idx.push(0,j+1,j,last,last+j,last+j+1);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
    piece(g,col,x,y,z,0,ay,az,led)
  }
  function kink(x){return x<0?-1.42:1.3}
  function plate(col,x,y,z,w,h,d,ay=0,az=0,led=0){
    const a=h*.5,r=Math.min(h*.2,.68),pw=w*.5,pd=d*.5;
    contour(col,x,y,z,[[-a,.86*pw,.8*pd],[-a+r,pw,pd],[a-r,pw,pd],[a,.87*pw,.8*pd]],8,.4,ay,az,led)
  }
  function strip(col,x,y,z,w,h,d,ay=0,az=0,led=0){
    piece(new T.BoxGeometry(w,h,d),col,x,y,z,0,ay,az,led)
  }
  function pipe(col,a,b,r0,r1=r0,seg=8,led=0){
    const dir=new V(...b).sub(new V(...a)),mid=new V(...b).add(new V(...a)).multiplyScalar(.5);
    const q0=new T.Quaternion().setFromUnitVectors(yAxis,dir.clone().normalize());
    piece(new T.CylinderGeometry(r1,r0,dir.length(),seg),col,mid.x,mid.y,mid.z,q0,0,0,led)
  }
  function jet(x,y,z,dir){
    pipe(rubber,[x,y-13,z],[x+dir*1.6,y+13,z],5.3,4.7,12);
    pipe(dark,[x,y-9,z],[x+dir*1.35,y+11,z],5.6,5,12);
    pipe(shell,[x+dir*1.4,y+10,z],[x+dir*1.6,y+15,z],5.4,3.45,12);
    pipe(iron,[x,y-15,z],[x,y-9,z],5.1,4.38,10);
    pipe(tone,[x,y-12.6,z],[x,y-11.1,z],5.3,5.15,12,.55);
    pipe(rubber,[x,y-15.5,z],[x,y-15,z],4.5,4.55,10);
    pipe(0x69dcff,[x,y-15.8,z],[x,y-15.5,z],3.64,3.6,10,.88);
    strip(shell,x+dir*.58,y+1,z-5.1,4.8,14,1.3,0,-dir*.067);
    for(let j=0;j<3;j++)strip(rubber,x+dir*.7,y+4-2*j,z-5.9,3.7,.73,.4,0,-dir*.067)
  }
  function cross(x,y,z,size){
    strip(white,x,y,z,size,.32*size,1,0,0,.28);
    strip(white,x,y,z,size*.32,size,1.05,0,0,.28)
  }
  // Ballistic ear cups, side tracks and helmet top, all on the head bone.
  binding='Head';
  for(const k of [-1,1]){
    const r=[3.6,4.85,3.5,3.9,4.3,3.5,4.1,4.4,3.7,4.6][id]??3.8;
    pipe(rubber,[k*7.7,168,-3.9],[k*10.55,168,-3.9],r+.25,r,10);
    pipe(dark,[k*10.5,168,-3.9],[k*11.43,168,-3.9],r,r-.68,10);
    pipe(shell,[k*11.42,168,-3.9],[k*11.68,168,-3.9],r*.62,r*.54,8);
    strip(iff,k*11.84,168,-4,.36,.72,r*.88,0,0,.52);
    pipe(iron,[k*10.3,169,-5.7],[k*8.4,177,-5.2],.62,.55);
    plate(dark,k*9,174,-3.5,1.6,3.2,12,.08*k,-.22*k);
    for(let u=0;u<3;u++)strip(tone,k*9.9,174,-1.5-1.4*u,.6,1.4,.65,0,-.18*k,.28)
  }
  if(id===0){
    contour(dark,0,175,5.5,[[-1.6,8,3.8],[-.26,10.5,5.2],[1.15,8.3,4.5]],14,.49);
    strip(tone,0,174.4,10.41,10,.64,.7,0,0,.45);
    plate(rubber,0,178,8.4,4.3,5,3.1);
    strip(steel,0,178.1,10,2.4,2.7,.55);
    pipe(rubber,[-8.6,166,-.8],[-9.3,162.8,5],.48);
    pipe(iron,[-9.3,162.8,5],[-4,162.1,11],.45);
    plate(graphite,-3.8,162,10.9,3.8,1.4,2);
  }else if(id===1){
    contour(shell,0,174,-2,[[-5,10.9,9,-2],[1,11.3,13],[6,9.5,11],[10,5.6,7],[10.9,3.5,4]],14,.73);
    contour(dark,0,173,-1,[[-1.5,11.6,12.8],[0,12,13.9],[1.2,11.4,13.4]],12,.52);
    plate(rubber,0,168.9,9.2,19.2,6.4,6.1);
    plate(0x264360,0,168.9,12.05,16.5,4.5,1.6,0,0,2);
    strip(tone,0,170.26,12.8,13,.46,.46,0,0,.68);
    for(const k of [-1,1]){
      plate(dark,k*7.1,163.7,5.1,6.9,9,9,.45*k,-.2*k);
      strip(shell,k*7.7,164.5,9.2,5.1,6,1.2,.5*k,-.26*k)
    }
    plate(graphite,0,161,10.8,10,5.8,4.4);
    for(let j=0;j<3;j++)strip(steel,0,159.5+j*1.38,13.05,5.8,.47,.25)
  }else if(id===2){
    plate(graphite,0,175.2,8,5.5,7.1,5.5);
    plate(dark,0,170.8,11.2,18.5,4.2,4.4);
    for(const k of [-1,0,1]){
      const x=6.2*k,r=k===-1?3.51:2.74,y=169+(k===0?-.66:.16),z=k===-1?20.2:18;
      pipe(rubber,[x,y,6],[x,y,z],r-.5,r,12);
      pipe(iron,[x,y,z-4],[x,y,z-2],r+.23,r+.19,12);
      pipe(dark,[x,y,z-1],[x,y,z+.3],r+.26,r+.19,12);
      pipe(0x402c66,[x,y,z+.3],[x,y,z+.5],r*.83,r*.8,12,2);
      pipe(tone,[x,y,z+.5],[x,y,z+.6],r*.28,r*.27,12,.58);
      pipe(white,[x-.54,y+.43,z+.6],[x-.54,y+.43,z+.72],.46,.46,6,.85);
    }
    pipe(iron,[10.8,170,-7],[12.6,186.3,-11],.41,.21);
    pipe(tone,[12.4,184.3,-10.5],[12.7,186.4,-11],.34,.32,6,.55)
  }else if(id===3){
    contour(shell,0,175,-2,[[-4,10,8,-4],[0,10.9,11.8],[4,10,10.7],[8,7,7.6],[9,4.5,4.7]],16,.84);
    plate(dark,0,176,9.1,14,4.6,4.8);
    for(const k of [-1,1]){
      plate(0x17574a,k*3.75,176,11,6.7,3.34,1.6,k*.19);
      strip(tone,k*3.6,176.8,11.96,4.5,.6,.41,.19*k,0,.61)
    }
    plate(0x1fb57a,0,180,8.3,5,5,1.8);cross(0,180,9.25,3.7);
    pipe(graphite,[9.4,168,-2],[10,162,4],.6);pipe(graphite,[10,162,4],[4,161.1,11],.52);
    plate(dark,3.7,161,11,4,1.6,2)
  }else if(id===4){
    contour(shell,0,175,-1,[[-1.3,11,11],[3,10,12],[7,8,10],[9,3.8,6]],12,.72);
    plate(graphite,0,173.7,8.1,19,2.6,6);
    strip(tone,0,173.8,11.16,15,.72,.38,0,0,.55);
    contour(graphite,0,162.7,8.3,[[-4,5.5,3],[-2,7.6,5.5],[1,7.6,5.8],[4,3.4,4.7]],12,.65);
    for(const k of [-1,1]){
      pipe(rubber,[k*5,164,5.9],[k*9.8,161.5,12.1],3.45,3.7,12);
      pipe(brass,[k*8.2,162.34,10.1],[k*9.3,161.8,11.47],3.73,3.8,12);
      pipe(iron,[k*9.5,161.7,11.8],[k*10.4,161.15,12.86],3.82,3.6,12);
      pipe(rubber,[k*10.4,161.15,12.86],[k*10.6,161,13.1],2.9,2.8,10)
    }
    for(let j=-1;j<=1;j++)strip(iron,0,162.45+j*1.16,14.3,5.4,.53,.63)
  }else if(id===5){
    // 5 幽影: Phase mask & void temporal antennae
    plate(dark,0,163.5,10.4,13.4,6.4,5.2);
    strip(0x64f4ff,0,164.2,13.2,9.2,.65,.42,0,0,.85);
    for(const k of [-1,1])pipe(tone,[k*9.6,174,-4],[k*13.2,185,-9.5],.55,.22,6,.75);
  }else if(id===6){
    // 6 天穹: Valkyrie full aero flight helm & swept golden antenna blades
    contour(shell,0,175,-1.5,[[-3,10.6,10.5],[2,11.2,12.6],[7,9,10.4],[10,4.6,6.2]],14,.74);
    plate(0x164468,0,170.5,11.8,16.4,5.2,2.1,0,0,2);
    for(const k of [-1,1]){
      strip(shell,k*10.8,178,-6.5,1.2,7.5,11.4,.18*k,.32*k);
      strip(0x5ce6ff,k*11.4,178.6,-6.8,.4,5.6,9.2,.18*k,.32*k,.78);
    }
  }else if(id===7){
    // 7 电弧: Wattson insulated cowl brow & glowing arc conductors
    plate(shell,0,175.4,9.2,16.2,3.6,5.2);
    strip(tone,0,175.2,11.9,13.4,.75,.45,0,0,.82);
    for(const k of [-1,1])pipe(tone,[k*11.2,171,-4],[k*13.6,181,-6],.75,.45,8,.72);
  }else if(id===8){
    // 8 幻象: Mirage holographic projector brow & ear-mic
    plate(shell,0,175.2,9.6,17.2,2.8,4.6);
    strip(tone,0,175.2,12.0,13.6,.68,.42,0,0,.78);
    for(const k of [-1,1])pipe(tone,[k*10.8,169,3],[k*11.5,169,4.2],1.7,1.6,10,.82);
  }else{
    // 9 泰坦: Revenant synthetic armoured mandible & crimson skull crest
    contour(dark,0,175,-1.5,[[-2,11.2,11.5],[3,10.8,12.8],[8,8.4,10.2],[10.6,4.2,6.4]],14,.68);
    strip(tone,0,178.5,10.6,4.2,7.2,1.6,0,0,.85);
    plate(shell,0,162.2,10.8,11.8,6.2,5.2);
    for(let j=-1;j<=1;j++)strip(tone,j*2.2,161.8,13.5,.55,3.6,.5,0,0,.75);
  }
  if([1,3,4,6,9].includes(id)){
    // Bolted top runner, anti-glare trim and the rear helmet adjustment band.
    contour(graphite,0,177.1,-2,[[-.71,10.8,11.6],[.34,10.4,11.8]],12,.7);
    plate(graphite,0,183.6,-2,4.65,2.28,11);
    for(let k=-2;k<=2;k++)strip(iron,0,184.81,-1.8+k*1.73,3.9,.37,1);
    for(const k of [-1,1]){
      plate(dark,k*8.2,179.5,-3.56,3.6,5.1,8.7,.07*k,.56*k);
      for(const z of [-5.4,-2.1])pipe(iron,[8.52*k,180.2,z],[9.7*k,181,z],.63,.51,6)
    }
    if(id===4||id===9)strip(tone,0,177.27,9.48,8.5,1.23,.6,0,0,.55);
  }
  // Woven vest straps, clasp and ribbed pouches follow the chest, with
  // individual shoulder pads following the arms as the elbows come up.
  binding='Spine2';
  for(const k of [-1,1]){
    plate(web,13.6*k,143,10.9,4.8,18.8,3.5,k*.28,k*.12);
    strip(rubber,13.6*k,143,12.5,3.8,13.8,1.1,k*.28,k*.12);
    plate(iron,13.7*k,142,12.92,5.1,4.7,1.9,k*.28,k*.12);
    for(const j of [-1,0,1])strip(dark,12.82*k,147.4+j*1.3,12.95,3.9,.84,.95,.28*k,.12*k);
    strip(iff,13.87*k,142,13.91,3.68,.97,.4,k*.28,k*.12,.57)
  }
  plate(dark,0,139.6,13.48,20.9,9.2,3.6);
  plate(rubber,0,141.1,15.14,15.5,4.1,1.43);
  strip(tone,0,141.16,15.91,9.3,.7,.29,0,0,.27);
  for(const k of [-1,1])strip(iff,k*6.1,141.16,15.91,1.2,1.86,.36,0,0,.62);
  if(id===3)cross(0,141.2,16,4.1);
  binding='Spine1';
  const count=id===2?3:id===4?5:4;
  plate(rubber,0,129.6,13.3,29,11.8,4.6);
  for(let j=0;j<count;j++){
    const x=(j-(count-1)*.5)*26/count,z=16.3-Math.abs(x)*.095,k=x*.012;
    if(id===4){
      pipe(graphite,[x,123,z],[x,136.2,z],2.45,2.45);
      pipe(brass,[x,133,z],[x,134.1,z],2.56,2.56);
      pipe(shell,[x,134.1,z],[x,137.2,z],2.48,1.58);
      strip(web,x,128.5,z+2.3,5.1,3,.5,k)
    }else{
      const w=24.8/count;
      plate(web,x,129,z,w,11.2,5,k);
      plate(dark,x,133.1,z+.35,w+.15,4.8,5.6,k);
      strip(rubber,x+.1*k,128.6,z+2.5,w*.36,8.4,.44,k);
      strip(iron,x+.25*k,129.8,z+2.9,w*.47,1.9,.65,k);
      strip(j===0?tone:graphite,x,127.2,z+2.9,1.17,1.94,.36,k)
    }
  }
  for(const k of [-1,1]){
    const heavy=id===1||id===4||id===9;
    binding=k>0?'LeftArm':'RightArm';
    const X=k*30;
    if(heavy){
      const h=id===1?.84:id===9?.88:.77;
      contour(dark,X,151,-6,[[-6,11*h,11],[-4,12*h,12],[4,10*h,11],[10,7*h,8],[11,4*h,6]],12,.53,0,-k*.12);
      contour(shell,X,151,-6,[[-1,12*h,12],[3,11*h,12],[10.6,7*h,9],[11.6,4*h,5]],12,.55,0,-k*.12);
      contour(id===4||id===9?tone:graphite,X,151,-6,[[.31,12.2*h,12.2],[1.22,12*h,12.25]],12,.54,0,-k*.12);
      plate(graphite,X,155,7.1,10,4.8,2,0,-.19*k);
      strip(iff,X,155,8.17,7.2,1.32,.48,0,-.19*k,.42);
      plate(graphite,X,162.2,-6,11.8,1.23,12,0,-.12*k);
      for(const j of [-1,1]){
        strip(edging,X+2.8*j,162.95,-6,4.5,.62,11.2,0,-.12*k);
        pipe(iron,[X+4*j,158,2],[X+4*j,161.15,3],.91,.81,7);
        strip(dark,X+3*j,162.7,-5.2,.81,1.5,10,0,-.3*j)
      }
    }else{
      plate(dark,X,153.4,4.3,11.6,7,4.8,k*.04,-.21*k);
      strip(iff,X,154,6.78,8.5,1.74,.72,0,-.21*k,.62);
      strip(shell,X,151.9,6.72,7.48,.93,.61,0,-.21*k);
      if((id===2||id===5)&&k>0){
        contour(dark,X,151,-6,[[-3,8,10.4],[2,9,11.2],[7.4,6.3,9.4],[8,5.4,7.5]],12,.74,0,-.08);
        for(let j=-1;j<2;j++){
          const x=X+j*4;
          plate(graphite,x,159.2-j*.39,-6.4,3.66,1.6,13,0,-.1);
          strip(shell,x,160-j*.39,-6,3,1.17,11,0,-.1);
          strip(j===0?tone:iron,x,160.7-j*.39,-2,2.4,.48,.85,0,-.1,j===0?.7:0);
        }
      }
      if(id===3){
        plate(0x1fb57a,X,159.2,-5.5,9,2.45,9,0,-.12*k);
        strip(white,X,160.45,-5.5,6.9,.46,2,0,-.12*k);
        strip(white,X,160.45,-5.5,2,.48,6.89,0,-.12*k)
      }
      if(id===8){
        // Mirage glowing holo-emitter discs on both shoulders
        pipe(dark,[X+k*2.2,155,-4],[X+k*3.8,155,-4],3.8,3.6,12);
        pipe(tone,[X+k*3.8,155,-4],[X+k*4.3,155,-4],2.8,2.6,12,.92);
      }
    }
  }
  binding='Spine2';
  // Carbon harness, capsule housings and bespoke Apex dorsal units per Legend.
  contour(graphite,0,138,-21,[[-16,11,3],[-11,15,5.4],[11,15,5],[17,9,3]],12,.38);
  if(id===0){
    for(const k of [-1,1])jet(13.3*k,142,-23,k);
    plate(dark,0,140,-26,14,28,5);
    for(let j=0;j<6;j++)strip(j===1?iff:iron,0,147-j*2.5,-28.6,9,.95,.86,0,0,j===1?.5:0)
  }else if(id===1){
    contour(shell,0,141,-24,[[-20,13,5],[-15,17,8],[15,17,7],[20,10,5]],12,.46);
    pipe(dark,[0,142,-30],[0,142,-34],13,12.3,16);
    pipe(iron,[0,142,-34],[0,142,-35],10.6,10.6,16);
    pipe(graphite,[0,142,-35],[0,142,-36],9,9,12);
    for(let k=0;k<8;k++)strip(k===1?iff:iron,0,147-k*1.54,-36.31,11,.77,1,0,0,k===1?.71:0);
  }else if(id===2){
    plate(dark,0,140,-24,25,32,7);
    for(let k=-1;k<=1;k+=2){
      pipe(iron,[k*11,149,-24],[k*14,k>0?178:168,-27],.57,.23);
      plate(graphite,k*11,144,-26,5.1,26,6.5,0,-k*.04);
      plate(tone,k*11,152,-29.5,3.3,1.22,1);
    }
    for(let j=0;j<4;j++)strip(j===0?iff:iron,0,145-j*2.5,-28,10,1.3,.79,0,0,j===0?.5:0);
    contour(textile,0,136,-28,[[-10,8.8,2.4],[-8,10,4],[7,10,4],[10,8.8,2.4]],12,.41);
    strip(web,0,141,-32,18,1.33,.73);
    strip(iff,0,144,-31.9,12,.81,.71,0,0,.39);
  }else if(id===3){
    plate(shell,0,138,-24,26,31,11);
    plate(dark,0,139,-30,22,21,3.6);cross(0,139,-31.8,15);
    for(const k of [-1,1]){
      pipe(graphite,[15*k,124,-22],[15*k,152,-22],4.2,4.2,10);
      pipe(tone,[15*k,130,-22],[15*k,146,-22],4.47,4.47,10,.65);
      for(const y of [131,144])pipe(dark,[15*k,y,-22],[15*k,y+1.4,-22],4.59,4.59,10);
      pipe(steel,[15*k,151,-22],[15*k,154,-22],4.3,2.35,10)
    }
  }else if(id===4){
    for(const k of [-1,1]){
      pipe(dark,[k*8,120,-24],[k*8,154,-24],7.6,7.6,12);
      pipe(shell,[k*8,152,-24],[k*8,158,-24],7.9,4,12);
      for(const y of [122,146])pipe(brass,[k*8,y,-24],[k*8,y+1.7,-24],7.86,7.86,12);
      pipe(iron,[k*8,157,-24],[k*8,161,-24],2.2,2.2);
      plate(rubber,k*8,135,-31.7,8,12,1.2);
      for(const j of [-1,0,1])strip(brass,k*8,135+j*2.8,-32.5,7,1.34,.66,0,.35);
    }
  }else if(id===5){
    // 5 幽影: Void singularity ring pack & phase conduits
    plate(dark,0,140,-24,18,24,6);
    pipe(graphite,[0,142,-28],[0,142,-31],9.5,9.2,16);
    pipe(0x64f4ff,[0,142,-31],[0,142,-32.2],7.2,6.8,16,.95);
    for(const k of [-1,1])pipe(tone,[k*10,132,-24],[k*15,156,-28],1.8,1.2,8,.8);
  }else if(id===6){
    // 6 天穹: Valkyrie V-wing VTOL jetpack + dual shoulder missile pods
    plate(dark,0,142,-25,18,26,7);
    for(const k of [-1,1]){
      jet(14.5*k,139,-25,k);
      // Swept VTOL aero wings
      strip(shell,k*26,154,-29,24,7.5,1.8,-.16*k,.44*k);
      strip(0x5ce6ff,k*27,156.5,-29.6,21,1.1,.8,-.16*k,.44*k,.85);
      // Shoulder missile pod
      plate(graphite,k*15,163,-23,7.6,7.2,11,0,-.12*k);
      strip(tone,k*15,163,-17.2,5.8,5.4,.8,0,-.12*k,.7);
    }
  }else if(id===7){
    // 7 电弧: Wattson twin Tesla interceptor coils on dorsal pylon
    plate(shell,0,139,-25,22,28,8);
    for(const k of [-1,1]){
      pipe(iron,[k*11,132,-26],[k*14,168,-30],2.2,1.8,10);
      for(let r=0;r<4;r++)pipe(r%2?tone:steel,[k*(12.4+r*.4),146+r*5.2,-28-r*.5],[k*(12.6+r*.4),147.3+r*5.2,-28.2-r*.5],5.1-r*.35,5.1-r*.35,14,r%2?.95:0);
    }
  }else if(id===8){
    // 8 幻象: Mirage sleek holo-rig & glowing golden spine array
    plate(dark,0,140,-24,20,27,6);
    for(let j=-1;j<=1;j++){
      pipe(graphite,[j*6,133,-27],[j*6,149,-27],2.6,2.6,10);
      pipe(tone,[j*6,138,-27],[j*6,144,-27],2.85,2.85,10,.88);
    }
  }else{
    // 9 泰坦: Revenant molten crimson reactor core & armored spine blades
    plate(dark,0,141,-25,22,32,8);
    pipe(tone,[0,141,-29],[0,141,-33.5],6.8,5.2,14,.95);
    for(const k of [-1,1])for(let j=0;j<3;j++){
      strip(shell,k*(12+j*1.5),154-j*8,-28-j*1.2,3.4,11,5.2,.15*k,.36*k);
      strip(tone,k*(12.4+j*1.5),154-j*8,-30.8-j*1.2,.9,8.8,.9,.15*k,.36*k,.75);
    }
  }
  binding='Hips';
  for(const k of [-1,1])plate(dark,k*7.9,110,-16.7,12,8,4.7,-.085*k);
  plate(iron,0,110,-17.3,6.7,7,4);
  strip(iff,0,110,-19.4,4.6,.99,.5,0,0,.49);
  // Rail-mounted IFF beacons and compression webbing keep a recognisable
  // silhouette and team colour even when seen edge-on down the carriage.
  binding='Spine2';
  for(const k of [-1,1]){
    const X=k*([10.7,13.2,11.3,12.7,12,10.8,12.5,11.8,11.4,13.2][id]??11.5),Z=([-28,-31,-30,-29,-30.3,-28.5,-30,-29.5,-28.5,-31][id]??-29.5);
    plate(graphite,X,141,Z,5.1,28,4.1,0,-k*.035);
    strip(edging,X,142,Z-2.04,4.1,22,.71,0,-k*.035);
    strip(rubber,X,142,Z-2.53,3.24,20.7,.71,0,-k*.035);
    strip(iff,X,143,Z-2.96,1.73,17,.72,0,-k*.035,.85);
    strip(white,X,143,Z-3.36,.47,16,.19,0,-k*.035,.62);
    for(const h of [128,154]){
      strip(iron,X,h,Z-2.2,4.25,2.35,.83);
      strip(latch,X,h,Z-2.89,2.7,1.21,.71);
    }
    pipe(web,[k*9.6,155,-23],[k*12.1,159,-12],2.25,1.86,6);
    pipe(iron,[k*12.1,159,-12],[k*15.3,153,3],1.86,2.1,6);
    plate(graphite,k*13.1,146,9.74,6.24,22,4.78,.18*k,-.13*k);
    plate(shell,k*14.3,148,11.65,5.2,10.6,2.4,.18*k,-.13*k);
    strip(edging,k*14.3,148,12.96,4.4,.92,.57,.18*k,-.13*k);
    strip(latch,k*12.8,140.2,12.12,3.4,2.31,1.3,.18*k,-.13*k);
  }
  binding='Head';
  // A real rear rim supports the helmet counterweight and retention band.
  if(id!==2&&id!==5&&id!==7){
    contour(graphite,0,170,-4,[[1,10.77,13.02],[3,11.17,13.91],[4.4,10.43,13.32]],16,.81);
    plate(rubber,0,173,-17.4,13,6.39,2.8);
    plate(iron,0,173.6,-19,10.69,4.87,.83);
    for(const k of [-1,1]){
      strip(iff,2.5*k,174,-19.61,3.75,.84,.57,0,0,.71);
      strip(rubber,4.31*k,173,-19.64,.73,6.01,.74);
      strip(edging,7.16*k,175.38,-12.1,2.28,1.66,5.2,.73*k);
    }
  }else{
    for(const k of [-1,1]){
      pipe(shell,[k*4,184,-10],[k*8,176,-14.9],.63,.67);
      pipe(shell,[k*8,176,-14.9],[k*8,161,-15.1],.67,.63);
    }
    plate(rubber,0,169,-18.1,10,4.36,2.24);
    strip(iff,0,169,-19.46,6.7,.66,.66,0,0,.58);
  }
  // Clothing moves with the primary limb and tapers inside the existing
  // weighted knee/elbow rings. Sculpt irregular ridges, not a rigid boot tube.
  for(const k of [-1,1]){
    const side=k>0?'Left':'Right',X=10.25*k;
    binding=side+'UpLeg';
    contour(textile,X,0,0,[
      [59,7.3,7,2.3],[62.3,9.1,10,2.3],[63.8,8.7,9.85,2.7],
      [65.4,9.45,11,2.7],[68.1,9,10.1,2.31],[71.1,10.6,12,2.31],
      [75.6,10.4,12.57,2.1],[80.1,10.8,13.16,2.1],[84.1,10.35,12.66,1.68],
      [88.3,11.23,13.24,.3],[91.4,11.09,13.63,.39],[95.87,10.78,13.9,.2],[98.8,9.24,12.51,.3]
    ],12,.88,0,0,-1);
    for(const h of [69.8,82.1]){
      const rad=h<79?10.7:11.13;
      contour(web,X,h,1.97,[[-1.35,rad,rad+2.46],[1.35,rad,rad+2.46]],12,.76,0,-.036*k);
      strip(web,X,h,-rad-.32,7.51,2.91,1.13);
      strip(iron,X,h,-rad-.96,3.23,1.65,.81);
    }
    if(id===0||id===2||id===5||id===8){
      contour(dark,k*20,78,-1,[[-9.63,2.8,5],[-8.3,4.1,6.8],[6,4.7,6.8],[9,4.1,5.8]],10,.49);
      strip(iron,k*24.45,82,-1,.87,3.6,11.6);
      strip(web,k*25,78,-1,.76,10,3.1);
      strip(latch,k*25.45,79,-1,.53,1.55,2.6);
    }
    binding=side+'Leg';
    contour(textile,X,0,0,[
      [20,5.66,6.65,-1.92],[22,7.67,9.1,-1.92],[24,6.74,8.8,-1.4],
      [25.7,7.43,9.42,-1.58],[27,7.04,9,-1.5],[30,8.6,10.22,-2.75],
      [35.1,9.2,10.91,-3.83],[38.3,8.5,11.3,-3.29],[42,8.7,10.24,-1.8],
      [45.6,8.7,10,-1],[49,7.94,9,-1.05],[52,7.51,8.31,.2]
    ],12,.84,0,0,-1);
    for(const h of [44.2,51.7]){
      const rad=h>50?8.17:8.76;
      contour(web,X,h,-.75,[[-1.12,rad,rad+1.38],[1.12,rad,rad+1.38]],12,.84);
      strip(iron,X,h,-rad-2.16,5.1,1.77,.83);
    }
    binding=side+'Arm';
    contour(web,k*36.2,148,-6,[[-6,2.7,6.4],[-3,2.75,8],[3,2.75,8],[6,2.7,6.4]],8,.65);
    strip(latch,k*36.21,154,-4,3.12,1.45,3.5);
  }
  const distantCount=indices.length;
  binding='Head';
  if(id===1||id===4||id===9){
    const front=id===1?13.56:13.24;
    plate(rubber,0,180.1,front,6.08,5.66,2.83);
    plate(iron,0,180.4,front+1.28,4.78,4.8,1.42);
    strip(graphite,0,180.4,front+2,3.25,3.3,.72);
    pipe(latch,[-2.78,181.79,front+2.3],[2.78,181.79,front+2.3],.43,.43,6,.18);
    for(const k of [-1,1]){
      pipe(rubber,[k*2.54,178.5,front+1.54],[k*2.54,178.5,front+2.24],.49,.46,7);
      plate(graphite,k*11.08,177.51,-.36,2.18,4.85,13.1,0,k*.09);
      strip(edging,k*12.17,177.89,-.35,.69,1.94,9.89,0,k*.09);
      for(let j=-1;j<=1;j++)strip(web,k*12.68,177.89,j*2.98,.83,1.31,.78,0,-k*.23);
    }
  }
  if(id===0||id===3||id===6){
    for(const k of [-1,1]){
      plate(graphite,k*9.18,170.61,6.44,2.52,4.64,9.62,.14*k,-.32*k);
      strip(iron,k*10.17,170.11,6.7,.71,1.42,7.12,.14*k,-.29*k);
      pipe(latch,[k*10.38,170.19,8.62],[k*11.03,170.23,8.67],.72,.71,8);
      pipe(graphite,[k*8.71,166.12,6.4],[k*4.76,159.42,10.1],.98,.62,6);
    }
  }
  if(id===2||id===5){
    for(const k of [-1,1]){
      const lip=[[k*8.4,155.7,10.75],[k*8.23,162,11.89],[k*8.52,171.8,12.92],
        [k*8.04,177.24,13.23],[k*4.2,181.6,13.13],[0,183,12]];
      for(let j=1;j<lip.length;j++)pipe(graphite,lip[j-1],lip[j],.53,.51,5);
      pipe(rubber,[k*10.87,167,-4.3],[k*13.49,167,-4.3],4.23,3.76,12);
      pipe(iron,[k*13.43,167,-4.3],[k*14.23,167,-4.3],3.45,3.02,12);
      pipe(graphite,[k*14.18,167,-4.3],[k*14.6,167,-4.3],2.69,2.39,10);
      strip(iff,k*14.75,167,-4.3,.42,.68,2.71,0,0,.51);
      pipe(web,[k*13.56,166,-6.2],[k*13.49,176,-6.62],.79,.76,6);
      pipe(web,[k*13.49,176,-6.62],[k*7.14,185.31,-7.15],.76,.61,6);
    }
  }
  for(const k of [-1,1]){
    const side=k>0?'Left':'Right',X=10.35*k;
    if(id===0||id===6){
      binding=side+'Arm';
      contour(web,30.6*k,157.87,-6.1,[[-2.38,6.1,7.5],[.33,5.8,7.6],[1.07,5.52,7.2]],10,.51,0,-.11*k);
      strip(shell,30.6*k,159.19,-6.1,8.92,1.28,11.89,0,-.11*k);
      for(const j of [-1,1]){
        strip(edging,(30.6+j*1.37)*k,159.92,-6.7,4.71,.47,1.11,j*.74,-.11*k);
        strip(latch,(30.6+j*1.37)*k,159.91,-4.2,4.71,.47,1.11,j*.74,-.11*k);
      }
    }
    binding=side+'Leg';
    for(const j of [-1,1]){
      const heavy=id===1||id===4||id===9;
      const x=X+j*(heavy?4.79:3.92),z=heavy?12.28:11.19;
      pipe(iron,[x,52.68,z-.5],[x,52.68,z+.43],.57,.57,6);
      pipe(rubber,[x,52.68,z+.43],[x,52.68,z+.59],.28,.28,6);
      if(heavy){
        strip(edging,X+j*4.74,42.85,10.39,1.02,9.92,.44,j*.29);
        strip(dark,X+j*4.74,44.4,10.66,1.03,.46,.29,j*.29);
      }
    }
    contour(web,X,15,-2,[[-.57,6.66,9.46],[4,7.12,10.12],[5.6,7.27,9.4]],10,.78);
    plate(rubber,X,16.8,-11.73,7,5,2.5);
    strip(shell,X,16.85,-13.1,5.1,2.27,.77);
    binding=side+'Foot';
    contour(graphite,X,0,-4.6,[[.48,5.71,6.8],[2.3,6.48,7.7],[4.36,6.58,7.92],[7.3,5.91,6.86]],12,.62);
    strip(iron,X,4.5,-12.56,8.58,1.24,.67);
    for(let j=-1;j<=1;j++)strip(rubber,X,1.05,-4+j*3.18,10.9,1.91,1.8,0,0);
    contour(web,X,0,8.7,[[5.1,5.6,6.21],[8.1,5.4,6.1],[13,4.8,2.73,-1.89],[16.2,4.51,2.51,-3.91]],10,.63);
    for(let j=0;j<4;j++){
      const a=[X-3,15.6-j*1.64,7.63+j*1.77],b=[X+3,14.24-j*1.64,9.43+j*1.77];
      pipe(graphite,a,b,.42,.37,5);
      pipe(iron,[a[0]+6,a[1],a[2]],[b[0]-6,b[1],b[2]],.34,.31,5);
    }
    binding=side+'ToeBase';
    contour(graphite,X+k*2.6,0,14.83,[[.61,5.77,6.52],[2.25,6.4,7.6],[4.2,6.49,7.76],[5.6,6.1,7.19]],10,.69);
    for(let j=0;j<5;j++)strip(rubber,X+k*2.29,.92,9.61+j*2.23,10.7,1.61,1.41,-k*.19);
    binding=side+'ForeArm';
    for(const j of [-1,1])strip(graphite,k*(61+j*3),148,-7,1.55,12.38,12.75);
    strip(dark,k*61,154.45,-6.32,7.77,1.31,8.2);
    strip(rubber,k*61,155.36,-6.32,6.93,.52,6.5);
    for(let j=0;j<3;j++)strip(j===0?latch:iff,k*(59.1+j*1.74),155.81,-6.32,.84,.47,3.66,0,0,.55);
    binding=side+'Hand';
    for(let j=0;j<4;j++){
      const t=j-1.5;
      plate(graphite,k*(79.23-t*.41),151.21,-5.86+t*2.32,3.16,1.23,1.82,.12*k);
    }
    binding='Spine2';
    const Z=([-28.8,-32.2,-31.95,-31.5,-31,-29.2,-31,-30.5,-29.5,-32][id])??-31;
    strip(web,k*6.46,131,Z,2.1,6,1.87);
    strip(iron,k*6.46,129,Z-.93,2.56,1.55,.71);
  }
  const g=new T.BufferGeometry();g.setIndex(indices);
  g.userData.distantCount=distantCount;
  for(const [key,array,size] of [['position',positions,3],['normal',normals,3],['color',colors,3],['skinWeight',weights,4],['kitGlow',glow,1]])g.setAttribute(key,new T.Float32BufferAttribute(array,size));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(skin,4));return g
}

const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.44,metalness:.36,envMapIntensity:1.25});
mat.customProgramCacheKey=()=>'rift-kit-pbr2';
mat.onBeforeCompile=s=>{
  s.uniforms.fabricMap={value:materialAtlas()};
  s.vertexShader='attribute float kitGlow; varying float glowKit; varying vec3 kitCoord;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nglowKit=kitGlow; kitCoord=position;');
  s.fragmentShader='varying float glowKit; varying vec3 kitCoord; uniform sampler2D fabricMap;\n'+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 patchUV=kitCoord.xz+vec2(.68,.33)*kitCoord.y;
    vec4 micro=texture2D(fabricMap,patchUV*.039);
    vec4 stain=texture2D(fabricMap,patchUV*.0137);
    float cloth=1.-step(-.5,glowKit),optic=step(1.5,glowKit);
    float dust=.12*(1.-smoothstep(8.,47.,kitCoord.z));
    float wear=smoothstep(.31,.78,micro.b+stain.b*.37);
    float nap=micro.a*.67+micro.g*.42+stain.g*.41;
    vec2 seam=vec2(abs(kitCoord.x)-10.3,kitCoord.y-1.47);
    float z=kitCoord.z;
    float f1=z*.53+seam.x*.24+sin(seam.y*.33)*1.17+stain.g*.69;
    float f2=z*.91-seam.x*.33+cos(seam.y*.19+z*.24)*1.48+micro.g*.49;
    float belt=exp(-abs(z-69.8)*.53)+exp(-abs(z-82.1)*.43)+exp(-abs(z-44.2)*.52);
    float fold=pow(max(0.,sin(f1)),2.)*.16+pow(max(0.,sin(f2)),3.)*.18+.68*belt;
    float piping=1.-smoothstep(.15,.45,abs(seam.y-.7*sin(z*.19)));
    diffuseColor.rgb*=.76+.24*micro.r+.15*micro.g+.18*stain.g;
    diffuseColor.rgb*=mix(1.,(.35+nap*.95)*(1.1-fold-.34*piping),cloth);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.21,.178),dust*stain.g);
    diffuseColor.rgb+=vec3(.22,.24,.27)*wear*(1.-cloth);
    totalEmissiveRadiance+=max(0.,glowKit)*(1.-optic)*diffuseColor.rgb*1.85;
  `).replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(mix(.36,.84,cloth)-optic*.24+(micro.g-.5)*.14,.1,.9);
  `).replace('#include <metalnessmap_fragment>',`
    #include <metalnessmap_fragment>
    metalnessFactor=clamp(mix(.44,.04,cloth)+wear*.2+optic*.3,.02,.88);
  `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    if(cloth>.5){
      vec3 dpX=dFdx(-vViewPosition),dpY=dFdy(-vViewPosition);
      vec3 gradX=cross(dpY,normal),gradY=cross(normal,dpX);
      float area=dot(dpX,gradX);
      float relief=fold*.026+micro.a*.002;
      vec3 change=dFdx(relief)*gradX+dFdy(relief)*gradY;
      normal=normalize(normal+change*sign(area)/max(abs(area),.000003));
    }
  `).replace('#include <opaque_fragment>',`
    vec3 V=normalize(vViewPosition);
    float rim=pow(1.-clamp(dot(V,normal),0.,1.),2.8);
    vec3 sky=vec3(.22,.3,.38)*smoothstep(-.56,.69,normal.y+.64*normal.x);
    outgoingLight+=sky*rim*(1.-.5*cloth);
    if(optic>.5){
      vec3 R=reflect(-V,normalize(normal+.36*vec3(kitCoord.x*.081,(kitCoord.z-168.8)*.25,0.)));
      float reflection=smoothstep(-.08,.18,R.y+.18*R.x);
      float sheen=pow(max(dot(R,normalize(vec3(.061,.44,.81))),0.),14.);
      outgoingLight=diffuseColor.rgb*(.45+reflection*1.35)+(.12+sheen)*vec3(.42,.64,.82)*reflection+vec3(.55,.68,.84)*rim;
    }
    #include <opaque_fragment>
  `);
};

export function fitKit({model,bones,body,hero=0,ally=true}){
  if(!body?.skeleton)return;
  const key=hero+':'+(ally?1:0);
  if(!cache.has(key))cache.set(key,make(body,bones,hero,ally));
  const kit=new T.SkinnedMesh(cache.get(key),mat);
  kit.name='RiftlineLoadout'+hero;
  kit.position.copy(body.position);kit.quaternion.copy(body.quaternion);kit.scale.copy(body.scale);
  kit.bind(body.skeleton,body.bindMatrix);
  kit.frustumCulled=false;kit.castShadow=false;kit.receiveShadow=!!body.receiveShadow;
  body.parent.add(kit);
  return {mesh:kit,dispose(){kit.removeFromParent()}}
}
