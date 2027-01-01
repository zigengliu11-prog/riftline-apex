// All dimensions are in metres. The static footprints are shared by camera,
// navigation, AI, projectile tests and renderer. Each shutter occupies exactly
// its own interaction point, so there are no invisible duplicate switches.
const side=[-1,1],floorHeight=4.32;
export function ranges(m){
  const build=[harbor,arrayField,airport,dam,quarter][m.id-5];
  if(!build)throw new RangeError('Unknown range '+m.id);
  build(m,tools(m));
  for(const [x,z] of [m.start,m.end]){
    m.tile(x,z,13,12,'paint');
    for(const s of side)m.tile(x+s*6,z,.18,10,'stripe');
  }
  for(const [x,z] of [m.goal,...(m.zones||[])]){
    m.tile(x,z,11,11,'zone');
    for(const s of side)for(const a of side){
      m.tile(x+4*s,z+5.6*a,3,.22,'stripe');m.tile(x+5.6*s,z+4*a,.22,3,'stripe');
    }
  }
}
function tools(m){
  const {box:b,tile:t,point:p}=m;
  function plan(name,w,d,start,end,goal,zones){
    Object.assign(m,{name,w,d,start,end,goal});
    if(zones)m.zones=zones;
  }
  // Doors in any given run are specified in world coordinates, not offsets.
  function wall(xAxis,line,lo,hi,openings=[],h=4){
    function section(a,e,k='wall',y=0,H=h){
      if(e<=a)return;
      const mid=(a+e)/2,len=e-a;
      if(xAxis)b(mid,line,len,.6,H,k,y);else b(line,mid,.6,len,H,k,y);
    }
    let edge=lo;
    for(const entry of openings){
      const [at,w=5,lock]=Array.isArray(entry)?entry:[entry];
      section(edge,at-w*.5);
      section(at-w*.5,at+w*.5,'beam',3,h-3);
      if(lock)section(at-w*.5,at+w*.5,lock,0,3);
      edge=at+w*.5;
    }
    section(edge,hi);
  }
  function deck(x,z,w,d,y=4){b(x,z,w,d,.32,'deck',y)}
  function room(l,n,r,s,{W,E,N,S}={},h=4){
    t((l+r)/2,(n+s)/2,r-l,s-n,'room');
    wall(true,n,l,r,N,h);wall(true,s,l,r,S,h);
    wall(false,l,n,s,W,h);wall(false,r,n,s,E,h);
    deck((l+r)/2,(n+s)/2,r-l+.8,s-n+.8,h);
  }
  const lock=(x,z,type,label,note)=>m.action(x,z,label,note)?null:type;
  const cover=(x,z,w=5,d=2,h=1.13,y=0)=>b(x,z,w,d,h,'cover',y);
  const cargo=(x,z,w=5,d=3,h=2.58,y=0)=>b(x,z,w,d,h,'cargo',y);
  const block=(x,z,w,d,h=10,y=0)=>b(x,z,w,d,h,'block',y);
  const beam=(x,z,w,d,h,y=0)=>b(x,z,w,d,h,'beam',y);
  const rail=(x,z,w,d,y=floorHeight)=>b(x,z,w,d,.85,'rail',y);
  // First two arguments are the edge of the upper landing. Direction points
  // uphill. The 30.9 cm risers are inside the movement controller's step cap.
  function ramp(x,z,dx,dz,width=4.5){
    for(let i=1;i<=14;i++){
      const dist=.4+.75*(14.5-i);
      b(x-dist*dx,z-dist*dz,dx?.75:width,dz?.75:width,i*floorHeight/14,'step');
    }
  }
  function lane(x,z,w,d){
    t(x,z,w,d,'road');
    const long=w>d;
    for(let j=5;j<Math.max(w,d)-3;j+=10){
      t(long?x-w/2+j:x,long?z:z-d/2+j,long?4:.18,long?.18:4,'stripe');
    }
  }
  function roof(x,z,w,d,h=4){
    deck(x,z,w,d,h);
    for(const i of side)for(const j of side)beam(x+i*(w/2-.7),z+j*(d/2-.7),.62,.62,h);
  }
  function gatehouse(x,z,w=22,d=20){
    room(x-w/2,z-d/2,x+w/2,z+d/2,{W:[z-3],E:[z+3],N:[x+3],S:[x-3]});
    cover(x-1,z,6,1.6);
    cargo(x+w/2-3.2,z-d/2+2.7,4,3,2);
    beam(x+w/2-3.2,z-d/2+2.7,4,3,.85,floorHeight);
  }
  return {plan,b,t,p,wall,room,lock,block,deck,ramp,beam,rail,cover,cargo,lane,roof,gatehouse};
}


function harbor(m,{plan,b,t,p,room,wall,lock,block,deck,ramp,beam,rail,cover,cargo,lane,gatehouse}){
  plan('风暴货港',280,184,[12,90],[268,90],[140,90]);
  const west=lock(114,90,'door','升起西库货闸','从分拣库把货物直接送到龙门吊下。');
  const north=lock(140,66,'break','炸开报关室隔墙','在北码头和吊装区之间打通一条捷径。');
  const east=lock(170,90,'glass','击破调度窗','从调度台侧面穿过玻璃，绕开货运车道。');
  t(140,92,280,184,'paint');lane(140,90,280,17);lane(140,132,280,12);lane(140,27,280,11);
  for(const x of [65,219])lane(x,100,12,168);
  // A moored freighter, with raised bridge and a long row of stacked holds.
  t(140,9,280,18,'track');block(31,10,32,12,13);block(32,10,22,9,6,13);
  for(let i=0;i<13;i++){
    const x=60+i*16;
    cargo(x,8,15,10,5.25);if(i%3!==0)cargo(x,8,14,9,2.6,5.25);
    if(i%2)cover(x,18,9,1.7);
  }
  // The gantry has a traversable operator walk linking the warehouse roofs.
  for(const x of [122,158]){
    t(x,90,2.5,76,'track');
    for(const s of side)t(x+s*.96,90,.15,76,'stripe');
    for(const z of [76,106]){
      cargo(x,z,4.4,6,2.55);beam(x,z,2.5,3,15,2.55);
      cargo(x,z,3.7,4.3,2.2,13);
    }
    beam(x,91,3,34,1.8,17.55);beam(x,91,1.6,32,.76,19.35);
  }
  for(const z of [76,106])cargo(140,z,45,3,2.5,17);
  beam(140,91,2.2,33,1.1,16);block(150,76,6.2,5.3,3.8,13.2);
  for(const x of [134,146])beam(x,96,.16,.16,11.4,6);
  cargo(140,96,14,4,3.1,5.86);
  for(const i of side){cover(140+7*i,90+4*i,2,7);cargo(140+12*i,90-7*i,4,3,2.1)}
  room(76,61,114,119,{W:[[90,7]],E:[77,[90,7,west],108],N:[87],S:[102]});
  room(170,67,208,115,{W:[76,[90,6,east],104],E:[[90,7]],N:[184],S:[193]});
  room(125,35,155,66,{N:[141],S:[[140,6,north]],W:[55],E:[45]});
  wall(true,50,125,155,[134,146]);cover(146,58,7,2);cargo(130,40,5,4);
  for(const x of [95,189]){
    for(const s of side){
      cargo(x+5*s,90-11*s,12,4,3);cover(x-7*s,90-5*s,7,2);
      cargo(x-6*s,90-17*s,5,3,2.1);
    }
    cover(x,105,12,1,1.03,floorHeight);
  }
  deck(142,99,55.2,5);
  for(const z of [96.6,101.4])rail(142,z,55.2,.18);
  ramp(105,61,0,1);ramp(180,115,0,-1);ramp(125,41,1,0);
  for(let i=0;i<2;i++){
    const X=a=>i?280-a:a;
    for(const [x,z] of [[27,89],[49,81],[55,104],[39,128],[75,130],[118,122]]){
      cover(X(x),z,2,7);
    }
    for(const z of [42,62,116]){
      for(let j=0;j<3;j++){
        const x=X(11+j*18),a=z+(j%2===0?4:-4);
        cargo(x,a,13,4);
        if((z+j+i)%3===0)cargo(x,a,12,3.9,2.55,2.58);
        else cover(x,a+4,4,2);
      }
    }
    for(const x of [75,95])cargo(X(x),41,12,5,3.1);
    gatehouse(X(30),158,40,34);
    block(X(77),161,24,32,9);cargo(X(100),156,4,15);cover(X(92),143,6,2);
  }
  room(117,144,163,177,{W:[151],E:[169],N:[129,151],S:[140]});
  for(const x of [129,151])cargo(x,160,8,6);
  for(const z of [117,130])cover(140,z,9,2);
  p('集装箱船',72,17);p('分拣库',94,91);p('龙门吊',140,90);p('调度台',183,85);p('保税仓',140,160);
}


function arrayField(m,{plan,b,t,p,room,wall,lock,block,deck,ramp,beam,rail,cover,cargo,lane,roof,gatehouse}){
  plan('云脊天线阵',244,204,[17,177],[227,27],[122,102]);
  const south=lock(85,131,'break','炸开馈线井','从西南机房切入十字中继站的背面。');
  const core=lock(122,83,'door','解锁中继站北门','从阵列天桥下方进出中继站。');
  const north=lock(159,73,'glass','击碎监测窗','直通高频机房的西侧巷道。');
  t(122,102,244,204,'room');
  lane(102,47,204,11);lane(142,157,204,11);lane(122,102,244,11);
  for(const x of [35,209,122])lane(x,102,10,204);
  // Split-feed antennas and independent receiver towers. The dishes sit
  // above accessible service shelters with a clear loop around each base.
  function antenna(x,z){
    t(x,z,29,28,'paint');
    block(x,z,13,12,5);beam(x,z,6,6,7,5);
    for(let i=-3;i<=3;i++){
      const offset=Math.abs(i),len=[19,18,15,10][offset];
      const low=12+.4*Math.max(0,offset-1)**2;
      b(x+3*i,z,3,len,.64+.4*offset*offset+12-low,'deck',low);
    }
    beam(x,z,.58,.58,9,12.64);
    cargo(x,z,1.7,1.7,1.42,21.64);
    for(const s of side){
      cover(x+s*10,z+6*s,2,6);
      cargo(x-7*s,z+10*s,5,2,2.2);
    }
  }
  antenna(52,23);antenna(20,70);antenna(83,72);antenna(221,134);
  function tower(x,z){
    beam(x,z,6,6,4.4);cargo(x,z,4.1,4.1,8,4.4);
    beam(x,z,2.55,2.55,12,12.4);
    for(const y of [10,16,22]){
      beam(x,z,8,.65,.44,y);
      for(const s of side)cargo(x+3.75*s,z,1.35,.56,2.6,y+.44);
    }
    cargo(x,z,1.6,1.6,4,24.4);
  }
  // Walkable cruciform relay roof, with a small longitudinal observation deck.
  room(101,83,143,121,{N:[[122,7,core]],S:[111,131],W:[91,110],E:[94,113]});
  for(const x of [112,132]){
    wall(false,x,86,118,[96,108]);cover(x+(x<122?1:-1),102,1.3,4.2);
    cargo(x+(x<122?-6:6),102,4.5,5,2.4);
  }
  tower(122,63);
  for(const i of side){
    cover(122+5*i,102-6*i,5,2);beam(122-7*i,102-12*i,1.15,1.15,4);
    rail(122+12*i,102,1,15);
  }
  block(122,102,7.5,8,4.86,floorHeight);beam(122,102,2.1,2.1,15,9.18);
  for(const y of [12,18,23])cargo(122,102,12,.7,.8,y);
  deck(113,64.7,6,35.8);rail(110.1,64.7,.2,35.8);rail(115.9,64.7,.2,35.8);
  gatehouse(113,35,24,22);ramp(125,33,-1,0);
  for(const z of [56,72])beam(113,z,.9,2,4);
  ramp(137,121,0,-1);ramp(101,101,1,0);
  room(45,120,85,151,{N:[55,72],E:[[131,5,south]],W:[143],S:[58,76]});
  room(159,53,199,84,{N:[168,186],E:[61],W:[[73,6,north]],S:[180]});
  for(const [x,z] of [[65,135],[179,69]]){
    wall(true,z,x-18,x+18,[x-10,x+9]);
    cargo(x-5,z-7,6,3);cover(x+4,z+7,8,1.4);
  }
  ramp(45,128,1,0);ramp(199,77,-1,0);
  // Raised cable gallery in the south-east, and service bays beneath it.
  roof(176,167,44,42);tower(217,180);
  for(let i=0;i<3;i++){
    const x=159+17*i;
    beam(x,167,1.3,1.3,4);cargo(x,154+i*4,6,2.5);
    cover(x,179,2.3,9);
    if(i!==1)cover(x,163,5,1.3,1.2,floorHeight);
  }
  ramp(154,163,1,0);rail(176,187,41,.2);
  for(const [x,z,w,d,h] of [
    [18,12,25,15,12],[84,20,16,26,7],[150,18,16,23,14],[181,28,8,20,5],
    [231,63,18,18,9],[180,123,18,17,7],[12,130,18,20,8],
    [86,180,12,24,13],[112,183,22,11,8],[53,185,13,14,6]
  ]){
    block(x,z,w,d,h);beam(x,z,w+1,d+1,.44,h);
  }
  gatehouse(60,88,18,22);gatehouse(176,101,22,18);
  for(const [x,z,w,d] of [
    [38,169,8,2],[22,157,2,7],[50,166,3,5],[64,109,10,2],
    [31,112,8,2],[15,92,5,3],[34,42,2,5],[50,56,8,2],
    [82,104,2,8],[90,123,3,6],[97,141,5,3],[103,165,2,8],
    [115,134,6,2],[135,143,3,5],[136,186,7,2],[140,55,9,2],
    [151,38,2,5],[158,95,3,8],[149,114,3,6],[160,133,6,2],
    [194,18,7,3],[210,39,8,2],[224,89,9,2],[209,104,3,6],[200,164,3,5]
  ])cover(x,z,w,d);
  for(const [x,z] of [[34,192],[29,150],[72,171],[95,63],[105,12],[100,127],[152,67],[147,89],[215,20],[209,66],[228,108],[230,158]])cargo(x,z,5,4);
  p('接收阵列',52,36);p('高频机房',181,75);p('十字中继站',122,102);p('馈线井',67,143);p('电缆廊道',176,173);
}


function airport(m,{plan,b,t,p,room,wall,lock,block,deck,ramp,beam,rail,cover,cargo,lane,roof,gatehouse}){
  plan('远星航站楼',320,208,[14,104],[306,104],[160,104]);
  const check=lock(125,104,'door','解除安检封锁','解锁西区安检快速通道。');
  const duty=lock(160,79,'glass','打碎免税店橱窗','从北廊桥下直入中央免税厅。');
  const belt=lock(195,104,'break','爆破行李传送口','从东侧行李厅直通转盘，避开两翼的安检口。');
  t(160,104,320,208,'track');
  for(const z of [34,174]){
    lane(160,z,320,13);
    for(const s of side)t(160,z+8*s,320,.38,'stripe');
    for(let i=0;i<10;i++){
      const x=8+i*33;t(x,z,1.35,11,'paint');
    }
  }
  for(const x of [51,269])lane(x,104,14,130);
  lane(160,104,320,17);
  // Four grounded transports. Each fuselage is a separate open cargo hold
  // with two end doors. Players can run under the high wing across its span.
  function transport(x,z,sideZ){
    const F=a=>z+sideZ*a;
    room(x-18,z-4,x+17,z+4,{W:[[z,4]],E:[[z,4]],N:[x-10],S:[x+9]});

    for(const s of side){
      deck(x-1,z+12.95*s,9,17.1);deck(x+5.5,z+13*s,4,16);deck(x+8.75,z+19*s,2.5,7);
      cargo(x-3,z+12*s,7,2.4,2.65,1.35);
      beam(x-17,z+6*s,3,3.2,4.32);
      b(x+14,z+10*s,5,12,.46,'deck',4.32);
      cover(x+s*10,z+s*1.4,5,1.5,1.06);
      cover(x+s*14,F(14),5,3);
    }
    beam(x+15,z,5,2,4,4.32);beam(x+16,z,3,1.8,2.7,8.32);
    cargo(x-17,z,3.15,6.6,1.25,4.32);
    t(x,F(11),36,.35,'stripe');
    for(const s of side)t(x+s*23,F(-1),.35,24,'stripe');
  }
  transport(62,53,-1);transport(259,56,-1);transport(61,156,1);transport(256,155,1);
  // Arrival and departure halls share a skylit central concourse. A ring
  // of stepped roof decks leaves the central baggage carousels uncovered.
  room(87,66,125,142,{W:[82,[104,7],125],E:[84,[104,7,check],126],N:[104],S:[111]});
  room(195,66,233,142,{W:[82,[104,7,belt],126],E:[82,[104,7],125],N:[213],S:[208]});
  for(const z of [78,130]){
    deck(160,z,69,10);rail(160,z+(z===78?4.75:-4.75),66,.18);
    for(const x of [136,184]){
      beam(x,z,1.35,1.35,14);
      beam(x,z,3,3,1.1,14);
    }
    beam(160,z,50,1.2,1.5,15.1);
  }
  for(const x of [136,184])beam(x,104,1.4,51,1.2,16.6);
  for(const z of [90,101,112,123]){
    beam(160,z,49,.42,.62,17.8);
  }
  wall(true,79,125,195,[139,[160,9,duty],181]);
  wall(true,129,125,195,[133,153,169,187]);
  for(const s of side){
    const x=160+s*15;
    // Two luggage loops provide head-height and waist-height firing angles.
    for(const r of side){
      cover(x+r*3.9,104,1.45,17,.9);cover(x,104+7.75*r,6.3,1.45,.9);
      beam(x+1.4*r,104+5*r,1.3,1.3,5.4);
    }
    beam(x,104,2.8,12,1.1,5.4);
    cover(160+s*6,104-s*6,2.2,5);cargo(160-6*s,104-s*15,7,3,2);
    const wing=160+s*54;
    for(const r of side){
      const z=104+14*r;
      for(const k of [-1,0,1])cover(wing+8*k,z,5,2.4);
      cargo(wing+6*r,z+8*r,5,3);
      beam(wing-11*r,z+8*r,1,1,4);
    }
    cover(wing+3*s,104,1.8,8,1.11);
    block(wing,87,8,10,3.2,floorHeight);rail(wing,113,12,.35);
  }
  // Jet bridges are passable both above and below. Each ends in a second
  // ramp at the hardstand and connects directly to a terminal roof.
  for(const [x,z,dir] of [[115,66,1],[216,142,-1]]){
    const mid=z-20.4*dir;
    deck(x,mid,7,40);
    for(const s of side){
      rail(x+s*3.36,mid,.23,40);
      for(const j of [6,22,36])beam(x+s*2.8,z-j*dir,.65,.72,4);
    }
    ramp(x,z-40*dir,0,dir);
    cover(x,z-28*dir,3,2,1.06,floorHeight);
    roof(x+22*dir,z-14*dir,16,17);cargo(x+20*dir,z-14*dir,6,5);
  }
  ramp(87,119,1,0);ramp(233,95,-1,0);
  // Air-traffic tower, emergency garages and ground service trains.
  block(165,27,12,12,17);block(165,27,22,22,5,17);beam(165,27,24,24,.76,22);
  beam(169,27,.85,.85,8,22.76);cargo(161,27,7,5,2,22.76);
  gatehouse(160,175,32,34);gatehouse(21,27,24,30);gatehouse(302,182,24,30);
  for(const [x,z] of [[24,179],[297,27],[90,21],[228,18],[96,185],[233,189]])block(x,z,18,19,8);
  for(const [x,z] of [[19,64],[55,17],[152,56],[195,48],[262,13],[300,76],[24,137],[86,163],[120,174],[193,188],[260,189],[303,136]]){
    cargo(x,z,11,4.5,2.9);cover(x+8,z,4,4,1.7);cover(x-8,z,3,3);
  }
  for(const i of side){
    const X=x=>160+i*(160-x);
    for(const [x,z] of [[28,104],[46,87],[46,121],[70,98],[68,124],[78,87],[149,40],[141,168]]){
      cover(X(x),z,2.4,7);
    }
    cargo(X(59),108,5,6);cargo(X(30),120,6,3);
    for(const z of [60,149])cover(X(96),z,7,2);
    for(const z of [12,196])cargo(X(128),z,10,4);
  }
  p('西安检',112,104);p('免税厅',160,104);p('行李提取',213,101);p('塔台',166,38);p('廊桥',216,165);
}


function dam(m,{plan,b,t,p,room,wall,lock,block,deck,ramp,beam,rail,cover,cargo,lane,roof,gatehouse}){
  plan('黑石水坝',288,208,[16,104],[272,104],[144,104],[[144,42],[144,166]]);
  const north=lock(144,59,'door','打开一号泄洪闸','将北侧水轮间和坝顶检修道下方的隧道连通。');
  const middle=lock(144,88,'glass','打碎调压室隔窗','从北隧道直接切入调压室。');
  const south=lock(144,136,'break','爆破检修堵板','打穿南面检修道，从底部接近沉砂池。');
  t(144,104,288,208,'paint');lane(144,104,288,15);
  for(const x of [44,105,183,244])lane(x,104,11,208);
  // The entire dam runs north to south. Massive stepped buttresses split
  // three open ground courts linked by an interior tunnel and a high deck.
  t(144,104,54,208,'track');
  for(const z of [42,104,166])t(144,z,60,39,'room');
  for(const s of side){
    for(const [z,len] of [[12,21],[73,27],[135,27],[196,21]]){
      const x=144+s*15;
      beam(x,z,19,len,14);b(x,z,18,len,2.1,'wall',14);
      beam(x+11*s,z,3,len-2,10);beam(x+14.5*s,z,4,len-6,6.3);
      for(const i of side)beam(x+18*s,z+i*(len*.5-5),3,5,4);
      rail(x,z,16,.25,16.1);
    }
    for(const z of [42,104,166]){
      const x=144+20*s;
      // Open arches span each approach and carry the high-tension lines.
      beam(x,z,6,35,3,13);beam(x,z,.8,34,.8,16);
      for(const i of side){
        beam(x,z+i*14,2.5,4,13);
        cargo(x,z+i*14,3,4.4,1.2,11.5);
      }
    }
  }
  for(const [z,k] of [[59,north],[88,middle],[136,south]])wall(true,z,138.5,149.5,[[144,8,k]]);
  deck(144,73.4,11,30);deck(144,135,11,27);
  deck(144,103,6,29.2);
  for(const s of side)rail(144+2.86*s,103,.2,29.2);
  // Turbine housings and raised service gallery flank the northern court.
  for(const s of side){
    const x=144+12*s;
    for(const i of side){
      const z=42+8*i;
      beam(x,z,7.4,7.4,1.5);cargo(x,z,6.1,6.1,3,1.5);
      beam(x,z,4,4,2.5,4.5);rail(x,z,4,.42,7);
    }
    cover(144+s*6,42+s*5,2,6);
    cover(144+s*8,104+s*6,2.5,9);
    cargo(144+s*15,104-s*5,6,3,2.35);
    beam(144+s*7,104-s*12,2.5,2.5,10);
    // South settling basin and the pipes above it have no interior walls.
    t(144+s*15,166,10,29,'track');
    for(const i of side){
      const x=144+15*s;
      beam(x,166+i*11,9,2,6.3);cover(144+s*8,166+i*7,4,2);
    }
    for(const j of [-1,0,1])beam(144+15*s+j*3,166,2.1,32,2,6.3);
    cover(144+s*12,166+4*s,8,2,1.2);
  }
  for(const s of side)beam(144+s*7,104,2,26,2.1,10);
  beam(144,104,12,2.5,2.1,10);
  ramp(141.3,58,0,1,4);ramp(146.7,148.9,0,-1,4);
  // Upstream: long dry settling channels leading to raised pump houses.
  for(const z of [42,166]){
    gatehouse(72,z,30,32);
    for(const s of side){
      t(29,z+11*s,46,12,'track');beam(29,z+16*s,43,1.4,2.3);
      for(const x of [13,32,47])cover(x,z+8*s,5.1,2.7);
      cargo(105,z+7*s,7,4);
    }
    lane(97,z,28,7);beam(70,z,7,6,6,floorHeight);
    ramp(87,z-8,-1,0);
  }
  room(52,79,92,129,{W:[91,113],E:[88,119],N:[63,83],S:[69]});
  for(const x of [62,82]){
    wall(false,x,82,126,[91,111]);
    cover(x+3,104,4,2);cargo(x-4,121,4,3);
  }
  cover(27,104,2,9);cover(45,95,3,7);cover(41,118,7,2);
  for(const z of [13,71,137,196]){
    block(23,z,26,13,9);cargo(80,z,18,5);cover(51,z,8,2);
  }
  for(const z of [61,87,121,147])cover(102,z,4,7);
  // Downstream: two dry spillways and suspended transformer platforms.
  for(const z of [42,166]){
    lane(233,z,110,14);
    for(const s of side){
      beam(238,z+s*14,80,3.6,3.6);
      for(let j=0;j<4;j++)beam(207+j*19,z+s*17,3.4,7,6);
      cargo(205,z+s*6,5,5,2.35);cover(230,z+s*5,7,3);
      beam(244+s*12,z,.88,27,1.2,7);for(const a of side)beam(244+s*12,z+a*13,1.4,1.4,3.4,3.6);
    }
    roof(248,z,18,24);
    cargo(248,z,5,4,2.4,floorHeight);cover(268,z,3,8);
    ramp(239,z,1,0);
    for(const s of side)beam(256,z+8*s,1.2,1.2,11);
    beam(256,z,1.6,21,1.6,11);
  }
  gatehouse(209,104,38,35);gatehouse(258,78,27,23);gatehouse(258,130,27,23);
  for(const z of [13,74,134,194]){
    cargo(208,z,9,5);cover(185,z,2.4,8);cover(232,z,7,2);
  }
  for(const x of [182,239,262])cover(x,104,2.3,8);
  p('水轮间',144,42);p('调压室',144,104);p('沉砂池',144,166);p('泵站',72,104);p('泄洪渠',247,52);
}


function quarter(m,{plan,b,t,p,room,wall,lock,block,deck,ramp,beam,rail,cover,cargo,lane,roof,gatehouse}){
  plan('雨巷旧城',240,180,[12,90],[228,90],[120,90],[[118,31],[122,149]]);
  const Arcade=lock(112,53,'door','开启市场卷门','从北市直接穿过拱廊进入钟楼广场。');
  const Shop=lock(94,90,'glass','击破药店橱窗','从西侧药房切入广场，避开钟楼后的狙击线。');
  const Stop=lock(152,138,'break','炸开站务室后墙','东面巷道和公交站之间出现一条侧路。');
  t(120,90,240,180,'room');
  lane(120,90,240,13);lane(120,121,240,10);
  for(const x of [50,186])lane(x,90,11,180);
  lane(120,149,170,10);
  t(120,89,51,50,'paint');
  // Compact tenements and stacked walkable roofs to flank the square.
  room(61,64,94,112,{N:[81],S:[69,88],E:[74,[90,6,Shop],105],W:[82,99]});
  wall(true,86,61,94,[71,85]);
  cover(80,95,9,1.7);cargo(69,72,6,3,2.2);cover(90,80,1.5,5);
  room(146,70,177,110,{N:[166],S:[160],E:[82,98],W:[76,103]});
  wall(false,163,70,110,[86,97]);cover(153,92,2,9);cargo(170,105,5,3);
  block(75,74,17,13,8,floorHeight);block(159,95,14,24,9.5,floorHeight);
  ramp(94,80,-1,0);ramp(146,85,1,0);
  // A hollow campanile at the south edge of the square with four open arches.
  for(const i of side)for(const j of side)beam(120+6*i,106+5*j,2.2,2.2,7);
  deck(120,106,16,14,7);block(120,106,12,11,14,7.32);
  b(120,106,14,13,3.5,'wall',21.32);beam(120,106,15,14,.9,24.82);
  for(let i=0;i<4;i++)beam(120,106,13-i*3,13-i*3,1.7,25.72+1.7*i);
  beam(120,106,.6,.6,3,32.52);
  for(const s of side){
    cover(120+7*s,90+4*s,2.4,6.5);cover(120+12*s,74,7,2);
    roof(120+18*s,105,9,11,3.5);cargo(120+18*s,106,5,3,1.94);
  }
  room(90,46,136,63,{N:[101,125],S:[112,128],W:[54],E:[54]});
  // The shutter cuts across the middle of a public passage, with two
  // smaller rooms on either side. Southern shopfronts have separate doors.
  wall(true,53,90,136,[[112,7,Arcade]]);
  for(const x of [105,119])wall(false,x,53,63,[58]);
  for(const s of side){
    const x=112+s*17;
    for(const z of [15,33]){
      roof(x,z,14,10,3.2);
      cover(x,z,9,2.5);cargo(x+4*s,z+3,3,2,1.72);
    }
    cover(115+8*s,31-s*7,2,5);
  }
  block(112,8,18,10,9);gatehouse(68,27,25,33);
  room(149,14,178,57,{N:[158],E:[24,45],S:[159],W:[28,47]});
  wall(true,38,149,178,[167]);cover(160,23,8,2);cover(168,48,7,2);
  ramp(90,59,1,0);ramp(155,57,0,-1);
  // Southern interchange with open buses, a ticket booth and split platforms.
  room(152,128,175,163,{N:[168],E:[139,155],W:[[138,5,Stop],155],S:[161]});
  cover(164,144,8,1.7);cargo(156,158,4,3);
  function bus(x,z){
    t(x,z,26,7,'track');
    room(x-10,z-2.4,x+10,z+2.4,{N:[[x-6,3.4],[x+6,3.4]],S:[[x-5,3.4],[x+6,3.4]]},3);
    for(const i of side)cover(x,z+i*1.5,6,.8,.97);
    beam(x,z,6,2,.53,3.32);
  }
  bus(119,132);bus(135,165);bus(80,151);
  for(const s of side){
    cover(125+9*s,149-4*s,2,6);cover(100,149+10*s,6,2);
    for(const x of [78,115,151])t(x,149+s*8,19,.15,'stripe');
  }
  roof(93,132,14,12,3.8);cover(93,132,9,2);
  block(57,151,14,36,12);block(78,170,23,13,7);
  // Residential back alleys with different choke positions to the civic core.
  for(const s of side){
    const X=a=>120+s*(120-a);
    gatehouse(X(25),60,29,27);gatehouse(X(27),120,29,25);
    block(X(16),18,22,24,14);block(X(37),31,12,19,8);
    block(X(19),155,25,31,9);
    for(const [x,z,w,d] of [[30,91,3,8],[45,80,6,2],[44,104,5,2],[54,60,2,6],[45,144,3,6],[9,39,8,2],[53,20,2,7]])cover(X(x),z,w,d);
  }
  cover(66,124,6,2);cargo(180,121,6,3);cover(142,34,2,6);cover(140,63,3,3);
  p('北市',118,31);p('钟楼广场',120,90);p('公交总站',122,149);p('药房',76,90);p('站务室',163,152);
}

