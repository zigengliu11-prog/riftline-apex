import * as T from 'three';

// Surface-mounted architecture. Positions and the aperture status are read
// from the actual map on each rebuild. None of these close or bridge gaps.
const graphite=0x1b2d38, ink=0x101d26, zinc=0x76909d, pearl=0xc6d0d0, brass=0xe4a437;
const mint=0x9af5e5,amber=0xffc76a,alert=0xff6738;
const mod=(x,n)=>((x%n)+n)%n;
const wayfinding=[
  ['影城','RIVER CINEMA','#184c55'], ['咖啡馆','WEST  /  COFFEE','#723724'],
  ['公寓','COURT RESIDENCE','#284959'],['维修站','MOTOR SERVICE','#265736'],
  ['车库','NORTH GARAGE','#3c4857'],['杂货店','LATE MARKET','#27506b'],
  ['样本库','SPECIMENS','#17637a'],['消毒间','DECONTAMINATION','#134fa0'],
  ['观察窗','OBSERVATION','#26618b'],['反应室','REACTOR  B','#72402e'],
  ['气闸','AIRLOCK','#2d567d'],['冷却廊','COOLING LOOP','#1b6e7b'],
  ['休眠舱','CRYO  /  02','#41365e'],['中继塔','RELAY STATION','#493478'],
  ['对接舱','DOCKING BAY','#214d74'],['上层廊桥','UPPER LINK','#395269'],
  ['装配车间','ASSEMBLY','#a74423'],['动力站','POWER STATION','#384855'],
  ['吊装区','LOADING','#84501c'],['工作台','TOOLING','#36444b'],
  ['制动舱','BRAKE UNIT','#1e4155'],['货运舱','FREIGHT','#2d4f61'],
  ['起落架','TRANSFER DECK','#1f587a'],['指挥车','COMMAND','#793f2e'],
  ['检修舱','MAINTENANCE','#5c4552'],['动力车','ENGINE ROOM','#812e28']
];

// Atlas shared across every sign of this level. Canvas is only needed at bake time.
let cached=null;
function atlas(){
  if(cached)return cached; 
  const art=document.createElement('canvas');art.width=2048;art.height=1536;
  const c=art.getContext('2d');c.textBaseline='middle';
  for(let i=0;i<48;i++){
    c.save();c.translate(i%4*512,Math.floor(i/4)*128);
    c.beginPath();c.rect(0,0,512,128);c.clip();
    c.fillStyle='#182b36';c.fillRect(0,0,512,128);
    if(i>=41){
      const title=['检修库','配电室','货运站','待机区','通行廊','控制塔','警戒区'][i-41];
      c.fillStyle=['#274454','#674135','#374b49','#735738','#184353','#313754','#913e20'][i-41];c.fillRect(0,0,512,128);
      c.fillStyle='#f6b348';c.fillRect(8,8,8,112);c.fillStyle='#eff2ef';c.font='900 58px "Microsoft YaHei"';c.fillText(title,40,62,258);
      c.font='bold 22px monospace';c.fillText('S '+(i-40)+'  /  RF',331,62);
    }else if(i<26){
      const [title,subtitle,bg]=wayfinding[i];
      c.fillStyle=bg;c.fillRect(0,0,512,128);
      c.fillStyle=i>=6&&i<16?'#8bf5ff':'#ffb851';c.fillRect(8,8,8,112);
      c.fillStyle='#ffffff';c.font='900 64px "Microsoft YaHei",system-ui,sans-serif';
      c.fillText(title,40,62,260);
      c.fillStyle='#dbe7e8';c.font='bold 18px monospace';c.fillText(subtitle,300,80,192);
      c.fillStyle='#94aaa7';c.font='bold 21px monospace';
      c.fillText('RF   /   '+String(i+1).padStart(2,'0'),300,45);
    }else if(i<34){
      const code='0'+(i-25);
      c.fillStyle=i%2?'#253747':'#28323a';c.fillRect(0,0,512,128);
      c.fillStyle='#faf4e6';c.font='900 118px Arial';c.fillText(code,18,65);
      c.font='bold 22px monospace';c.fillText('CAR    /    '+code,198,94);
      c.fillStyle='#efb84a';
      for(let j=0;j<8;j++)c.fillRect(198+j*36,25,29,j<=i-26?32:10);
    }else if(i===34){
      c.fillStyle='#102a30';c.fillRect(0,0,512,128);
      c.fillStyle='#5bc3b5';c.font='bold 17px monospace';c.fillText('S Y S T E M S    /    R F 7',12,16);
      for(let j=0;j<46;j++)c.fillRect(j*6+12,109,4,-44-21*Math.sin(j*.4)-4*Math.sin(j*2));
      for(let j=0;j<8;j++){c.fillStyle=(j%5?'#88e6c6':'#ff9852');c.fillRect(326,10+j*14,85+76*Math.sin(j),8)}
    }else if(i===35){
      c.fillStyle='#595d63';c.fillRect(0,0,512,128);
      for(let k=0;k<4;k++)for(let j=0;j<19;j++){
        c.fillStyle=['#b77941','#2f5662','#77868a','#b19a7d','#374d52'][mod(j*j+17*k+j,5)];
        c.fillRect(j*27,31*k+9,23,22);
        c.fillStyle='#b8b5ac';c.fillRect(j*27+2,31*k+14,18,3);
      }
    }else if(i===36||i===37){
      const gr=c.createLinearGradient(0,0,50,128);
      gr.addColorStop(0,i===36?'#244854':'#2b4655');
      gr.addColorStop(.5,i===36?'#38536a':'#4f6364');
      gr.addColorStop(.53,'#143043');gr.addColorStop(1,'#1b3441');
      c.fillStyle=gr;c.fillRect(0,0,512,128);
      for(let j=0;j<54;j++){
        const h=20+20*Math.sin(j*13.45)+6*Math.cos(j*2.5);
        c.fillStyle='#172b3895';c.fillRect(j*10,65-h,14,h+13);
      }
      c.fillStyle='#ffffff1a';c.transform(1,0,-.4,1,0,0);
      for(let j of [51,86,311,490])c.fillRect(j,0,j===86?68:21,128);
      c.fillStyle='#d3eff25a';c.fillRect(0,18,590,2);
    }else if(i===38){
      c.fillStyle='#222c31';c.fillRect(0,0,512,128);
      c.fillStyle='#d69521';c.transform(1,0,-.55,1,0,0);
      for(let j=0;j<12;j++)c.fillRect(j*54,0,27,128);
    }else if(i===39){
      c.fillStyle='#182532';c.fillRect(0,0,512,128);
      c.fillStyle='#69828c';for(let j=0;j<9;j++)c.fillRect(5,6+14*j,502,5);
      c.fillStyle='#121e24';for(let j=1;j<5;j++)c.fillRect(104*j,0,6,128);
    }else if(i===40){
      c.fillStyle='#1b2931';c.fillRect(0,0,512,128);c.font='bold 24px monospace';
      c.fillStyle='#bdcbc9';c.fillText('RIFTLINE   /   CARGO   074',28,32);
      c.fillStyle='#a1afa7';
      for(let j=0;j<60;j++)c.fillRect(26+j*6,60,2+(j*5)%4,46);
      c.fillStyle='#cea555';for(let j=0;j<3;j++)c.fillRect(409+j*25,34,18,60);
    }
    c.restore()
  }
  return cached=art
}

export function interior(scene,map){
  const trim=[],lights=[],geo=[],uv=[],indices=[];
  const ranges=[];
  const isTown=map.id===0,isTrain=map.id===4,isLab=map.id===1;
  const accent=[0x138482,0x315ea8,0x764384,0xd26935,0xc1462e][map.id]||0x356376;
  const frame=(obj,sign=1,vertical=obj.w<obj.d)=>{
    // Direction U follows a wall left-to-right when viewed from outside it.
    const nx=vertical?sign:0,nz=vertical?0:sign;
    const depth=vertical?obj.w:obj.d,L=vertical?obj.d:obj.w;
    const x0=obj.x+nx*depth/2,z0=obj.z+nz*depth/2;
    function face(u,y,w,h,t,col,bias=.014,luminous=false){
      const k=bias+t/2;
      (luminous?lights:trim).push([x0+nz*u+nx*k,y,z0-nx*u+nz*k,vertical?t:w,h,vertical?w:t,col]);
    }
    function signboard(u,y,w,h,tab,bias=.055){
      let s=geo.length/3;
      for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        const k=u+a*w*.5;
        geo.push(x0+nz*k+nx*bias,y+b*h*.5,z0-nx*k+nz*bias);
        uv.push((tab%4+.5+a*.481)/4,1-(Math.floor(tab/4)+.5-b*.458)/12)
      }
      indices.push(s,s+1,s+2,s,s+2,s+3)
    }
    function screen(u,y,w,h,tab,bias=.062){
      face(u,y,w+.10,h+.11,.04,graphite,bias-.045);
      signboard(u,y,w,h,tab,bias)
    }
    return {face,signboard,screen,L};
  };
  const select=(x,z)=>{
    if(map.id>=5){
     if(map.id===9||map.id===12)return mod(Math.floor(x/15+z/21),6);
     return 41+mod(Math.floor(x/25+z/27+map.id),7)
    }
    if(isTrain)return [20,21,21,22,23,24,25,25][Math.min(7,Math.max(0,Math.floor((x-8)/25)))];
    if(isLab)return x<24||x>172?6:Math.abs(z-78)>40?11:x<51?7:x>145?10:Math.abs(x-98)>18?8:9;
    if(isTown){
      if(Math.abs(x-120)<34)return Math.abs(z-84)>45?4:2;
      if(Math.abs(z-84)>47)return 3;
      const xx=x<120?x:240-x,zz=x<120?z:168-z;
      if(xx>=42&&xx<=66&&zz>=55&&zz<=125)return zz<70?0:zz>100?5:1;
      return x>70&&x<170?2:5
    }
    return (map.id===2?12:16)+mod(Math.round(x/30+z/21),4)
  };
  for(const o of map.boxes){
    const {x,z,y,w,h,d,kind}=o;
    const L=Math.max(w,d),D=Math.min(w,d);
    const seed=Math.abs(Math.round(31*x+17*z));
    if(kind==='beam'&&y>=2.5&&y<3.2&&D<=1&&L>1.8){
      for(const s of [-1,1]){
        const {face,signboard}=frame(o,s);
        const band=Math.min(.56,h*.77);
        face(0,y+band/2,L+.18,band,.07,graphite,.016);
        face(0,y+.056,Math.min(2.8,L*.78),.046,.018,mint,.087,true);
        for(let k of [-1,1]){
          face(k*(L/2+.088),y*.5,.16,y,.056,graphite,.022);
          face(k*(L/2+.088),1.76,.046,1.53,.014,pearl,.08);
          face(k*(L/2-.24),y+band*.55,.145,.08,.017,brass,.088,true)
        }
        signboard(0,y+band*.61,Math.min(L*.67,2.7),band*.68,select(x,z),.093);
        // Door access reader on the wall beside the opening.
        face(-L/2-.29,1.36,.24,.45,.093,ink,.034);
        face(-L/2-.29,1.46,.176,.13,.014,mint,.129,true);
        for(let k=0;k<3;k++)face(-L/2-.29,1.25+k*.042,.14,.015,.01,zinc,.13)
      }
    }else if(kind==='wall'&&y===0&&L>2.35&&D<=2){
      for(const s of [-1,1]){
        const {face,screen,signboard}=frame(o,s);
        const sideExterior=isTrain&&w>d&&Math.sign(z-(z<29?15:43))===s;
        const cityFacade=isTown&&((x===42&&s===-1)||(x===198&&s===1));
        const sideColor=isTrain?(z<29?0xb83d2c:0x2f668b):accent;
        if(sideExterior)continue;
        if(L>4){
          face(0,.35,L-.08,.094,.035,zinc);
          face(0,Math.min(3.19,h-.24),L-.07,.125,.053,graphite);
          if(!isTown&&L>6)face(0,3.08,L-.14,.052,.035,sideColor,.041);
        }
        if(cityFacade){
          const n=Math.max(1,Math.floor(L/3));
          for(let j=0;j<n;j++){
            const at=(j+.5)*L/n-L/2;
            screen(at,1.79,L/n-.43,1.96,37);
            face(at,2.79,L/n-.25,.115,.089,graphite);
            face(at,.75,L/n-.28,.1,.12,zinc);
            face(at,1.8,.062,2,.046,graphite,.071)
          }
        }else if(L>=5.6&&isTrain){
          const n=Math.max(1,Math.floor(L/3.73));
          for(let j=0;j<n;j++){
            const at=(j+.5)*L/n-L/2;
            const tab=j===0?26+Math.max(0,Math.min(7,Math.floor((x-8)/25))):j%3===1?34:36;
            screen(at,1.83,Math.min(2.5,L/n-.58),.99,tab);
            face(at,2.48,1.22,.096,.037,mint,.045,true);
            face(at,.69,1.84,.19,.032,graphite);
            face(at,1.23,2.77,.12,.066,zinc);
            face(at-L/n*.5+.19,1.7,.13,2.9,.048,graphite);
          }
        }else if(L>4.8){
          // Shop display shelves, panels, vents, maps and exposed cable duct.
          const pos=(seed%2?1:-1)*(L/2-2.12);
          if(isTown&&(seed%3===1||select(x,z)===1)){
            screen(pos,1.58,3.1,1.84,35);
            for(let y=.65;y<2.6;y+=.46)face(pos,y,3.25,.062,.121,pearl,.02)
          }else{
            screen(pos,1.96,2.24,.96,(seed+s*3)%4===0?34:select(x,z));
            face(pos,2.61,1.46,.078,.031,isLab?mint:amber,.053,true);
          }
          if(L>8.5){
            const other=-pos;
            face(other,1.33,1.34,1.94,.049,zinc);
            face(other,1.39,1.2,1.76,.032,graphite,.063);
            face(other,1.5,1.09,1.38,.031,pearl,.095);
            signboard(other,1.98,.87,.27,38,.135);
            signboard(other,1.17,.86,.4,39,.135);
            face(other+.34,1.58,.1,.097,.026,alert,.122,true);
            face(other-.12,1.58,.43,.136,.016,graphite,.13);
            for(let i=0;i<2;i++)face(other+.106*i,2.75,.061,1,.05,i===1?brass:graphite);
            if(L>13){
              screen(0,2,2.7,.72,39);
              face(0,1.44,2.82,.045,.067,zinc)
            }
          }
        }
      }
    }else if(!isTrain&&(kind==='cover'||kind==='cargo')&&L>=1.7&&D>.7&&y===0){
      for(const s of [-1,1]){
        const {face,signboard}=frame(o,s);
        const c=kind==='cargo',n=Math.min(c?8:5,Math.ceil(L/1.6));
        const l=L/n;
        for(let i=0;i<n;i++){
          const u=(i+.5)*l-L/2;
          if(i===0)signboard(u,h*.51,l*.8,Math.min(.41,.44*h),40,.036);
          else if(c)face(u,h*.50,.091,h*.8-.18,.039,zinc);
          else if(h>.85)signboard(u,.52,.68,.16,39,.036)
        }
      }
    }else if((kind==='door'||kind==='break'||kind==='glass')&&y===0&&L>2){
      const first=indices.length,a=trim.length,b=lights.length;
      for(const s of [-1,1]){
        const {face,screen}=frame(o,s);
        for(const k of [-1,1]){
          face(k*(L/2-.12),h*.5,.22,h,.069,ink);
          face(k*(L/2-.12),h*.5,.06,h*.63,.023,kind==='glass'?mint:amber,.09,true)
        }
        screen(0,1.32,Math.min(1.8,L*.62),.33,kind==='glass'?8:38,.109);
      }
      if(o.rule){
        ranges.push([o.rule,first,indices.length]);
        for(let i=a;i<trim.length;i++)trim[i][7]=o.rule;
        for(let i=b;i<lights.length;i++)lights[i][7]=o.rule;
      }
    }
  }
  // Flagship storefronts. Their canopies are also real map geometry.
  if(isTown)for(const o of map.boxes)if(o.kind==='deck'&&o.y===3.2&&o.w===4){
    const s=o.x<120?-1:1, {face,signboard}=frame(o,s,true);
    face(0,3.58,o.d,.87,.094,graphite);
    const shop=select(o.x<120?42:198,o.z);
    signboard(0,3.61,5.12,.78,shop,.121);
    for(const k of [-1,1])face(k*o.d*.33,3.5,o.d*.26,.076,.025,shop===1?amber:mint,.12,true)
  }
  if(isTrain)for(const o of map.boxes)if(o.kind==='deck'&&o.y===3.6&&o.w>20){
    for(const s of [-1,1]){
      const rail=(dz,y,w,h,d,c,l=false)=>(l?lights:trim).push([o.x,y,o.z+s*dz,w,h,d,c]);
      rail(3.1,3.43,23,.19,.24,zinc);
      rail(2.89,3.48,23,.082,.17,graphite);
      rail(2.89,3.419,22.5,.042,.072,amber,true);
      rail(4.1,3.37,23,.27,.51,graphite)
    }
  }
  function instanced(items,mat){
    if(!items.length)return;
    if(map.parts)items.sort((a,b)=>Math.abs(a[7]||0)-Math.abs(b[7]||0));
    const shape=new T.InstancedMesh(new T.BoxGeometry(),mat,items.length);
    const matrix=new T.Matrix4(),color=new T.Color();
    for(let i=0;i<items.length;i++){
      const [x,y,z,w,h,d,c]=items[i];
      shape.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,y,z));
      shape.setColorAt(i,color.set(c))
    }
    map.parts?.instances(shape,items);
    scene.add(shape)
  }
  instanced(trim,new T.MeshStandardMaterial({roughness:.36,metalness:.62,envMapIntensity:1.1}));
  instanced(lights,new T.MeshBasicMaterial());
  if(geo.length){
    const g=new T.BufferGeometry();g.setIndex(indices);
    map.parts?.panels(g,ranges);
    g.setAttribute('position',new T.Float32BufferAttribute(geo,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    if(!interior._tex){
      const texture=new T.CanvasTexture(atlas());texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
      texture.userData.shared=true;interior._tex=texture;
    }
    scene.add(new T.Mesh(g,new T.MeshBasicMaterial({map:interior._tex})))
  }
}
