import * as T from 'three';

// Ring of mid-distance scenery. All dimensions are metres. Four local frames
// place s along each edge and t outward, so props never cross a playable lane.
const {sin,cos,PI,floor,min,max,sqrt}=Math,TAU=PI*2;
const gray=0x6b7778,iron=0x414c53,cream=0xe2e1d4,light=0xc3ccd1,ink=0x2b363e;
const amber=0xeaa53b,rust=0x9c4f38,glass=0x375d6a,signal=0xe95938;
function prng(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
}

// Build a leaf-cluster cutout from overlapping, correlated sprays. Unlike a
// single flat tree billboard, the individual lobes wrap real forked trunks.
function leafTexture(){
  const rng=prng(5674),size=256,bytes=new Uint8Array(size*size*4);
  function stamp(x,y,r,albedo){
    for(let j=max(0,floor(y-r));j<=min(255,y+r);j++){
      const half=sqrt(max(0,r*r-(j-y)**2));
      for(let i=max(0,floor(x-half));i<=min(255,x+half);i++){
        const at=(j*size+i)*4;
        const value=albedo*(.82+.17*rng());
        bytes[at]=bytes[at+1]=bytes[at+2]=value;
        bytes[at+3]=255;
      }
    }
  }
  for(let i=0;i<102;i++){
    const a=TAU*rng(),r=97*sqrt(rng())*(.87+sin(a*7)*.13);
    const x=128+cos(a)*r,y=128+sin(a)*r;
    const c=112+72*rng()+.21*y;
    stamp(x,y,5+rng()*8,.56*c);
    for(let j=0;j<34;j++){
      const b=rng()*TAU,h=8+rng()*19;
      stamp(x+cos(b)*h,y+sin(b)*h,1.2+rng()*3.3,c*(.57+rng()*.57));
    }
  }
  const tex=new T.DataTexture(bytes,size,size,T.RGBAFormat);
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
}

// A single mipmapped noise tile is shared between steel, stratified stone,
// concrete and the reflected cloud bands of distant glass curtain walls.
function surface(){
  const noise=prng(82108),N=128,values=new Float32Array(N*N),bytes=new Uint8Array(N*N*4);
  for(let r=1;r<=32;r*=2){
    const n=N/r,grid=Float32Array.from({length:n*n},noise);
    for(let z=0;z<N;z++)for(let x=0;x<N;x++){
      const u=x/r%1,v=z/r%1,a=floor(x/r),b=(a+1)%n,c=floor(z/r)*n,d=(c+n)%(n*n);
      const value=(grid[a+c]*(1-u)+grid[b+c]*u)*(1-v)+(grid[a+d]*(1-u)+grid[b+d]*u)*v;
      values[z*N+x]+=value-.5;
    }
  }
  for(let i=0;i<N*N;i++){
    const h=floor(i/N),t=values[i];
    bytes[i*4]=min(255,max(0,128+100*t));
    bytes[i*4+1]=min(255,max(0,108+t*47+44*sin(h*.49+t)+38*sin(h*.196+t*.4)));
    bytes[i*4+2]=noise()*255;bytes[i*4+3]=255;
  }
  const tex=new T.DataTexture(bytes,N,N,T.RGBAFormat);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  const mat=new T.MeshLambertMaterial({vertexColors:true,map:tex});
  mat.onBeforeCompile=s=>{
    const decl='varying vec3 positionScenery;\n';
    s.vertexShader=decl+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npositionScenery=position;');
    s.fragmentShader=decl+s.fragmentShader.replace('#include <map_fragment>',`
      vec3 p=positionScenery;
      vec2 uvRock=vec2(p.x*.78-p.z*.62,p.y+p.x*.14+p.z*.18);
      vec3 broad=texture2D(map,uvRock*.094).rgb;
      vec3 fine=texture2D(map,uvRock*.82+broad.xy*.021).rgb;
      float dust=broad.r*.64+fine.b*.28+fine.r*.4-.66;
      float strata=broad.g*.74+fine.g*.68-.62;
      float erosion=1.+dust*.86+strata*.94-.24*smoothstep(.61,.72,broad.g);
      diffuseColor.rgb*=mix(1.+dust*.26,erosion,vMapUv.x)*(.6+.4*smoothstep(-1.,4.,p.y));
      vec3 sky=vec3(.085,.16,.2)*smoothstep(9.,55.,p.y)*(.68+broad.r*.32);
      diffuseColor.rgb+=vMapUv.y*sky;
    `);
  };
  return mat;
}

export function landscape(scene,map){
  const {id,w,d}=map,g=new T.Group();g.name='Riftline • horizon';
  g.dispose=()=>{
    g.removeFromParent();
    for(const m of g.children){m.geometry.dispose();m.material.map?.dispose();m.material.dispose()}
    g.clear();
  };
  if(id===1||id===2||id===4)return g;
  const rng=prng(6765104+id*7967),r=(a,b)=>a+(b-a)*rng(),pick=a=>a[floor(rng()*a.length)];
  const hard={p:[],rgb:[],i:[],uv:[]},soft={p:[],rgb:[],i:[],uv:[]};
  const color=new T.Color();
  let ox=0,oz=0,co=1,si=0,eroded=0;
  function vertex(x,y,z,tone,v=1,dst=hard){
    const index=dst.p.length/3;
    dst.p.push(ox+co*x-si*z,y,oz+si*x+co*z);
    if(dst===hard)dst.uv.push(eroded,tone===glass||tone===0x375160?1:0);
    color.setHex(tone);dst.rgb.push(color.r*v,color.g*v,color.b*v);
    return index;
  }
  function quad(a,b,c,d,k,v=1){
    const at=vertex(...a,k,v);
    vertex(...b,k,v);vertex(...c,k,v);vertex(...d,k,v);
    hard.i.push(at,at+1,at+2,at,at+2,at+3);
  }
  function block(x,y,z,w,h,d,k){
    const x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2;
    const a=[x0,y,z0],b=[x1,y,z0],c=[x1,y,z1],d0=[x0,y,z1];
    const e=[x0,y+h,z0],f=[x1,y+h,z0],m=[x1,y+h,z1],n=[x0,y+h,z1];
    quad(a,e,f,b,k);quad(b,f,m,c,k,.92);quad(c,m,n,d0,k,.87);quad(d0,n,e,a,k,.94);
    quad(e,n,m,f,k);quad(a,b,c,d0,k,.63);
  }
  // Mesh sections of tanks, cliffs and landmarks in [height,radius] pairs.
  function lathe(x,z,rows,k,N=12,lean=0,rough=0){
    const off=hard.p.length/3;
    const noise=Array.from({length:N},()=>r(-rough,rough));
    for(let j=0;j<rows.length;j++){
      const [y,R,shade=1]=rows[j];
      for(let i=0;i<N;i++){
        const angle=TAU*i/N,m=R*(1+noise[i]);
        const a=vertex(x+m*sin(angle)+j*lean,y+R*noise[i]*.37,z+m*cos(angle),k,shade*(1+noise[(i+3)%N]));
        if(j){const b=i===N-1?a-N+1:a+1;hard.i.push(a-N,b-N,a,a,b-N,b)}
      }
    }
    const end=off+(rows.length-1)*N;
    for(let j=1;j<N-1;j++)hard.i.push(off,off+j+1,off+j,end,end+j,end+j+1);
  }
  function tube(x,y,z,rr,h,k,R=rr,N=12){
    lathe(x,z,[[y,rr,.79],[y+h,R]],k,N);
  }
  function beam(a,b,R,k,R2=R,N=5){
    const dir=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize();
    const u=new T.Vector3(Math.abs(dir.y)>.9?1:0,Math.abs(dir.y)>.9?0:1,0);
    const v=new T.Vector3().crossVectors(dir,u).normalize();u.crossVectors(v,dir);
    for(let i=0;i<N;i++){
      const c=cos(i*TAU/N),s=sin(i*TAU/N);
      const x=u.x*c+v.x*s,y=u.y*c+v.y*s,z=u.z*c+v.z*s;
      const j=vertex(a[0]+x*R,a[1]+y*R,a[2]+z*R,k,.81);
      vertex(b[0]+x*R2,b[1]+y*R2,b[2]+z*R2,k);
      const next=i===N-1?j+2-2*N:j+2;
      hard.i.push(j,next,j+1,next,next+1,j+1);
    }
  }
  function spray(x,y,z,w,h,k,angle,tilt=0,v=1){
    const dx=cos(angle)*w*.5,dz=sin(angle)*w*.5,a=sin(angle)*tilt,b=-cos(angle)*tilt;
    const i=vertex(x-dx-a,y-h*.5,z-dz-b,k,v*.38,soft);
    vertex(x+dx-a,y-h*.5,z+dz-b,k,v*.47,soft);
    vertex(x+dx+a,y+h*.5,z+dz+b,k,v*1.51,soft);
    vertex(x-dx+a,y+h*.5,z-dz+b,k,v*1.33,soft);
    soft.uv.push(0,0,1,0,1,1,0,1);
    soft.i.push(i,i+1,i+2,i,i+2,i+3);
  }
  const trees=[0x5e833e,0x688735,0x7e9d3e,0x8c9d45,0x487a50];
  const alpine=[0x355e43,0x476b48,0x466757,0x3a5b47,0x61764d];
  const amberLeaves=[0xb9762b,0x925436,0xc69739,0x56753e];
  function tree(x,y,z,h,pine=false,birch=false){
    const leaf=pick(pine?alpine:id===9||birch&&rng()<.17?amberLeaves:trees);
    const bark=birch?0xc8c5b3:pick([0x655644,0x483a30,0x52453b]);
    const H=pine?.94:.79,tip=x+r(-.055,.055)*h;
    beam([x,y,z],[tip,y+H*h,z],h*(birch?.015:.022),bark,h*.006,6);
    if(birch)for(let j=0;j<5;j++){
      const t=r(.1,.47);tube(x+(tip-x)*t/H,y+h*t,z,.015*h,h*.009,0x6c6760,.014*h,5);
    }
    if(pine){
      for(let j=0;j<5;j++){
        const t=j/5,k=h*(.184-.13*t),Y=y+h*(.24+.68*t);
        lathe(x+(tip-x)*t,z,[[Y,k,.49],[Y+h*.28,k*.05,1.14]],leaf,5,0,.17);
        for(let i=0;i<4;i++){
          const a=TAU*(i/4+j*.13),f=k*.63;
          spray(x+(tip-x)*t+sin(a)*f,Y+h*.093,z+cos(a)*f,k*2.08,h*.269,leaf,-a,k*.52,r(.83,1.22));
        }
      }
      return;
    }
    for(let j=0;j<8;j++){
      const a=j*2.4+r(-.41,.41),t=j/8,rr=(.21-.11*t)*h*r(.72,1.2)*(birch?.72:1);
      const Y=y+h*(.56+t*.376),X=tip+cos(a)*rr,Z=z+sin(a)*rr;
      const size=r(.33,.49)*h*(birch?.73:1);
      beam([x+(tip-x)*.46,y+h*(.26+t*.22),z],[X,Y,Z],h*.011,bark,h*.003,4);
      for(let i=0;i<3;i++){
        spray(X,Y,Z,size,size*r(.8,1.18),leaf,a+i*PI/3,r(-.26,.26)*size,(.75+t*.51)*r(.88,1.15));
      }
    }
  }
  function shrub(x,y,z,s){
    const k=pick(trees);
    for(let i=0;i<4;i++)spray(x+r(-.17,.17)*s,y+.28*s,z+r(-.18,.18)*s,s*1.3,s*.83,k,i*.83,.1*s);
  }
  function mast(x,y,z,h){
    tube(x,y,z,.16,h,iron,.063,7);
    for(const side of [-1,1]){
      block(x+side*.86,y+h*.602,z,1.65,.13,.13,iron);
      block(x+side*1.48,y+h*.476,z,.22,h*.28,.63,light);
      block(x+side*.43,y+h*.85,z,.95,.09,.13,iron);
    }
    tube(x,y+h,z,.137,.33,signal,.137,6);
  }
  function cistern(x,y,z){
    for(const a of [-1,1])for(const b of [-1,1]){
      block(x+a*1.42,y,z+b*1.42,.24,2.6,.24,gray);
      beam([x+a*1.42,y+.09,z+b*1.42],[x-a*1.42,y+2.5,z+b*1.42],.069,iron);
    }
    const wood=pick([0x93715c,0x785c45,0xa3876b]);
    tube(x,y+2.5,z,2.28,3.57,wood);
    for(const h of [2.41,2.93,4.68,5.9])tube(x,y+h,z,2.32,.15,iron);
    tube(x,y+6.06,z,2.6,1.26,gray,.11);
    tube(x,y+7.23,z,.15,.37,iron);
  }
  function tower(x,z,h,width,modern=false){
    const wall=modern?pick([0x758f9b,0x5e8393,0x7f9fad]):pick([0xcdc0a7,0xa99b82,0xb69375,0xb38067]);
    const trim=modern?cream:0x654d3d;
    block(x,-1,z,width,h+1,16,wall);
    const cols=floor(width/4),step=width/cols;
    for(let j=2;j<h-3;j+=modern?3.7:3.1){
      if(modern){
        block(x,j,z,width+.04,2.81,16.06,j%2>.85?glass:0x375160);
        block(x,j-.1,z,width+.55,.29,16.6,light);
      }else{
        for(let i=0;i<cols;i++){
          const X=x-width/2+(i+.5)*step;
          block(X,j,z-8,1.51,1.98,.17,rng()<.21?0xd4b16b:0x32414a);
          block(X,j-.18,z-8,1.94,.18,.59,trim);
        }
      }
    }
    for(let j=0;j<=cols;j++)block(x-width/2+step*j,.2,z-8,modern?.43:.21,h,.72,trim);
    block(x,h-.19,z,width+1,.61,17,trim);
    block(x+1,h+.41,z,width*.46,2.5,8,wall);
    if(modern){
      for(const side of [-1,1]){
        block(x+side*width*.45,h*.28,z-8.53,1.2,h*.765,1.16,light);
        block(x+side*width*.45,h*.28,z-9.17,.484,h*.744,.23,0x176b85);
      }
      if(h>42)mast(x,h+2.91,z,11.5);
    }else if(rng()>.5)cistern(x,h+.41,z-4.6);
  }
  function chimney(x,z,h){
    tube(x,-2,z,4.44,h+2,0xb19479,2.16,16);
    for(const y of [.64,.76,.88])tube(x,h*y,z,4.55-2.28*y,h*.059,signal,4.46-2.28*y,16);
    tube(x,h,z,2.44,1.2,iron,2.44,16);
    tube(x,h*.59,z,4.69,.39,iron,4.69,16);
    block(x,-1,z-3,.25,h+1,.35,gray);
  }
  function crane(x,z,flip){
    const paint=id===5?0xe08924:0xc14932;
    for(const k of [-1,1]){
      for(const j of [-1,1]){
        const a=[x+8*k,0,z+6*j],b=[x+4*k,19,z+4*j];
        beam(a,b,1.05,paint,.88,5);
        beam([x+8*k,2,z+6*j],[x-4*k,19,z+4*j],.31,paint);
      }
      beam([x+5*k,18,z-4],[x+4*k,42,z],.72,paint,.5);
      beam([x+5*k,18,z+4],[x+4*k,42,z],.72,paint,.5);
      for(const s of [-17,30])beam([x+4*k,41,z],[x+s*flip,25,z+1.1*k],.14,iron);
      block(x+flip*8,23.4,z+k*1.6,57,1.4,.63,paint);
    }
    block(x,18,z,20,2.68,13,paint);
    block(x,20.67,z,16,2.73,6,cream);
    block(x+flip*4,20.93,z-3,7,1.75,.41,glass);
    block(x,41,z,9.6,1.56,1.2,paint);
    block(x-flip*17,20,z,6,3.84,6,gray);
    for(let i=0;i<11;i++){
      beam([x+flip*(i*5-20),24.83,z-1.61],[x+flip*(i*5-17.5),26.8,z-1.61],.24,paint);
      beam([x+flip*(i*5-17.5),26.8,z-1.61],[x+flip*(i*5-15),24.83,z-1.61],.24,paint);
    }
    block(x+flip*7.5,26.6,z-1.61,55,.43,.42,paint);
    for(const s of [-1,1])tube(x+flip*23+1.1*s,8,z,.081,15.5,ink,.081,5);
    block(x+flip*23,7,z,6,1,3,amber);
  }
  function control(x,z){
    tube(x,-3,z,5.7,34,light,3.2,10);
    tube(x,30,z,3.46,5,cream,8.3,10);
    tube(x,35,z,9.16,1.15,iron,9.16,10);
    tube(x,36,z,6.18,4.92,glass,8.42,10);
    for(let j=0;j<10;j++){
      const a=j*TAU/10;
      beam([x+6.27*cos(a),36,z+6.27*sin(a)],[x+8.5*cos(a),41,z+8.5*sin(a)],.19,light);
    }
    tube(x,41,z,9,1.1,cream,9,10);tube(x,42.1,z,5,1.7,gray);
    mast(x,43.8,z,10);
  }
  function landmark(x,z){
    const sand=id===12;
    block(x,-2,z,10,31,10,sand?0xc29e71:0xbda588);
    for(const h of [12,21,29])block(x,h,z,11.6,.76,11.6,0x775f48);
    for(const s of [-1,1]){
      block(x+s*2,22,z-5,2.12,5,.32,iron);
      block(x+s*4.1,29.61,z,1.2,4.9,1.2,cream);
    }
    block(x,34,z,11,.77,11,cream);
    if(sand)lathe(x,z,[[34.7,5.6],[36,5.7],[39,4.71],[41,2.82],[43,.27]],0x388582,18);
    else tube(x,34.7,z,8.12,11,0x5d716f,.38,4);
    tube(x,39,z,.24,9,amber,.08);
  }
  function power(x,z){
    if(id===15){
      lathe(x,z,[[-2,17],[5,15],[13,12],[21,10],[27,9.7],[35,10.5],[40,11.5]],0xb1b4ad,24);
      tube(x,40,z,11.83,1.16,cream,11.94,24);
      for(let j=0;j<14;j++){
        const a=TAU*j/14;
        beam([x+16*cos(a),2,z+16*sin(a)],[x+18*cos(a+.25),-1,z+18*sin(a+.25)],.36,gray);
      }
    }else{
      for(let j=0;j<=4;j++){
        const y=j*8;
        for(const s of [-1,1]){
          const rr=7-j;
          beam([x+s*rr,y,z],[x+s*(rr-1),y+8,z],.35,iron);
          beam([x+s*rr,y,z],[x-s*(rr-1),y+8,z],.15,iron);
        }
        block(x,y+8,z,j<2?15:23,.53,.68,gray);
      }
    }
  }
  function rotor(x,z){
    tube(x,-4,z,2.1,38,cream,1.24);
    block(x,33,z,3.3,2.8,6,cream);
    const spin=r(0,TAU);
    for(let i=0;i<3;i++){
      const a=i*TAU/3+spin;
      const pos=u=>[x+sin(a)*u,34+cos(a)*u,z-3.5];
      beam(pos(0),pos(14),1.18,light,.54);beam(pos(14),pos(16),.54,signal,.34);
    }
  }
  function antenna(x,z){
    tube(x,-2,z,4.2,17,gray,1.3);
    for(let j=0;j<15;j++){
      const a=TAU*j/15,b=TAU*(j+1)/15;
      const p=(s,v)=>[x+v*sin(s),13+v*.78+v*.63*cos(s),z+v*.63*cos(s)-v*.78];
      quad(p(a,.3),p(b,.3),p(b,11),p(a,11),light);
      quad(p(a,.3),p(a,11),p(b,11),p(b,.3),cream);
      if(j%3===0)beam(p(a,11),[x,27,z-13],.122,gray);
    }
    tube(x,26.7,z-13,1.2,1.7,signal);
  }
  // Roof utilities go on the high corner of solid buildings. Low ledges,
  // traversable terraces, rooms, bridges and destructible walls stay clear.
  for(const box of map.boxes){
    const {kind,x,z,w:W,d:D,h:H,y:Y}=box;
    if(kind!=='block'||H<8||Y>1||W<10||D<11||id===14)continue;
    const edge=z+(z<d/2?1:-1)*(D/2-3.35),sx=x+(x<w/2?1:-1)*(W/2-3.5);
    const y=Y+H;
    if([0,9,12].includes(id)){
      cistern(sx,y,edge);
      if(W>16&&D>=15){
        block(2*x-sx,y,edge,5.2,.75,3.6,0x757365);
        tree(2*x-sx,y+.67,edge,5.34);
        for(let j=-1;j<=1;j++)shrub(2*x-sx+j*1.35,y+.72,edge+.4,1.51);
      }
    }else{
      mast(x,y,edge,r(5.7,11));
      for(const s of [-1,1]){
        const X=x+s*W*.31;
        block(X,y,edge,2.91,1.92,2.88,gray);
        tube(X,y+1.9,edge,1.24,.21,ink);
        for(let j=-2;j<=2;j++)block(X+j*.41,y+2.12,edge,.09,.11,1.89,light);
      }
    }
  }
  for(let side=0;side<4;side++){
    [ox,oz,co,si]=[[w,0,-1,0],[w,d,0,-1],[0,d,1,0],[0,0,0,1]][side];
    const length=side%2?d:w;
    const city=id===0||id===9||id===12;
    const dock=id===5||id===10,arid=id===6||id===13;
    const basin=id===8||id===15;
    const sea=dock||basin&&side%2===0;
    const mountains=arid||id===14||basin&&!sea||id===11;
    const soil=arid?0xa08b64:mountains?0x696f46:0x656867;
    // Ground patch on this side plus just one outside corner.
    const depth=124,L=length+depth;
    block((length-depth)/2,sea?-3:-1.45,depth/2,L,1.07,depth,sea?0x38777c:soil);
    if(sea){
      for(let j=0;j<220;j++){
        const x=r(0,length),z=r(1.6,71),len=r(.56,6.4);
        quad([x,-1.915,z],[x,-1.915,z+.17],[x+len,-1.915,z+.17],[x+len,-1.915,z],pick([0x558d90,0x97b7b2,0x295f6b]));
      }
      block(length/2,-2.1,3.7,length,2.03,7.39,gray);
      for(let i=3;i<length;i+=10){
        tube(i,-.08,6.2,.4,.92,ink,.48,8);tube(i,.84,6.2,.52,.18,amber,.49,8);
        block(i,-.04,7.41,2,.23,.14,amber);
      }
    }else if(!mountains){
      block(length/2,-.39,5.5,length,.35,11,0x8c8d7f);
      block(length/2,-.35,18.7,length,.09,14.7,0x48525a);
      for(let i=1;i<length;i+=11)block(i,-.255,18.6,5,.02,.155,cream);
    }
    if(mountains||basin){
      eroded=1;
      const rock=arid?[0x987d60,0xb59472,0x756047,0x856653]:[0x666863,0x706c66,0x76786e,0x52605b];
      // Irregular overlapping rock ledges, with the tallest crags behind.
      for(let layer=0;layer<(sea?1:2);layer++){
        for(let x=-19;x<length+30;x+=r(12,23)){
          const radius=r(11,17),z=sea?r(64,88):layer?r(44,58):r(23,29);
          const h=(sea?r(12,28):layer?r(12,30):r(3,10))*(id===13?.56:1);
          lathe(x,z,[[-4,radius,.55],[h*.45,radius*.93,.68],[h*.83,radius*r(.59,.86),.85],[h,radius*.48,1.16],[h+.51,radius*.23]],pick(rock),8,r(-.75,.75),.21);
        }
      }
      if(!sea)for(let x=1;x<length;x+=r(2.4,6.7)){
        const z=r(5.1,15),size=r(.7,3.7);
        lathe(x,z,[[-.8,size,.54],[size*.65,size*.82],[size,size*.42,1.17]],pick(rock),6,0,.22);
      }
      eroded=0;
    }
    if(!sea){
      for(let x=5;x<length;x+=r(mountains?4:9,mountains?9:19)){
        if(arid&&rng()<.62)continue;
        const h=r(6.3,id===14||id===11?15:11),z=mountains?r(8,16):r(6.8,8.6);
        if(!mountains){
          block(x,-.12,z,6.3,.72,3.6,0x696c64);
          block(x,.6,z,6.67,.19,3.96,light);
          block(x,.79,z,6.18,.07,3.46,0x524b3a);
        }
        const y=mountains?-.42:.86;
        tree(x,y,z,h,mountains&&id!==14||id===14&&rng()<.34,id===14);
        for(let k=0;k<4;k++)shrub(x+r(-2.1,2.1),y,z+r(-1.2,1.2),r(.8,2.35));
        if(mountains&&!arid&&rng()<.65)tree(x+2.7,-.5,r(15,29),r(9,20),true);
      }
    }
    if(city){
      let x=-8;
      while(x<length+10){
        const W=r(14,25),mid=x+W/2;
        const H=id===0?r(18,63):id===9?r(9,20):r(8,16);
        tower(mid,r(34,42),H,W,id===0);x+=W+r(3,9);
      }
      if(id!==0&&side%2===0)landmark(length*(side?.32:.67),23);
      if(id===0&&side%2===1){
        block(length/2,13,24,length,1.8,7,light);
        block(length/2,12.68,21,length,.41,.64,0x268683);
        for(let j=12;j<length;j+=27){
          block(j,-.4,24,2.33,13.4,2.8,gray);
          for(const s of [-1,1])beam([j,8,24],[j+s*6.3,13,24],.76,light);
        }
      }
    }
    if(id===3){
      for(let x=17;x<length-5;x+=48){
        chimney(x,37,r(25,54));tube(x+10,-.7,31,6.5,18,gray);
        for(const z of [4,12,16])tube(x+10,z,31,6.86,.78,light);
        block(x,8,28,49,1.4,1.26,iron);
      }
      if(side===1)crane(length/2,22,-1);
    }
    if(dock){
      for(let x=27;x<length-17;x+=81){
        block(x,-2.1,29,48,2.1,23,gray);crane(x,29,side<2?1:-1);
      }
      if(side%2===0){
        block(length*.39,-3,62,113,7,17,iron);
        block(length*.39,3.92,62,113,.51,17,signal);
        for(let j=-4;j<=4;j++)for(let k=0;k<(j%2===0?3:2);k++)
          block(length*.39+j*11.6,4.42+k*2.8,61,11.45,2.78,9,pick([rust,glass,gray,amber]));
      }
    }
    if(id===6)for(let j=0;j<3;j++)antenna(length*(.17+j*.33),21);
    if(id===7||id===11){
      if(side===1||side===3)control(length*(side===1?.31:.65),27);
      if(side%2===0)for(let j=0;j<length;j+=32){
        const x=j+15;
        block(x,11,28,32,2,9,cream);block(x,9.67,28,32,1.33,7,glass);
        beam([x,-1,27],[x-9,10,27],.77,gray);
        beam([x,-1,27],[x+9,10,27],.77,gray);
      }
    }
    if(basin&&side%2===0){
      const spacing=id===15?64:53;
      for(let x=21;x<length;x+=spacing){
        power(x,41);
        if(id===8&&x+spacing<length)for(const j of [-10,10]){
          for(let k=0;k<6;k++){
            const end=t=>[x+j+t*spacing,40.2-5.6*sin(t*PI),41];
            beam(end(k/6),end((k+1)/6),.091,ink,.091,4);
          }
        }
      }
    }
    if(id===13)for(let j=0;j<3;j++)rotor(length*(.17+j*.31),r(32,45));
    if(id===14&&side===2)crane(length*.48,25,1);
  }
  function finish(src,leaves){
    if(!src.i.length)return;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(src.p,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(src.rgb,3));
    geo.setIndex(src.i);geo.computeVertexNormals();geo.computeBoundingSphere();
    geo.setAttribute('uv',new T.Float32BufferAttribute(src.uv,2));
    const mat=leaves?new T.MeshBasicMaterial({vertexColors:true,map:leafTexture(),alphaTest:.38,side:T.DoubleSide}):surface();
    const mesh=new T.Mesh(geo,mat);
    mesh.name=leaves?'Tree canopies':'Architecture and terrain';
    mesh.renderOrder=leaves?3:2;g.add(mesh);
  }
  finish(hard,false);finish(soft,true);scene.add(g);return g;
}
