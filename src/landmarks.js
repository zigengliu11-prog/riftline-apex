// Silhouette and detail pass for the 15 non-rail arenas. All playable collision
// belongs to the level definitions. These meshes wrap existing hard geometry,
// hang from overhead infrastructure or sit in the sky. Only moving assemblies are animated.
import * as T from 'three';
const {PI,sin,cos,hypot}=Math,TAU=PI*2,signs=[-1,1];
const ink=0x182334,steel=0x516272,alloy=0x94a7b2,snow=0xe5e6de,blue=0x23608c,
      teal=0x167684,sun=0xf5ae27,orange=0xe66325,red=0xbb352d,glass=0x19374e,
      gold=0xb4803c,lamp=-0xffc56a,ice=-0x82edff,warning=-0xff603c;
export function landmarks(scene,map,pal){
  const id=map.id;
  if(id===4)return;
  const buffers=[0,1,2,3].map(()=>({p:[],c:[],i:[]})),colors=new Map();
  let X=0,Z=0,C=1,S=0,base=0;
  function frame(x,z,angle,fn){
    X=x;Z=z;C=cos(angle);S=sin(angle);fn();X=Z=S=0;C=1;
  }
  function face(a,b,c,d,k){
    const o=buffers[base+(+(k<0))],j=o.p.length/3;
    let rgb=colors.get(k);
    if(!rgb){rgb=new T.Color(Math.abs(k));colors.set(k,rgb)}
    for(const p of d?[a,b,c,d]:[a,b,c]){
      o.p.push(X+C*p[0]-S*p[2],p[1],Z+S*p[0]+C*p[2]);
      o.c.push(rgb.r,rgb.g,rgb.b);
    }
    o.i.push(j,j+1,j+2);if(d)o.i.push(j,j+2,j+3);
  }
  function box(x,y,z,w,h,d,k){
    const a=x-w/2,b=x+w/2,l=y-h/2,t=y+h/2,f=z-d/2,r=z+d/2;
    const A=[a,l,f],B=[b,l,f],D=[a,l,r],E=[b,l,r],F=[a,t,f],G=[b,t,f],H=[a,t,r],I=[b,t,r];
    face(D,E,I,H,k);face(B,A,F,G,k);face(A,D,H,F,k);face(E,B,G,I,k);
    face(F,H,I,G,k);face(A,B,E,D,k);
  }
  // Oriented tapered pipe. Low segment counts also make structural profiles.
  function rod(a,b,r,k,n=6,q=r,caps=true){
    let x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],d=hypot(x,y,z);if(d<.00001)return;
    x/=d;y/=d;z/=d;
    const s=hypot(x,z),u=s>.00001?z/s:1,v=s>.00001?-x/s:0;
    const hx=y*v,hy=z*u-x*v,hz=-y*u;
    let p0,p1;
    for(let i=0;i<=n;i++){
      const ang=TAU*i/n,U=cos(ang),V=sin(ang),dx=U*u+V*hx,dy=V*hy,dz=U*v+V*hz;
      const m=[a[0]+dx*r,a[1]+dy*r,a[2]+dz*r],p=[b[0]+dx*q,b[1]+dy*q,b[2]+dz*q];
      if(i){face(p0,m,p,p1,k);if(caps){face(a,m,p0,null,k);face(b,p1,p,null,k)}}
      p0=m;p1=p;
    }
  }
  const bar=(p,q,r,k)=>rod(p,q,r,k,5,r,false);
  const post=(x,y,z,r,h,k,n=12,q=r)=>rod([x,y,z],[x,y+h,z],r,k,n,q);
  function truss(x1,x2,y,z,h,n,k){
    box((x1+x2)/2,y,z,x2-x1,.27,.31,k);box((x1+x2)/2,y+h,z,x2-x1,.27,.31,k);
    for(let i=0;i<n;i++)bar([x1+i*(x2-x1)/n,y+i%2*h,z],[x1+(i+1)*(x2-x1)/n,y+(1-i%2)*h,z],.17,k)
  }
  function cable(a,b,dip,r,k=ink,n=14){
    const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-4*dip*t*(1-t),a[2]+(b[2]-a[2])*t];
    for(let i=0;i<n;i++)bar(at(i/n),at((i+1)/n),r,k);
    return at;
  }
  // Chamfered vehicle cross-sections along X.
  function body(x,y,z,w,h,d,k){
    const W=w/2,H=h/2,D=d/2,ed=Math.min(H,D)*.37;
    const corners=[[-D+ed,-H],[D-ed,-H],[D,-H+ed],[D,H-ed],[D-ed,H],[-D+ed,H],[-D,H-ed],[-D,-H+ed]];
    let prev;
    for(let i=0;i<=8;i++){
      const [dz,dy]=corners[i%8],a=[x-W,y+dy,z+dz],b=[x+W,y+dy,z+dz];
      if(prev){face(prev[0],a,b,prev[1],k);face([x-W,y,z],a,prev[0],null,k);face([x+W,y,z],prev[1],b,null,k)}
      prev=[a,b]
    }
  }
  if(id===0){
    // Sky tram, crossing diagonally above the two shopping promenades.
    frame(120,84,.46,()=>{
      for(const s of signs){
        const x=s*146;
        box(x,13,0,4,27,4,steel);box(x,26.5,0,6,2,8,snow);
        box(0,29,s*1.4,300,.47,.48,ink);
        box(0,28.78,s*1.4,299,.11,.16,ice);
        bar([x,25,0],[s*123,29,0],.62,alloy);
      }
      box(0,28.92,0,300,1.2,2.55,alloy);
      for(let j=-2;j<=2;j++){
        base=2;
        const x=j*15.7;
        body(x,31.57,0,15.27,3.75,4.3,snow);
        box(x,29.73,0,14.1,.52,3.28,steel);
        box(x,33.57,0,8,.46,2.94,alloy);
        for(let l=-3;l<=3;l++)box(x+l*.85,33.83,0,.43,.085,2.88,steel);
        for(const s of signs){
          box(x,31.72,s*2.15,15.28,1.36,.07,glass);
          box(x,30.81,s*2.152,15.28,.36,.08,teal);
          box(x,32.37,s*2.203,15.03,.054,.055,ice);
          for(let i=-4;i<=4;i++){
            if(Math.abs(i)===3){
              box(x+i*1.55,31.42,s*2.201,1.59,2.36,.12,teal);
              box(x+i*1.55,31.8,s*2.273,1.19,1.29,.05,glass);
              box(x+i*1.55,31.44,s*2.31,.069,2.31,.036,ink)
            }else box(x+i*1.55,31.73,s*2.195,.15,1.4,.038,snow);
          }
        }
        if(j<2)box(x+7.86,31.64,0,.49,3.14,3.91,steel);
        else box(x+7.66,31.78,0,.07,1.5,3.43,glass);
      }
    });
    base=0;
    // Blue-green window fins on the two existing residential spines.
    for(const s of signs)for(const f of signs){
      const x=120+s*24,z=84+s*4;
      box(x+f*4.54,13,z,.1,16.37,.95,teal);
      for(let k=-3;k<=3;k++)box(x+f*4.54,12.92,z+k*2.18,.08,16.77,.12,alloy);
      for(let k=0;k<5;k++)box(x+f*4.61,5.46+k*3.49,z,.06,.08,1.6,ice);
    }
  }
  if(id===1){
    // Magnetic bearing and instrument bays on the underside of the lab ceiling.
    for(const [x,z,r] of [[17,83,5.1],[179,73,5.1],[98,78,9],[65,78,5.6],[131,78,5.6]]){
      post(x,8.26,z,r,.21,steel,32);post(x,8.12,z,r*.69,.14,ink,32);
      post(x,7.93,z,r*.23,.23,alloy,16);post(x,7.87,z,r*.165,.06,ice,16);
      for(let i=0;i<24;i++){
        const at=(u,R,y)=>[x+r*R*cos(u*TAU/24),y,z+r*R*sin(u*TAU/24)];
        bar(at(i,.9,8.01),at(i+1,.9,8.01),.24,ink);
        bar(at(i+.04,.87,7.82),at(i+.92,.87,7.82),.098,i%6?ice:lamp);
        bar(at(i,.38,8.01),at(i+1,.38,8.01),.11,alloy);
        if(i%2===0)bar(at(i,.45,8.08),at(i,.95,8.07),.18,snow);
      }
    }
    for(const s of signs){
      const x=98+s*81,z=78-s*19.55;
      for(let i=-3;i<=3;i++){
        const a=x+i*1.5;
        box(a,5.5,z,1.24,3.25,.09,steel);box(a,5.44,z+s*.08,1.12,2.9,.1,glass);
        for(let k=0;k<7;k++)box(a,4.46+k*.33,z+s*.136,.8,.087,.024,(i+k)%4?teal:ice);
      }
    }
  }
  if(id===2){
    // A broken habitat in low orbit, visible above both launch bays.
    frame(140,88,.37,()=>{
      const at=(a,r,d)=>[d,80+r*sin(a),r*cos(a)];
      for(let i=0;i<48;i++){
        if(i>2&&i<7||i>23&&i<26||i===39)continue;
        const a=i*TAU/48,b=(i+1)*TAU/48;
        rod(at(a,54,0),at(b,54,0),3.3,i%5?alloy:orange,8);
        for(const s of signs){
          bar(at(a,50,3*s),at(b,50,3*s),.58,steel);
          bar(at(a,51,3*s),at(b,51,3*s),.21,i%4?ice:lamp);
          if(i%2===0)bar(at(a,49,s*3),at(a,56,s*3),.96,ink)
        }
        if(i%8===0)bar(at(a,54,0),at(a,5,0),.66,alloy);
      }
      rod([-27,80,0],[27,80,0],7,alloy,16);
      for(const x of [-24,-17,17,24])rod([x-1,80,0],[x+1,80,0],7.42,ink,16);
      for(const s of signs){
        box(0,80,80*s,1.6,2,54,steel);
        for(let j=0;j<8;j++){
          const z=s*(65+j*5.75);
          box(0,80,z,.6,29,5.43,0x263e76);
          box(0,80,z-s*2.74,1,29,.2,alloy);
          for(const y of [69,73,77,83,87,91])box(0,y,z,.78,.09,5.45,0x7397bd)
        }
      }
    });
  }
  if(id===3){
    // Hydraulic manipulators attached to the crossheads above the lifting yard.
    for(const s of signs)frame(150+86*s,100-55*s,s<0?0:PI,()=>{
      for(const i of signs){
        const x=i*9.9;
        box(x,13.48,0,3,.95,2.58,steel);
        const A=[x,15,0],B=[x+i*4.6,20,.6],C=[x-i*2,23.4,2],D=[x-i*4,20.2,2];
        for(const [l,r]of [[A,B],[B,C],[C,D]]){
          rod(l,r,.88,orange,6,.59);
          rod([l[0],l[1]-.64,l[2]-.44],[r[0],r[1]-.64,r[2]-.44],.21,steel,8);
        }
        for(const p of [A,B,C,D]){
          const [x,y,z]=p;
          rod([x,y,z-1],[x,y,z+1],1.23,ink,12);
          rod([x,y,z-1.08],[x,y,z+1.08],.87,sun,12);
          rod([x,y,z-1.2],[x,y,z+1.2],.39,steel,10)
        }
        for(const k of signs){
          const at=D[0]+k*1.12;
          bar(D,[at,18.9,2],.33,steel);bar([at,18.9,2],[at-k*.47,17.4,2],.24,ink)
        }
        for(let j=0;j<6;j++)box(i*11.34,1.3+j*1.44,0,.12,.35,2.49,j===5?lamp:orange);
      }
      truss(-10,10,12.12,.3,1.72,10,sun);
      for(let j=-2;j<=2;j++)box(j*4,9.96,0,2,.11,1,lamp);
    })
  }
  if(id===5){
    // Twin cable-stayed derricks, supported on the four real gantry legs.
    for(const s of signs)frame(140+18*s,91,PI/2,()=>{
      for(const k of signs){
        const x=k*15;
        rod([x,20,0],[k*9,37,0],1.34,orange,6,.77);
        box(k*9,37,0,2.7,2.33,2.5,steel);
        box(k*9,38.4,0,1.82,.45,1.4,warning);
        for(let j=0;j<4;j++){
          const a=18+j*5.3;
          bar([k*9,37,.6],[k*a,21.4,.6],.098,ink);
          bar([k*9,37,-.6],[k*a,21.4,-.6],.098,ink)
        }
        for(let h=3.3;h<13;h+=2.53)box(x,h,0,3.07,.54,2.58,orange);
        box(x,15.83,0,3.12,1.21,2.63,glass);
        box(x,16.61,0,3.18,.17,2.73,ice)
      }
      truss(-9,9,34.7,0,2.2,8,orange);
      for(const i of signs)truss(-40,40,20.12,i*.94,1.74,32,orange);
      for(let i=-8;i<=8;i++)box(i*4.72,20.06,0,.45,.28,2.3,steel);
      box(35,19.01,0,5,2.1,3.1,orange);box(35,19.38,0,5.12,.93,3.21,glass);
      for(let i=-1;i<=1;i++)box(35+i*1.89,19.34,0,.18,1.41,3.29,steel)
    })
  }
  if(id===6){
    // Struts and feed assemblies fitted to the map's stepped receiver surfaces.
    for(const [x,z]of [[52,23],[20,70],[83,72],[221,134]]){
      for(let i=0;i<36;i++){
        const at=j=>[x+10.4*sin(TAU*j/36),16.61,z+10.4*cos(TAU*j/36)];
        bar(at(i),at(i+1),.32,i%3?alloy:snow);
        if(i%3===0)bar([x,10.88,z],at(i),.21,steel);
        if(i%9===1)bar(at(i),[x,21.76,z],.135,ink)
      }
      post(x,21.5,z,1.52,1.11,snow,16,.84);
      post(x,22.61,z,.79,.57,orange);post(x,23.18,z,.44,.21,warning);
    }
    for(const [x,z]of [[122,63],[217,180]]){
      for(const s of signs){
        for(let j=0;j<5;j++){
          bar([x-1.29,12+j*2.48,z+s*1.35],[x+1.29,14.46+j*2.48,z+s*1.35],.13,alloy);
          bar([x+1.29,12+j*2.48,z+s*1.35],[x-1.29,14.46+j*2.48,z+s*1.35],.13,alloy);
        }
        for(let h=10;h<=22;h+=6)box(x,h+.09,z+s*.34,8,.27,.09,orange);
      }
      post(x,28.4,z,.37,10,steel,8,.1);
      for(let h=29;h<38;h+=2.4)post(x,h,z,.4,.9,red,8,.32);
      post(x,38.41,z,.29,.48,warning)
    }
  }
  if(id===7){
    // A four-engine high-wing transport on approach, in contrast to the open
    // cargo bays below. Fuselage rings, nacelles, sweep and split tail surfaces.
    frame(153,101,.97,()=>{
      base=2;
      const Y=39;
      const stations=[[-27,.4,-.52],[-25,2.12,-.38],[-21,3.43,0],[-18,3.67,0],[9,3.67,0],[16,3.01,.56],[22,1.63,1.75],[27,.65,2.41]];
      const point=(i,j)=>{const [x,r,h]=stations[i];return [x,Y+h+sin(j*PI/8)*r,cos(j*PI/8)*r]};
      for(let i=0;i<stations.length-1;i++)for(let j=0;j<16;j++){
        const a=point(i,j),b=point(i,j+1),c=point(i+1,j+1),d=point(i+1,j);
        face(a,b,c,d,i===1&&j>0&&j<7?glass:j>=8?steel:j===0||j===7?blue:snow)
      }
      for(const s of signs){
        const wing=[[ -10,Y+2.17,s*2],[1.88,Y+4.5,s*29],[5.11,Y+4.52,s*29],[5,Y+2.17,s*2]];
        const low=wing.map(v=>[v[0],v[1]-.85,v[2]]);
        face(...wing,snow);face(...low,alloy);
        for(let i=0;i<4;i++)face(wing[i],wing[(i+1)%4],low[(i+1)%4],low[i],i===0?steel:blue);
        face([18,Y+3,s*.34],[24,Y+4,s*12],[27,Y+4,s*12],[25,Y+3,s*.34],snow);
        for(let n=0;n<2;n++){
          const x=-7+n*4,z=(10+n*9.6)*s,y=Y-.38+n*.84;
          rod([x-3,y,z],[x+3,y,z],1.84,snow,16,1.33);
          rod([x-3.1,y,z],[x-2.77,y,z],1.72,ink,16);
          rod([x+2.8,y,z],[x+4.36,y,z],1.32,steel,14,.87);
          box(x,y+1.81,z,3.72,1.58,.68,steel);
        }
        box(4,Y+4,s*28.97,.62,.44,.41,s<0?ice:warning);
        for(let j=-5;j<=5;j++)box(j*2-3,Y+.44,s*3.64,.48,.54,.11,glass);
      }
      face([13,Y+2,0],[21,Y+13,0],[25,Y+13,0],[26,Y+2,0],blue);
      face([20,Y+11,.02],[21,Y+13,.02],[25,Y+13,.02],[25.2,Y+11,.02],orange);
    });
    base=0;
    for(const [x,z]of [[62,53],[259,56],[61,156],[256,155]]){
      for(const s of signs){
        const y=2.68,v=z+s*12;
        rod([x-6.57,y,v],[x-6.49,y,v],1.19,alloy,16);
        rod([x-6.64,y,v],[x-6.57,y,v],.97,ink,16);
        for(let j=0;j<10;j++)bar([x-6.67,y,v],[x-6.67,y+.86*sin(j*PI/5),v+.86*cos(j*PI/5)],.054,steel);
        for(const dx of [-5,0,4,12])box(x+dx,2.69,z+s*4.42,.92,.77,.13,glass);
      }
    }
  }
  if(id===8){
    // Pressurised penstocks and lifting wheels spanning the three spillways.
    for(const s of signs){
      const x=144+s*20;
      for(const z of [42,104,166]){
        box(x+s*3.04,14.36,z,.17,1.39,32.42,steel);
        for(let j=-3;j<=3;j++)box(x+s*3.16,14.45,z+j*4.5,.15,.46,3.44,j%2?ice:sun);
        for(const k of signs){
          const u=z+k*14;
          box(x+s*1.25,7.26,u,.18,9.8,3.94,blue);
          for(let n=0;n<5;n++)box(x+s*1.39,n*2.2+3.16,u,.18,.53,3.85,alloy)
        }
      }
      for(const z of [12,73,135,196]){
        const a=144+s*15;
        for(const q of signs){
          const at=z+q*4.23;
          post(a,16.7,at,2.17,5.38,teal,16);
          for(let j=0;j<4;j++)post(a,16.71+j*1.64,at,2.36,.32,alloy,16);
          rod([a,22,at],[a,22,z+q*1.35],2.17,teal,16);
        }
        box(a,22,z,5.38,5.38,4.13,steel);
        rod([a+s*2.61,22,z],[a+s*2.95,22,z],1.84,orange,20);
        rod([a+s*2.99,22,z],[a+s*3.27,22,z],1.41,ink,16);
        for(let j=0;j<8;j++)bar([a+s*3.3,22,z],[a+s*3.3,22+1.5*cos(j*PI/4),z+1.5*sin(j*PI/4)],.11,sun)
      }
    }
  }
  if(id===9){
    // Four inset clock faces at the top of the existing campanile.
    for(let f=0;f<4;f++)frame(120,106,f*PI/2,()=>{
      const dx=f%2?5.5:6;
      const dial=(a,r,d)=>[dx+d,16.5+r*cos(a),r*sin(a)];
      for(const [radius,len,k]of [[4.25,.13,ink],[3.97,.25,gold],[3.65,.35,0xffdf9b],[3.44,.4,glass]]){
        rod(dial(0,0,0),dial(0,0,len),radius,k,36)
      }
      for(let i=0;i<24;i++){
        const a=i*TAU/24;
        bar(dial(a,3.15,.44),dial(a,i%2?2.95:2.54,.44),i%2?.045:.11,lamp)
      }
      bar(dial(0,0,.47),dial(-1.05,1.9,.47),.18,snow);
      bar(dial(0,0,.47),dial(.8,2.57,.47),.13,snow);
      rod(dial(0,0,.44),dial(0,0,.7),.29,gold,12);
      for(const i of signs)box(dx+.04,14,i*5,.16,13,1.04,gold);
    });
    for(const [x,z,x2,z2]of [[75,74,120,106],[159,95,120,106],[57,151,120,106],[37,31,75,74],[203,31,159,95]]){
      const at=cable([x,11,z],[x2,12,z2],1.91,.04);
      for(let i=1;i<13;i++){
        const [a,b,c]=at(i/13);
        post(a,b-.45,c,.046,.45,ink,5);post(a,b-1.12,c,.42,.75,i%3?red:orange,8,.41);
        post(a,b-1.21,c,.32,.11,lamp,8);post(a,b-.41,c,.3,.15,ink,8)
      }
    }
  }
  if(id===10){
    // Naval X-band search radar, stiffeners, floodlights and signal flags.
    const x=142,z=74;
    for(let j=0;j<4;j++){
      const a=j*PI/2,at=(r,y,offset=0)=>[x+r*cos(a+offset),y,z+r*sin(a+offset)];
      bar(at(4.62,18.8),at(1.12,32),.37,alloy);
      bar(at(4.62,18.8),at(2,28,PI/2),.19,steel);
      bar(at(4.27,22),at(2.27,29,-PI/2),.13,steel);
      const flag=cable(at(1.52,31),at(14,12.2),1.85,.056);
      for(let k=1;k<=6;k++){
        const p=flag(.15+k*.063),q=flag(.19+k*.063);
        face(p,q,[q[0]+2,q[1]-.07,q[2]+.95],[p[0]+2,p[1]+.18,p[2]+.95], [red,blue,sun,snow][(k+j)%4])
      }
    }
    post(x,31.8,z,3.51,.72,ink,16);post(x,32.52,z,1.35,2.17,alloy,12);
    frame(x,z,.95,()=>{
      body(0,35.44,0,18,2.4,1.23,snow);
      for(const k of signs)box(0,35.57,k*.63,17.45,1.07,.08,glass);
      for(let j=0;j<7;j++)box(2.45*(j-3),35.59,0,.11,1.29,1.44,alloy);
      box(0,37.44,0,.34,2.62,.34,steel);post(0,38.77,0,.26,.52,warning,8)
    });
    for(const s of signs){
      box(x+s*7.06,16.33,z,.142,2.48,8.86,glass);
      for(let j=-3;j<=3;j++)box(x+s*7.17,16.38,z+j*1.33,.19,2.56,.13,snow)
    }
  }
  if(id===11){
    // Twin cableways. Carriages are attached to the sagging cable and hang
    // clear of the station roof as well as both access plazas.
    for(const s of signs){
      const z=108+s*57;
      const at=cable([-10,27,z],[242,27,z],4.8,.157,steel,24);
      cable([-10,28,z],[242,28,z],4.8,.093,ink,24);
      for(const x of [-10,242]){
        post(x,-1,z,1.36,28,steel,10,.91);
        box(x,27,z,4,3,9,alloy);
      }
      for(const t of [.17,.39,.61,.83]){
        const [x,y,z0]=at(t),Y=y-6.12;
        bar([x,y,z],[x+.58,Y+2,z],.16,ink);
        box(x,y,z,2.85,.61,.97,steel);
        body(x,Y,z0,8.6,4.57,4.85,s>0?red:blue);
        box(x,Y+2.23,z,8.1,.42,3.86,alloy);
        box(x,Y-2.4,z,7.61,.36,3.96,ink);
        for(const i of signs){
          box(x,Y+.14,z+i*2.46,8.61,2.01,.1,glass);
          box(x,Y+1.21,z+i*2.46,8.61,.16,.13,ice);
          box(x+i*4.34,Y+.16,z,.13,2,4.83,glass);
          for(let l=-2;l<=2;l++)box(x+l*1.92,Y+.16,z+i*2.57,.13,2.17,.08,alloy)
        }
      }
    }
    // Suspended platform clocks and status screens under the skylight.
    for(const z of [71,108,145]){
      box(116,8.93,z,10,2.07,.36,ink);
      for(const s of signs){
        box(116+s*4,10.38,z,.13,1.23,.11,steel);
        for(let i=0;i<9;i++)box(112.1+i*.95,8.98,z+s*.19,.62,i%3===1?.8:.48,.035,i%3?ice:lamp)
      }
    }
  }
  if(id===12){
    // Suspended patterned fabric and tassels between the tall market buildings.
    for(const [x,z,dx,dz,h]of [[53,39,96,18,8.3],[202,149,159,172,8],[44,122,78,150,7.92],[177,38,211,66,7.9],[78,150,130,128,8.69],[130,128,202,149,8.58]]){
      const len=hypot(dx-x,dz-z),angle=Math.atan2(dz-z,dx-x);
      frame(x,z,angle,()=>{
        for(const s of signs)cable([0,h+1,s*3.5],[len,h+1,s*3.5],1.23,.057,ink);
        for(let j=0;j<7;j++){
          const tone=[0xbd4734,0xd4a755,0x1b7d83,0xc75c26][(j+x)%4];
          const at=(u,v)=>{
            const t=.12+.105*j+.095*u;
            return [len*t,h+1-4.92*t*(1-t)-.75*sin(v*PI)-.15*sin(u*PI),(v-.5)*7]
          };
          for(let m=0;m<6;m++){
            const a=m/6,b=(m+1)/6;
            face(at(0,a),at(1,a),at(1,b),at(0,b),tone);
            for(const u of [.06,.85]){
              const p=(t,v)=>{let a=at(t,v);a[1]-=.023;return a};
              face(p(u,a),p(u+.063,a),p(u+.063,b),p(u,b),0xf1d391)
            }
          }
          for(let i=0;i<2;i++){
            const a=at(.5,i),b=[a[0],a[1]-.65,a[2]+.12];
            bar(a,b,.04,gold);post(b[0],b[1]-.41,b[2],.14,.41,sun,6,.044)
          }
        }
      })
    }
    // Long streamers above arrival alleys, anchored beyond the playfield.
    for(const [x,z,a,b]of [[53,39,29,-4],[202,149,260,178]]){
      post(a,-1,b,.21,10.62,steel,8);
      const at=cable([x,9,z],[a,9.4,b],1.12,.074);
      for(let i=0;i<20;i++){
        const p=at(.1+i*.042),q=at(.135+i*.042);
        const end=[(p[0]+q[0])/2+.33,p[1]-(i%3===1?2.46:1.43),(p[2]+q[2])/2+.32];
        face(p,q,end,null,[0xe9a845,0xa52f21,0x17827e,0xf5db99][i%4]);
      }
    }
    // Wrapped fabric bales on the faces of existing spawn crates.
    for(const [x,z,w,h,f]of [[20,28,7,2.2,-1],[234,167,9,2.4,1]]){
      for(let i=0;i<5;i++){
        const a=x+(i-2)*w/5,v=z+f*1.56;
        box(a,h*.5,v,w/5-.091,h-.27,.052,[0x943e31,teal,gold,0x296e82,0xb34221][i]);
        for(const y of [.33,h-.31])for(let j=0;j<2;j++)box(a,y+j*.079,v+f*.034,w/5-.11,.036,.013,0xf6cf86);
        for(const d of signs){
          bar([a,h*.5+.45,v+f*.04],[a+.38*d,h*.5,v+f*.04],.046,0xf6cf86);
          bar([a,h*.5-.45,v+f*.04],[a+.38*d,h*.5,v+f*.04],.046,0xf6cf86)
        }
      }
    }
    // Counterweighted bell under the cap of the town watchtower.
    post(130,22.4,128,2.04,2.4,gold,16,.91);post(130,24.8,128,.62,2.3,steel);
    post(130,27.1,128,.6,.83,gold,12,.1)
  }
  if(id===13){
    // Flat concentric ID targets against the solid ballistic backstops.
    for(const s of signs)for(let j=0;j<6;j++){
      const x=138+s*(j%2?78:97),z=20+j*26;
      for(const f of signs){
        const plane=z+f;
        const at=(dx,dy,d)=>[x+dx,dy,plane+f*d];
        box(x,2.04,plane+.032*f,8,3.05,.073,ink);
        for(const l of [-1,0,1]){
          const dx=l*2.55;
          for(const [r,d,k]of [[1.14,.1,snow],[.89,.12,red],[.62,.14,snow],[.34,.16,red]]){
            for(let n=0;n<14;n++){
              const a=n*TAU/14,b=(n+1)*TAU/14;
              face(at(dx,2.04,d),at(dx+r*sin(a),2.04+r*cos(a),d),at(dx+r*sin(b),2.04+r*cos(b),d),null,k)
            }
          }
        }
        for(const k of signs)box(x+k*4.68,1.94,plane+.06*f,.21,2.77,.134,sun)
      }
    }
    for(const [x,z]of [[123,30],[153,140]]){
      post(x,10.21,z,.18,8,steel,8,.094);
      const wind=(i,j)=>[x+i*1.16,17-.071*i*i+(1-i*.106)*cos(j*TAU/10),z+.25*i+(1-i*.106)*sin(j*TAU/10)];
      for(let i=0;i<6;i++)for(let j=0;j<10;j++)face(wind(i,j),wind(i+1,j),wind(i+1,j+1),wind(i,j+1),i%2?snow:orange)
    }
  }
  if(id===14){
    // Bucket wheel and chain drive above the existing pit gantry.
    const x=112,z=118;
    for(const s of signs){
      bar([x+19*s,18.82,z],[x,30,z],.62,steel);
      bar([x+19*s,18.82,z],[x,23,z],.59,sun);
      bar([x+19*s,18.82,z],[x,30,z+s*2],.14,ink);
      for(let k=1;k<=6;k++){
        const y=18.86+k*1.48;
        bar([x+s*(19-k*2.5),18.88,z],[x+s*(19-k*2.5),y,z],.19,sun)
      }
    }
    box(x,25,z,7,4,6.22,steel);
    rod([x-1.46,27,z],[x+1.46,27,z],2.69,ink,18);
    for(const s of signs){
      const at=(j,r,d=1.48)=>[x+s*d,27+r*cos(j*TAU/18),z+r*sin(j*TAU/18)];
      for(let j=0;j<18;j++){
        bar(at(j,7),at(j+1,7),.46,orange);
        bar(at(j,6.18),at(j+1,6.18),.36,steel);
        if(j%2===0)bar(at(j,2),at(j,7),.37,sun);
        face(at(j,7),at(j,8.66),at(j+.69,8),at(j+.69,7),sun);
        if(s>0){
          face(at(j,7),at(j,8.66),at(j,8.66,-1.48),at(j,7,-1.48),steel);
          face(at(j,8.66),at(j+.69,8),at(j+.69,8,-1.48),at(j,8.66,-1.48),orange);
        }
      }
    }
    for(const s of signs){
      truss(x-22,x+22,18.85,z+s,1.84,22,steel);
      for(let i=-4;i<=4;i++)box(x+i*5,18.3,z+1.52*s,1.57,.27,.07,lamp)
    }
  }
  if(id===15){
    // Transformer monitoring cabinets and insulated coolant lines below the ceiling.
    for(const s of signs)frame(157+s*133,88,s<0?0:PI,()=>{
      for(let j=-2;j<=2;j++){
        const z=j*1.915;
        box(-1.565,1.3,z,.072,2.31,1.83,steel);
        box(-1.615,1.3,z,.048,2.19,1.68,0x698393);
        box(-1.65,1.67,z,.036,.72,1.4,ink);
        for(let k=0;k<6;k++)box(-1.68,1.69,z-.5+k*.2,.027,.46-((j+k+2)%4)*.077,.094,j===1?lamp:ice);
        for(let k=0;k<5;k++)box(-1.65,.49+.1*k,z,.042,.055,1.32,ink);
        box(-1.661,1.13,z-.47,.065,.18,.21,red);
        box(-1.656,1.13,z+.19,.051,.1,.68,gold);
      }
      for(const x of [-9,-8.51,-4.15,-3.68]){
        bar([x,3.66,-25.84],[x,3.66,25.84],.147,x===-9||x===-4.15?orange:teal);
        for(let k=-4;k<=4;k++)box(x,3.71,k*5,.34,.36,.094,alloy)
      }
    });
    // Freestanding substation busbars with porcelain insulator stacks on the
    // existing switch towers. Main hall generator skirts wrap the solid drums.
    for(const x of [45,269])for(const z of [58,118]){
      box(x,22.99,z,14,.81,5.41,steel);
      for(const s of signs)bar([x,18,z],[x+s*6.4,22.9,z],.37,alloy);
      for(let j=-1;j<=1;j++){
        const u=x+j*5;
        post(u,23.41,z,.64,5.3,ink,8,.41);
        for(let l=0;l<8;l++)post(u,23.79+l*.58,z,.92-l*.026,.29,0x829c9b,10,.74-l*.026);
        post(u,28.7,z,.34,.6,gold);post(u,29.29,z,.26,.27,warning);
        if(z===58)cable([u,29,z],[u,29,118],4.8,.091)
      }
      for(let h=14;h<22;h+=1.78)box(x,h,z,6.19,.46,6.19,teal);
    }
    for(const x of [142,172])for(const z of [65,111]){
      for(let k=0;k<4;k++)frame(x,z,k*PI/2,()=>{
        box(0,5.88,5.04,9.98,5.8,.095,steel);
        for(let i=-6;i<=6;i++)box(i*.74,5.87,5.17,.43,5.28,.24,i%4?teal:alloy);
        box(0,8.48,5.28,9.93,.24,.15,lamp);
        box(0,3.38,5.31,9.91,.26,.17,orange);
      })
    }
  }
  const mobile=[];
  for(const [slot,o]of buffers.entries()){
    const i=slot%2;
    if(!o.i.length)continue;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(o.p,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(o.c,3));
    geo.setIndex(o.i);geo.computeVertexNormals();geo.computeBoundingSphere();
    const props={vertexColors:true,side:T.DoubleSide};
    const material=i?new T.MeshBasicMaterial(props):new T.MeshStandardMaterial({...props,roughness:.44,metalness:.52,envMapIntensity:1.15});
    const mesh=new T.Mesh(geo,material);
    mesh.name=i?'Landmark lights':'Arena landmarks';
    mesh.receiveShadow=!i;mesh.castShadow=!i&&![0,2,7].includes(id);
    if(slot>=2)mobile.push(mesh);
    scene.add(mesh)
  }
  if(!mobile.length)return;
  const tram=id===0,s=sin(tram?.46:.97),c=cos(tram?.46:.97);
  let t=-1;
  return (time,dt)=>{
    if(t<0||Math.abs(t-time)>1)t=time;
    else t+=Math.min(dt*1.35,Math.max(dt*.65,time-t));
    const d=tram?104*sin(t*.198):((485-t*34+9000)%900)-450;
    for(const m of mobile)m.position.set(c*d,tram?0:d*.016,s*d)
  }
}
