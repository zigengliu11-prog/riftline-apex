import * as T from 'three';

// Reusable 384px manufactured surfaces. Fine mesh, stencils and
// recessed screw heads live in an atlas instead of thousands of tiny meshes.
const black=0x1c2630,dark=0x323f4e,gum=0x101927,alloy=0x788997,lip=0xb9c6cb,
  amber=0xffb324,white=0xf2f1de,blue=0x356897,red=0xbf412f,cyan=0x55edff;
const sides=[-1,1];
let textureSource;
function stamp(){
  if(textureSource)return textureSource;
  const img=document.createElement('canvas'),S=384;
  img.width=img.height=S*4;
  const c=img.getContext('2d',{willReadFrequently:true});
  let state=56;
  const rand=()=>((state=Math.imul(1664525,state)+1013904223|0)>>>0)/4294967296;
  function rect(x,y,w,h,k){c.fillStyle=k;c.fillRect(x,y,w,h)}
  function poly(points,k){
    c.fillStyle=k;c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
    c.closePath();c.fill();
  }
  function line(x,y,X,Y,k,d=1){
    c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=k;c.lineWidth=d;c.stroke();
  }
  function ring(x,y,r,k){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=k;c.fill();
  }
  function screw(x,y){
    ring(x,y,6,'#313a42');ring(x,y+1,4.1,'#bcc1bf');ring(x,y,.9,'#1b1d22');
    line(x-2.8,y-2,x+2.8,y+2,'#252d34',1.8);
  }
  function caption(str,x,y,size,ink='#f4eee1'){
    c.fillStyle=ink;c.font='900 '+size+'px Arial';c.fillText(str,x,y);
  }
  function recess(x,y,w,h){
    rect(x-2,y-1,w+4,h+4,'#e4e5e7');rect(x,y,w,h,'#212932');rect(x+4,y+6,w-8,h-10,'#5a656f');
  }
  for(let slot=0;slot<16;slot++){
    c.save();c.translate(S*(slot%4),S*(slot>>2));c.beginPath();c.rect(0,0,S,S);c.clip();
    const base=c.createLinearGradient(0,0,S*.16,S);
    base.addColorStop(0,'#eaeaea');base.addColorStop(.19,'#f9f9f9');base.addColorStop(.88,'#dadada');base.addColorStop(1,'#c3c3c3');
    rect(0,0,S,S,base);
    if(slot===1){ // Stamped lozenges, recessed in a steel runway.
      rect(0,0,S,S,'#292f39');rect(5,6,374,372,'#626e7a');
      for(let i=0;i<14;i++)for(let j=0;j<22;j++){
        const x=i*26+19,y=j*16+19,d=(i+j)%2?4:-4;
        line(x-7,y+d+2,x+7,y-d+2,'#252e33',4.5);
        line(x-7,y+d,x+7,y-d,'#9ea8ae',4.5);
        line(x-5,y+d-1,x+5,y-d-1,'#c2c9ce');
      }
    }
    if([2,3,4,5,6,7,9,11,13,14,15].includes(slot)){
      rect(0,0,S,5,'#111925');rect(0,S-4,S,4,'#56636e');
      rect(0,0,5,S,'#3d434d');rect(S-6,0,6,S,'#444b52');
      rect(6,8,S-12,3,'#fff');rect(6,9,3,367,'#fff');
    }
    if(slot===2||slot===11){ // Flush service panel with quarter-turn locks.
      for(const x of [32,329])for(const y of [23,342]){
        recess(x,y,22,18);rect(x+6,y+9,10,4,'#c0c2c5');
      }
      rect(140,35,104,14,'#464646');rect(147,36,90,4,'#707070');
      if(slot===11){
        rect(40,110,304,158,'#353c41');rect(45,115,294,148,'#788794');
        caption('LIFT  HERE',65,188,44);caption('HYDRAULIC  /  740',68,224,26);
        for(let j=0;j<9;j++)rect(227+j*12,242,5,13,'#e2ebec');
      }
    }
    if(slot===3||slot===7){ // Louvered heat exchanger, shadowed inner edge.
      const l=slot===3?29:21;
      recess(l,l,S-2*l,S-2*l);rect(l+5,l+7,S-2*l-10,S-2*l-13,'#111924');
      for(let x=l+12;x<S-l-8;x+=7)line(x,l+8,x,S-l-7,'#27313b',2);
      const gap=slot===3?17:32;
      for(let y=l+11;y<S-l-9;y+=gap){
        rect(l+6,y,S-2*l-12,gap*.51,'#42505e');rect(l+6,y,S-2*l-12,3,'#8f9caa');
        rect(l+6,y+gap*.5,S-2*l-12,3,'#0c111a');
      }
      for(const x of [117,264]){
        rect(x,l+5,10,S-2*l-10,'#182430');rect(x,l+5,6,S-2*l-10,'#627482');
      }
    }
    if(slot===4||slot===13){
      rect(0,0,S,S,slot===4?'#132332':'#b0b1af');
      for(let x=-300;x<400;x+=106)poly([[x,380],[x+50,380],[x+336,4],[x+286,4]],slot===4?'#ffbf34':'#f1f3f4');
    }
    if(slot===5){
      rect(20,24,342,331,'#233241');rect(26,29,330,320,'#697b89');
      caption('R I F T   //   07',50,95,36);
      caption('R-7',51,237,120);rect(52,261,273,4,'#e3ede8');
      caption('SERVICE   HATCH',52,314,29,'#fff091');
    }
    if(slot===6){ // Rolled armor, subtle pressed-in panel detail.
      for(const x of [12,364])rect(x,45,5,294,'#919396');
      for(const x of [48,310]){
        rect(x,345,25,13,'#5e6266');rect(x+2,346,19,4,'#dce0e0');
      }
      rect(41,25,68,5,'#696d6f');rect(41,34,27,3,'#82888b');
    }
    if(slot===8){
      const sky=c.createLinearGradient(0,0,0,S);
      for(const [at,k] of [[0,'#0e171f'],[.15,'#203444'],[.58,'#6790a9'],[.63,'#263f54'],[1,'#0e1824']])sky.addColorStop(at,k);
      rect(0,0,S,S,sky);
      poly([[0,208],[80,131],[113,178],[121,152],[219,225],[294,182],[384,219],[384,384],[0,384]],'#18293a');
      poly([[50,0],[153,0],[340,384],[237,384]],'#eaf8ff19');
      rect(0,0,S,10,'#111923');rect(0,368,S,16,'#070e13');
      line(0,340,220,164,'#161f27',5);line(100,160,294,160,'#172029',4);
    }
    if(slot===9){
      rect(27,18,328,348,'#233442');rect(34,24,316,336,'#909aa4');
      rect(48,51,112,13,'#e7edf4');rect(48,72,60,6,'#36424b');
      for(let y=168;y<317;y+=38){rect(57,y,266,15,'#1e2b34');rect(58,y+15,264,6,'#dbe4eb')}
      for(const x of [263,300])ring(x,58,9,x>275?'#efb52e':'#182331');
    }
    if(slot===10){
      rect(0,0,S,S,'#eff4f7');for(let y=20;y<S;y+=25)rect(0,y,S,4,'#d0e7e9');
    }
    if(slot===14){
      for(let x=-250;x<400;x+=85)poly([[x,366],[x+42,366],[x+300,13],[x+258,13]],'#353535');
    }
    if(slot===15){
      rect(17,21,350,342,'#182430');rect(31,43,322,289,'#3f4d59');
      caption('R  /  0 7',61,119,54);caption('HV-03',60,237,82);
      for(let i=0;i<11;i++)rect(60+i*24,281,14,23,i<3?'#5deaff':'#1b232b');
    }
    if(![0,8,10,12,13].includes(slot)){
      for(const x of [16,S-16])for(const y of [19,192,S-19])screw(x,y);
    }
    // Directional paint wear and short broken scratches, deterministic.
    if(slot!==10)for(let j=0;j<350;j++){
      const x=rand()*S,y=rand()*S,r=rand();
      line(x,y,x+(r*r*11+.4)*(rand()-.38),y+rand()*6,j%3?'#3b2d2424':'#ffefda49',.2+rand()*1.8);
    }
    c.restore();
  }
  const px=c.getImageData(0,0,img.width,img.height);
  for(let i=0;i<px.data.length;i+=4){
    const noise=(rand()-.5)*23+(rand()-.5)*11;
    px.data[i]+=noise;px.data[i+1]+=noise;px.data[i+2]+=noise;
  }
  c.putImageData(px,0,0);
  textureSource=img;return img;
}


// Build one indexed batch. Front-side triangles, no open-ended cylinders near
// the camera. UV direction is independent of the panel's winding.
function forge(){
  const p=[],n=[],uv=[],col=[],indices=[];
  const color=new T.Color(),u=new T.Vector3(),v=new T.Vector3();
  function face(points,tint,slot=0,flip=false){
    const [a,b,d]=points;
    u.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);v.set(d[0]-a[0],d[1]-a[1],d[2]-a[2]);u.cross(v).normalize();
    if(flip)u.negate();
    color.setHex(tint);
    if(tint===cyan)color.multiplyScalar(3.9);
    const index=p.length/3;
    for(let j=0;j<points.length;j++){
      const point=points[j];
      p.push(point[0],point[1],point[2]);n.push(u.x,u.y,u.z);col.push(color.r,color.g,color.b);
      const x=point[3]??Number(j===1||j===2),y=point[4]??Number(j>1);
      uv.push((slot%4+.008+x*.984)/4,1-((slot>>2)+.992-y*.984)/4);
    }
    for(let j=1;j+1<points.length;j++){
      if(flip)indices.push(index,index+j+1,index+j);else indices.push(index,index+j,index+j+1);
    }
  }
  function lid(x,y,z,w,d,c,slot=0){
    const a=x-w/2,b=x+w/2,l=z-d/2,r=z+d/2;
    face([[a,y,r],[b,y,r],[b,y,l],[a,y,l]],c,slot);
  }
  function flank(x,y,z,w,h,s,c,slot=0){
    face([[x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z]],c,slot,s<0);
  }
  function end(x,y,z,w,h,s,c,slot=0){
    face([[x,y,z-w/2],[x,y,z+w/2],[x,y+h,z+w/2],[x,y+h,z-w/2]],c,slot,s>0);
  }
  function box(x,y,z,w,h,d,c,slot=0){
    lid(x,y+h,z,w,d,c,slot);
    for(const s of sides){flank(x,y,z+d*s/2,w,h,s,c,slot);end(x+w*s/2,y,z,d,h,s,c,slot)}
  }
  // Side sheets may be raked, chamfered or inset. The lower and upper
  // rectangles each describe [height, length, width, corner cut, centre X].
  function hull(x,z,lo,hi,c,slot=0,corners=dark,cap=false){
    const ring=([y,w,d,r,offset=0])=>{
      const x0=x+offset-w/2,x1=x+offset+w/2,z0=z-d/2,z1=z+d/2;
      return [[x0+r,y,z0],[x1-r,y,z0],[x1,y,z0+r],[x1,y,z1-r],[x1-r,y,z1],[x0+r,y,z1],[x0,y,z1-r],[x0,y,z0+r]];
    };
    const L=ring(lo),H=ring(hi);
    for(let j=0;j<8;j++){
      const k=(j+1)%8;
      face([L[j],L[k],H[k],H[j]],j%2?corners:c,j%2?0:slot,true);
    }
    if(cap){
      face(H.map(([X,Y,Z])=>[X,Y,Z,(X-x-(hi[4]||0))/hi[1]+.5,.5-(Z-z)/hi[2]]),cap,0,true);
    }
  }
  function tube(a,b,r,c,count=7,R=r,caps=false){
    const A=new T.Vector3(...a),B=new T.Vector3(...b);
    const d=B.clone().sub(A).normalize();
    const X=new T.Vector3(0,Math.abs(d.y)<.85?1:0,Math.abs(d.y)<.85?0:1).cross(d).normalize();
    const Y=d.clone().cross(X),ends=[[],[]];
    for(let j=0;j<count;j++){
      const theta=j*2*Math.PI/count;
      const U=X.clone().multiplyScalar(Math.cos(theta)).addScaledVector(Y,Math.sin(theta));
      ends[0].push(A.clone().addScaledVector(U,r).toArray());ends[1].push(B.clone().addScaledVector(U,R).toArray());
    }
    for(let j=0;j<count;j++){
      const i=(j+1)%count;
      face([ends[0][j],ends[0][i],ends[1][i],ends[1][j]],c);
    }
    if(caps){face(ends[0],c,0,true);face(ends[1],c)}
  }
  function handle(x,y,z,len,h,r=.045){
    const points=[[-.5,0],[-.42,h*.87],[-.34,h],[.34,h],[.42,h*.87],[.5,0]].map(([i,j])=>[x+i*len,y+j,z]);
    for(let j=0;j<points.length-1;j++)tube(points[j],points[j+1],r,amber,6);
    for(const s of sides)box(x+s*.5*len,y-.025,z,.22,.085,.17,black);
  }
  function result(){
    const g=new T.BufferGeometry();
    for(const [name,array,size] of [['position',p,3],['normal',n,3],['uv',uv,2],['color',col,3]])g.setAttribute(name,new T.Float32BufferAttribute(array,size));
    g.setIndex(indices);return g;
  }
  return {face,lid,end,flank,box,hull,tube,handle,result};
}


function walkway(g,x,z,width,depth,y,color){
  const {box,lid}=g,half=Math.min(depth/2,1.51),slices=Math.max(1,Math.round(width/1.45)),length=width/slices;
  lid(x,y+.004,z,width-.005,half*2,black);
  for(let j=0;j<slices;j++){
    const xx=x-width/2+length*(j+.5);
    lid(xx,y+.012,z,length-.018,2*(half-.39),0xf2f3f3,j%13===4?5:1);
    for(const s of sides){
        lid(xx,y+.011,z+s*(half-.23),length-.022,.31,j%5===2?0xffffff:color,j%5===2?13:6);
      lid(xx,y+.015,z+s*(half-.41),length-.035,.055,j%5===0?amber:white);
    }
  }
  for(const s of sides){
    box(x,y+.003,z+s*(half-.045),width-.012,.027,.078,depth<4?amber:alloy);
    if(depth<4){
      for(let i=-1;i<=1;i++){
        const px=x+i*width*.32;
        box(px,y-.18,z+s*(half-.035),Math.min(width*.23,1.12),.16,.105,dark);
        lid(px,y+.034,z+s*(half-.045),Math.min(width*.23,.85),.081,cyan,10);
      }
    }
  }
}
function roof(g,b){
  const {face,lid,flank,box,handle,tube}=g;
  const {x,z,w,d}=b,y=b.y+b.h,color=z<29?red:blue,shade=z<29?0x8d3025:0x2a577c;
  walkway(g,x,z,w,d,y,color);
  if(d<8||w<14){
    // The full-width diaphragm on adjacent enclosed cars folds into a
    // corrugated expansion joint. Narrow catwalks use a stiff box truss.
    if(d>8)for(const s of sides){
      lid(x,y+.009,z+3.253*s,w-.008,3.48,black);
      for(let j=-3;j<=3;j++)box(x+j*.194,y+.01,z+3.25*s,.116,.04,3.43,alloy);
      lid(x,y+.052,z+4.68*s,w-.07,.46,white,4);
      box(x,y-.3,z+s*4.95,w,.32,.14,black,6);
    }
    if(w>7)for(const s of sides){
      for(const k of [-8,-4,0,4,8]){
        const a=x+k,Z=z+s*1.515;
        flank(a,y-.197,Z,3.23,.164,s,black,0);
        tube([a-1.42,y-.11,Z],[a+1.42,y-.11,Z],.049,lip,5);
        for(const i of sides){
          box(a+1.4*i,y-.216,Z,.272,.214,.133,alloy,6);
          flank(a+1.4*i,y-.15,Z+.071*s,.132,.07,s,cyan,10);
        }
        lid(a,y+.036,z+s*1.21,1.27,.33,white,4);
      }
    }
    return;
  }
  lid(x,y+.002,z,w-.003,9.95,black);
  for(const s of sides){
    const a=z+s*1.51;
    // Long composite panels. The ridge bends from near-horizontal through
    // three angles to meet the sidewall above the passenger doors.
    for(let j=0;j<10;j++){
      const px=x+w*((j+.5)/10-.5),W=w/10-.021;
      const paint=(j===0||j===9||j===4)?shade:color;
      lid(px,y+.011,a+s*1.26,W,2.49,j===4?alloy:paint,j%4===2?11:2);
      lid(px,y+.017,a+s*.22,W-.053,.077,white);
      lid(px,y+.019,a+s*.36,W-.053,.022,lip);
      if([1,4,7,9].includes(j)){
        lid(px,y+.022,z+3.12*s,W-.35,1.29,alloy,3);
      }
      if(j===2||j===6||j===8){
        lid(px,y+.026,z+3.64*s,.89,.187,0xa3abb2,4);
        for(const k of sides){
          const X=px+k*(W/2-.061);
          box(X,y+.02,z+s*2.04,.083,.027,.294,dark);
          lid(X,y+.05,z+s*2.04,.045,.163,lip);
        }
      }
      function band(r,Y,R,H,c,slot=0){
        face([[px-W/2,Y,z+s*r],[px+W/2,Y,z+s*r],[px+W/2,H,z+s*R],[px-W/2,H,z+s*R]],c,slot,s<0);
      }
      band(5.46,3.19,5.46,3.37,j%3===1?dark:paint,6);
      band(5.46,3.37,5.32,3.63,j%3===1?alloy:paint,6);
      band(5.32,3.63,5.05,3.89,j%3===1?dark:color,j%3===1?3:6);
      band(5.05,3.89,4.71,3.915,j%3===1?alloy:shade);
      band(4.71,3.915,4.02,3.913,paint,j%3===2?4:6);
      if(j%3===1)flank(px,3.245,z+s*5.469,.84,.051,s,cyan,10);
    }
    box(x,y+.018,z+s*4.032,w-.07,.025,.057,lip);
    box(x,3.16,z+s*5.329,w-.08,.073,.28,dark);
    // Recessed maintenance ladder on the long side plate, opposite the door.
    // Maximum projection is less than the camera's side clearance.
    const rack=x+(Math.round((x-20.5)/25)%2?-6.45:6.45);
    const Z=z+5.458*s;
    for(const h of sides){
      const X=rack+.37*h;
      tube([X,.36,Z],[X,3.2,Z],.042,amber,6);
      tube([X,3.2,Z],[X,3.87,Z-s*.214],.041,amber,6);
      tube([X,3.87,Z-s*.214],[X,3.965,Z-s*.785],.041,amber,6);
      for(const H of [.37,1.67,2.88])box(X,H,z+s*5.364,.124,.095,.224,alloy);
      box(X,3.918,Z-s*.79,.117,.065,.196,black);
    }
    for(let j=0;j<10;j++){
      const Y=.55+j*.343,A=Z-s*Math.max(0,Y-3.19)*.32;
      box(rack,Y,A,.715,.047,.059,j%3===0?amber:lip);
    }
    // Hollow steel grab rails are outside of the playable roof silhouette.
    for(const k of [-8.65,-2.35,4.5,9.35]){
      handle(x+k,3.89,z+5.05*s,1.55,.232);
      lid(x+k,3.931,z+4.72*s,1.62,.112,black);
    }
    for(const k of sides){
      const px=x+k*(w/2-.035);
      face([[px,3.188,z+4.9*s],[px,3.188,z+5.46*s],[px,3.37,z+5.46*s],[px,3.63,z+5.32*s],[px,3.89,z+5.05*s],[px,3.92,z+4.9*s]],dark,0,k*s>0);
    }
  }
}
function condenser(g,b){
  const {hull,flank,lid,box,end,tube}=g;
  const {x,z,w,d}=b,y=b.y+b.h;
  // All solids follow the collision mesh dimensions. The air intake and
  // return are raised by only a few centimetres to avoid clipping the player.
  hull(x,z,[b.y+.01,w+.32,d+.34,.17],[b.y+.15,w+.3,d+.3,.15],black,0,alloy);
  hull(x,z,[b.y+.15,w+.3,d+.3,.15],[y-.05,w+.14,d+.15,.088],0x7d898f,6,dark);
  hull(x,z,[y-.05,w+.14,d+.15,.09],[y+.046,w+.017,d+.024,.048],lip,0,alloy,alloy);
  lid(x,y+.05,z,w-.14,d-.1,0x90969c,3);
  lid(x,b.y+.019,z,w+.56,d+.56,black);
  for(const s of sides){
    const h=(b.h-.25);
    end(x+s*(w/2+.136),b.y+.173,z,d-.22,h,s,0x939a9e,7);
    flank(x,b.y+.176,z+s*(d/2+.152),w-.32,h,s,0xd9e3e7,7);
    box(x+s*(w/2-.2),b.y+.172,z,.12,h,d+.33,dark);
    const X=x+s*(w/2+.145);
    end(X,b.y+.094,z-.46,.22,.072,s,cyan,10);
    end(X,b.y+.094,z+.46,.22,.072,s,amber);
    for(const j of sides){
      const a=z+j*(d/2-.07);
      tube([X,b.y+.23,a],[X,y-.116,a],.041,amber,6,.041,true);
      const Y=b.y+.095,Z=z+j*(d/2+.172);
      flank(x+s*.81,Y,Z,.26,.049,j,cyan,10);
      lid(x+s*(w/2-.13),y+.062,z+j*.51,.17,.18,amber);
    }
  }
}
function steps(g,b){
  const {lid,end,face,flank}=g;
  const {x,z,w,d,h}=b;
  const hind=x-w/2-.007;
  // No rails above the walking surface: the player can jump in from either
  // side of the flight. Stringers follow the step silhouette below the lip.
  end(hind,h-.303,z,d-.02,.29,-1,0x465567,6);
  end(hind-.003,h-.233,z,d-.54,.114,-1,black);
  end(hind-.007,h-.19,z,.46,.026,-1,Math.round(h/.32)%2===0?cyan:alloy,10);
  lid(x,h+.008,z,w-.022,d-.01,dark);
  for(const s of sides){
    const Z=z+s*(d/2+.01);
    lid(x,h+.013,z+s*.481,w-.043,.939,white,1);
    lid(x,h+.016,z+s*(d/2-.126),w-.025,.212,white,4);
    end(hind-.01,h-.102,z+s*(d/2-.232),.35,.054,-1,white,4);
    flank(x,.011,Z,w-.018,h-.014,s,dark,6);
    if(h>.37){
      const P=x-w/2,Q=x+w/2;
      face([[P,h-.49,Z+s*.01],[Q,h-.17,Z+s*.01],[Q,h-.032,Z+s*.01],[P,h-.352,Z+s*.01]],amber,0,s<0);
    }
    if(h>1)flank(x,.16,Z+s*.006,.49,.58,s,alloy,7);
  }
  lid(x-w*.43,h+.021,z,.082,d-.047,amber);
}
function doors(g,m){
  const {box,tube,flank,handle}=g;
  for(const b of m.boxes){
    if(b.kind!=='beam'||b.y<2.61||b.w<3||b.w>4||b.d>.65)continue;
    const sign=Math.sign(b.z-(b.z<29?15:43)),z=b.z+sign*.361;
    // Hinge sleeves and blue status strips stay outside the jamb.
    for(const s of sides){
      const x=b.x+s*(b.w/2+.13);
      box(x,.065,z,.195,2.84,.21,dark,6);
      box(x,2.35,z+sign*.09,.22,.34,.114,black);
      flank(x,2.391,z+sign*.154,.118,.24,sign,cyan,10);
      const X=x+.23*s,Z=z+.156*sign;
      tube([X,.52,Z],[X,2.32,Z],.054,amber);
      tube([X,.3,Z-.128*sign],[X,.52,Z],.052,amber);
      tube([X,2.32,Z],[X,2.53,Z-.121*sign],.053,amber);
      for(const y of [.47,2.29])box(X,y,Z,.155,.087,.15,lip);
    }
  }
  // Side safety rails track all permanent gangway openings, including the
  // retracted boarding bridge. The live doors remain under the game logic.
  for(const z of [8,22,36,50]){
    const breaks=(z===8||z===50)?[[8.35,207.65]]:[[8.35,79.82],[86.18,99.82],[106.18,113.82],[120.18,148.82],[155.18,180.82],[187.18,207.65]];
    const sign=Math.sign(z-(z<29?15:43));
    for(const [l,r] of breaks){
      const N=Math.ceil((r-l)/4.2),step=(r-l)/N;
      tube([l,1.515,z],[r,1.515,z],.066,alloy,7,.066,true);
      for(let j=0;j<=N;j++){
        const x=l+j*step;
        box(x,1.317,z,.15,.26,.384,dark);
        if(j%2===0)tube([x-.15,1.515,z],[x+.15,1.515,z],.077,amber,6);
        if(j===N)continue;
        const X=x+.5*step;
        flank(X,.213,z+.172*sign,step-.26,1,sign,0x445566,6);
        flank(X,.21,z-.17*sign,step-.24,.89,-sign,0x37465a,6);
        const zo=z+.196*sign;
        for(const h of sides){
          const a=X+h*step*.35;
          flank(a,.321,zo,.32,.315,sign,0x9babb8,7);
          flank(a,1.098,zo,.186,.043,sign,lip);
        }
        box(X,.19,z+.215*sign,step-.36,.082,.111,black);
        flank(X,.418,z-.177*sign,1.07,.122,-sign,white,4);
        if(j%3===1)handle(X,1.47,z+sign*.085,1.19,.27,.039);
      }
    }
  }
}


function engine(g,z,sign){
  // A full cab extends beyond each end cap. The rear cab has auxiliary
  // controls so both sides of the map have a recognisable skyline.
  const {box,face,hull,tube,flank,lid,end,handle}=g;
  const seam=sign>0?208.25:7.75,color=z<29?red:blue;
  const X=d=>seam+d*sign,x=X(10.05);
  hull(x,z,[-2.58,19.96,12.9,1.8],[-.6,20,13.88,1.4],dark,3,black);
  hull(x,z,[-.6,20,13.88,1.4],[.29,20,13.51,1.5],black,6,alloy);
  hull(x,z,[.29,20,13.5,1.5],[3,18.25,12,2,-.79*sign],color,6,dark);
  hull(x,z,[3,18.25,12,2,-.79*sign],[3.83,16.4,10.6,1.68,-1.68*sign],color,2,lip,dark);
  const center=X(6.5);
  hull(center,z,[3.82,11.96,10.35,2],[4.42,11.94,10.12,1.8],dark,0,black);
  hull(center,z,[4.42,11.94,10.13,1.8],[5.12,11.1,9.64,1.5],color,6,dark);
  hull(center,z,[5.12,11.1,9.64,1.5],[7.17,9.34,8.48,1.28],black,0,alloy);
  hull(center,z,[7.17,9.53,8.65,1.38],[7.61,8.92,8.22,1.3],color,2,lip,alloy);
  const cab=X(6.5);
  for(const s of sides){
    // Raked grab posts and telescoping mirror struts define the outline
    // of the cab as seen from the train roof. Both rest on its outer lip.
    const roll=z+s*3.48;
    tube([X(.745),4.78,roll],[X(1.71),7.39,roll-s*.4],.092,black,8);
    tube([X(.915),5.25,roll-s*.073],[X(1.46),6.726,roll-s*.3],.097,amber,7);
    tube([X(1.925),6.83,roll],[X(1.76),7.16,z+s*5.04],.065,dark,6);
    tube([X(1.76),7.16,z+s*5.04],[X(1.76),6.24,z+s*5.04],.064,alloy,6);
    box(X(1.76),6.185,z+s*5.055,.25,.66,.33,black,6);
    end(X(1.624),6.24,z+s*5.055,.225,.537,-sign,0xbcd6de,8);
    end(X(1.621),6.247,z+s*5.055,.18,.045,-sign,cyan,10);
    // A pair of hydraulic clamps surround the service access plate. The
    // glazing gets a sun visor, independent of the metallic trim below it.
    box(X(1.73),7.12,z+s*1.61,.435,.106,3.16,black);
    end(X(1.493),7.123,z+s*1.61,2.77,.054,-sign,alloy);
    box(X(.718),4.55,z+s*1.905,.27,.425,2.05,dark,6);
    end(X(.569),4.637,z+s*1.905,1.84,.241,-sign,0xa9b5bf,7);
    box(X(.58),4.79,z+s*2.96,.25,.255,.34,black);
    end(X(.442),4.84,z+s*2.96,.24,.131,-sign,amber);
    // Sloped back windscreens and side windows with a metallic perimeter.
    for(const t of sides){
      const l=z+t*1.57;
      const x0=cab+s*5.507,x1=cab+s*4.777;
      face([[x0,5.32,l-1.43],[x0,5.32,l+1.43],[x1,6.99,l+1.32],[x1,6.99,l-1.32]],lip,0,s>0);
      face([[x0,5.44,l-1.33],[x0,5.44,l+1.33],[x1+s*.105,6.905,l+1.23],[x1+s*.105,6.905,l-1.23]],0xffffff,8,s>0);
      const px=cab+t*1.67;
      face([[px-1.58,5.29,z+s*4.801],[px+1.58,5.29,z+s*4.801],[px+1.43,7,z+s*4.338],[px-1.43,7,z+s*4.338]],lip,0,s<0);
      face([[px-1.47,5.4,z+s*4.789],[px+1.47,5.4,z+s*4.789],[px+1.31,6.9,z+s*4.387],[px-1.31,6.9,z+s*4.387]],white,8,s<0);
    }
    end(X(.36),3.91,z+2.44*s,1.43,.318,-sign,0x242d37);
    end(X(.334),3.96,z+2.44*s,1.28,.172,-sign,cyan,10);
    tube([X(3),3.44,z+5.56*s],[X(13),3.44,z+5.56*s],.134,black,8,.134,true);
    tube([X(4),3.44,z+5.56*s],[X(7),3.44,z+5.56*s],.155,alloy);
    for(let j=0;j<4;j++){
      const d=4+j*2.83,a=X(d),Z=z+6.42*s;
      flank(a,.64,Z,2.68,1.9,s,color,j===1?15:6);
      box(a,.53,Z,2.79,.13,.29,black);
      flank(a,.858,Z+.03*s,1.47,.82,s,alloy,7);
      tube([a,-2.07,z+6.31*s],[a,-2.07,z+7.12*s],.86,black,14,.83,true);
      tube([a,-2.07,z+7.12*s],[a,-2.07,z+7.23*s],.56,alloy,12,.56,true);
      tube([a,-2.07,z+7.23*s],[a,-2.07,z+7.36*s],.28,lip,8,.28,true);
    }
    for(let j=0;j<3;j++)handle(X(3.9+j*2.7),7.61,z+s*3.76,1.38,.24);
    handle(X(14.46),3.84,z+s*3.88,1.67,.33,.068);
    // Exposed hydraulics below the cab, with four brushed-metal sleeves.
    tube([X(.25),.2,z+s*5.54],[X(.25),3.5,z+s*5.54],.174,dark,8);
    tube([X(.25),1.6,z+s*5.54],[X(.25),2.7,z+s*5.54],.186,lip,8);
    tube([X(.25),.28,z+s*5.54],[X(.25),1.56,z+s*5.54],.236,amber,9);
    box(X(5.5),7.61,z+s*2.94,4,.14,.76,dark,7);
  }
  box(X(.68),4.41,z,.315,.645,1.48,black,6);
  end(X(.504),4.46,z,1.376,.54,-sign,white,15);
  end(X(.513),3.46,z,3.7,.255,-sign,0xffebba,4);
  end(X(.479),3.9,z,2.45,.475,-sign,alloy,7);
  // Roof comms mast, with a lattice scanning antenna and small ID lights.
  const p=X(6.9);
  tube([p,7.59,z],[p,7.94,z],1.68,black,12,1.52,true);
  tube([p,7.94,z],[p,9.3,z],.48,alloy,8,.41,true);
  tube([p,8.58,z],[p,8.88,z],.74,dark,10,.75,true);
  box(p,9.15,z,.66,1.77,2.25,dark,7);
  end(X(6.55),9.35,z,1.89,1.31,-sign,0x98b8ca,9);
  for(const s of sides){
    tube([p,9.02,z+s*2.69],[p,10.96,z+s*2.69],.073,lip);
    tube([p,9.97+s*.98,z-2.69],[p,9.97+s*.98,z+2.69],.091,alloy);
    const px=X(3.87);
    tube([px,7.61,z+s*2.32],[px,8.7,z+s*2.32],.138,alloy);
    tube([px,8.68,z+s*2.32],[px,10.8,z+s*2.32],.055,dark);
    tube([px,10.8,z+s*2.32],[px,10.998,z+s*2.32],.08,cyan);
  }
  for(let i=-5;i<=5;i++)tube([p,9,z+i*.45],[p,10.94,z+i*.45],.032,alloy,5);
  for(let y=9.36;y<=10.8;y+=.31)tube([p,y,z-2.69],[p,y,z+2.69],.035,dark,5);
}
function alloyFinish(){
  const map=new T.CanvasTexture(stamp());
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const mat=new T.MeshPhongMaterial({map,vertexColors:true,shininess:32,specular:0x4a535c});
  // Approximate the broad sunlit horizon reflection as a grazing highlight
  // without a cubemap render or an additional full-screen pass.
  mat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      float fres=1.0-saturate(dot(normal,normalize(vViewPosition)));
      vec3 env=vec3(.62,.8,1.) * (fres*fres*.21+.018);
      outgoingLight+=env*(.4+.5*diffuseColor.rgb);
      outgoingLight+=max(vec3(0.),diffuseColor.rgb-1.)*.64;
      #include <opaque_fragment>
    `);
  };
  return mat;
}
export function rollingStock(scene,m){
  const g=forge();
  for(const o of m.boxes){
    if(o.kind==='step')steps(g,o);
    if(o.kind==='deck'&&o.y>=3.5&&o.d>=2.45)roof(g,o);
    if((o.kind==='cover'||o.kind==='cargo')&&o.y>=3.8)condenser(g,o);
  }
  doors(g,m);
  for(const z of [15,43])for(const s of sides)engine(g,z,s);
  const geo=g.result(),mat=alloyFinish();
  const mesh=new T.Mesh(geo,mat);mesh.receiveShadow=true;mesh.raycast=()=>{};
  scene.add(mesh);
}

