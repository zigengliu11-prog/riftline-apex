// Metres, x east and z south. All paths have visible ground or a raised deck.
// Standard actions are mirrored to put the two starts on equal footing.
export function orbit(m){
  if(m.id===2)station(m);
  else foundry(m);
}

// Five-metre lifts in level, 20 × 25 cm risers. The outer end is at ground level.
function stairs(box,x,z,dx,dz,width=6){
  for(let k=0;k<20;k++){
    const t=(k+.5)*.75;
    box(x+t*dx,z+t*dz,dx?.75:width,dz?.75:width,(k+1)*.25,'step');
  }
}

function station(m){
  const {box,tile,point,action}=m;
  m.start=[16,88];m.end=[264,88];m.goal=[140,88];
  const wing=action(48,88,'开启对接舱气闸','两侧外闸同步升起，出生舱可以直接抢入中环。');
  const seal=action(83,88,'撤下隔离板','中环检修道贯通。桥上的守军能从侧面看见出口。');
  const core=action(120,88,'打穿观察窗','击碎两侧观察窗，从正面穿进核心舱，原来的侧翼入口仍然保留。');
  point('北侧外环',140,11);point('对接舱',26,52);point('上层连桥',104,53);
  point('休眠舱',208,148);point('南侧外环',140,165);

  // Exposed outer service loop, with stepped corners cutting back the hull.
  tile(140,88,278,12,'road');tile(140,88,42,40,'room');
  tile(140,88,22,20,'zone');
  for(const a of [-1,1]){
    tile(140,88+76*a,180,14,'road');
    tile(140,88+76*a,171,.5,'stripe');
    for(const dt of [-6,6])box(140+dt,88+8*a,5,1.2,1.25,'cover');
    // Habitation modules to the north and south of the reactor.
    const Z=t=>88+t*a;
    tile(140,Z(50),46,26,'room');
    box(140,Z(51),6,8,14,'block');box(140,Z(51),4,5,3,'beam',14);
    for(const side of [-1,1]){
      const X=t=>140+t*side;
      for(let i=0;i<6;i++){
        const w=46-7*i;
        box(X(140-w/2),Z(84.5-7*i),w,7,4+i*.5,'block');
        box(X(140-w),Z(84.5-7*i),.6,7,1,'rail',4+i*.5);
        tile(X(140-w-9),Z(84.5-7*i),17,7,'road');
      }
      tile(X(132),Z(22),12,44,'road');
      box(X(121),Z(28),7,14,6,'block');
      box(X(108),Z(28),6,2,1.5,'cover');
      // Outer ring dotted with small shelter pods, two openings each.
      tile(X(74),Z(51),42,22,'room');
      box(X(80),Z(40),25,1,4);
      box(X(57),Z(40),9,1,4);
      box(X(67),Z(62),29,1,4);
      box(X(93),Z(62),4,1,4);
      box(X(94),Z(46),2,13,4);
      box(X(53),Z(55),1,14,4);
      box(X(74),Z(51),7,7,6,'block');
      box(X(64),Z(55),3,3,1.25,'cover');
      box(X(84),Z(47),2,5,1.3,'cover');
      box(X(74),Z(51),45,23,.45,'deck',4);
      box(X(51),Z(74),4,9,2,'cargo');
      box(X(12),Z(80),6,4,1.55,'cover');
      // Three-quarter bays create a curved wall around the central atrium.
      box(X(15),Z(17),6,4,4);
      box(X(11),Z(20),4,4,4);
      box(X(18),Z(10),1,10,4);
      box(X(18),Z(4.5),2,1,4,'beam');
      tile(X(29),Z(15),12,34,'paint');
      // Reactor utilities and entries from the outer loop.
      box(X(21),Z(43),1,13,5);
      box(X(21),Z(60),1,7,5);
      box(X(15),Z(63),12,1,5);
      box(X(12),Z(44),4,3,1.3,'cargo');
      box(X(12),Z(56),8,2,1.6,'cover');
      box(X(10),Z(37),11,1,3.5,'glass');
      box(X(64),Z(32),4,3,1.6,'cover');
    }
  }
  // The elevated rectangular service walk is accessible from four stair heads.
  // Blue stair starts (104,34) and (104,142), red (176,34) and (176,142).
  for(const s of [-1,1]){
    const X=t=>140+t*s;
    box(X(111),88,3,7,2.65,'cargo');
    for(const a of [-1,1]){
      const Z=t=>88+t*a;
      tile(X(113),Z(18),30,9,'road');
      box(X(103),Z(11),2,10,2.7,'wall');
      box(X(92),Z(15),5,20,5,'door',wing?4:0);
      box(X(90),Z(4.5),3,1,5.2,'beam');
      box(X(55),Z(20.5),4,15,4,'door',seal?4.5:0);
      box(X(55),Z(8.5),1.5,9,4,'glass',seal?4.5:0);
      box(X(55),Z(4),3,1,4.5,'beam');
      box(X(71),Z(12),9,3,1.25,'cover');
      box(X(45),Z(15),2,4,2.25,'cargo');
      box(X(36),Z(29),4,3,4.5,'beam');
      box(X(36),Z(18),4,3,4.5,'beam');
      box(X(37.75),Z(33),2.5,.6,.9,'cover',5);
      for(const side of [-1,1]){
        box(X(36+side*2.85),Z(12),.22,18,1.1,'rail',5);
        box(X(36+side*2.85),Z(35),.22,8,1.1,'rail',5);
      }
      stairs(box,X(36),Z(54),0,-a);
      box(X(17),Z(27),5,4,4.5,'beam');
      box(X(23),Z(24.75),13,.45,.98,'cover',5);
      box(X(16),Z(29.36),28,.22,1.05,'rail',5);
    }
    box(X(36),88,6,78,.5,'deck',4.5);
    box(X(90),88,2.5,8,1.6,'beam',3.4);
    box(X(55),88,2.5,8,1.15,'beam',3.35);
    box(X(18),88,2,8,.7,'beam',3.3);
    if(!wing)box(X(90),88,1.35,8,3.4,'door');
    if(!seal)box(X(55),88,1.25,8,3.35,'door');
    if(!core)box(X(18),88,.38,8,3.3,'break');
    for(const v of [-5.6,5.6])tile(X(71),88+v,108,.4,'stripe');
    box(140,88+s*27,66,5,.5,'deck',4.5);
    box(140,88+s*27,6,1,1.1,'cover',5);
  }
}

function foundry(m){
  const {box,tile,point,action}=m;
  m.start=[15,146];m.end=[285,54];m.goal=[150,100];
  const stack=action(57,139,'吊走货柜','桁架把主箱移至轨道尽头，同步提起相邻两组货柜。');
  const slide=action(96,116,'移动冲压机','冲头升起，钢板沿导轨滑开，成为侧路的掩体。');
  const shutter=action(132,105,'炸开炉门','打穿熔炉两侧的薄壁，进入目标区的检修通道。');
  point('冷却塔群',41,27);point('西侧料场',41,100);
  point('铸造大厅',155,51);point('废料仓',156,150);
  point('东侧料场',255,92);point('回收轨道',222,185);
  // Unlike the space station, the symmetry axis is now a half turn. The two
  // local approaches meet on the diagonal across three perpendicular rail yards.
  tile(150,100,298,196,'paint');
  tile(150,100,290,18,'road');
  tile(150,100,30,56,'room');
  tile(150,100,18,18,'zone');
  for(const flip of [0,1]){
    const X=x=>flip?300-x:x,Z=z=>flip?200-z:z;
    const B=(x,z,...a)=>box(X(x),Z(z),...a);
    const T=(x,z,...a)=>tile(X(x),Z(z),...a);
    // The crane moves a single load to the siding while lifting two stacks.
    T(64,117,18,144,'track');
    for(const x of [58,70])T(x,117,.6,144,'stripe');
    T(30,146,56,14,'road');T(94,176,172,12,'road');
    T(87,128,53,13,'road');T(115,112,36,12,'road');
    T(121,92,11,151,'track');
    for(const x of [113,129])T(x,95,.55,161,'stripe');
    // Safety baffles and loading racks in the two respawn yards.
    B(29,141,4,8,2.8,'cargo');
    B(17,130,10,3,1.25,'cover');
    B(38,158,12,4,5,'cargo');B(41,164,6,4,2.5,'cover');
    B(8,172,12,18,12,'block');
    B(29,188,17,12,5,'cargo');B(40,190,4,9,3,'cargo');
    B(36,123,7,8,6,'block');
    // Four overhead cranes in the rail yard.
    for(const z of [54,97,155,185]){
      for(const x of [54,74]){
        B(x,z,2.6,3.2,10,'beam');B(x,z,4,4,1.3,'cover');
      }
      B(64,z,27,2.5,1.8,'beam',10);
    }
    for(const x of [54,74]) B(x,119,1,136,1.2,'rail',11.8);
    const load=stack?181:129;
    B(64,load,12,13,5.5,'cargo');
    B(64,load,21,2,1,'beam',13);
    for(const n of [-1,1]) B(64+n*4.5,load,.27,.27,7.5,'beam',5.5);
    for(const z of [103,116,142,155]){
      const lift=z>130&&stack?4.5:0;
      B(64,z,12,13,4.5,'cargo',lift);B(64,z,11,12,3.5,'cargo',lift+4.5);
      if(z>130){
        B(64,z,21,2,1,'beam',13);
        for(const n of [-1,1])B(64+n*4.5,z,.27,.27,5-lift,'beam',8+lift);
      }
    }
    // Off-center sheds have a west and east entrance plus a side exit.
    T(31,78,37,51,'room');
    for(const x of [12,50]){
      B(x,63,1,22,6);B(x,92,1,23,6);
      B(x,77,1,7,2.25,'beam',3.75);
    }
    B(31,52,39,1,6);
    B(20,103,17,1,6);B(43,103,15,1,6);
    B(31,78,39,52,.6,'deck',6);
    B(25,76,2,16,4);B(37,86,6,3,1.5,'cover');
    B(40,65,12,7,3,'cargo');B(21,94,4,4,3,'cargo');
    B(33,78,2,5,1.3,'cover');
    // Three tall staggered stacks and the cooler tubes between them.
    for(const [x,z,height] of [[14,13,26],[30,29,20],[46,13,23]]){
      B(x,z,12,12,6,'block');
      B(x,z,7,7,height-6,'beam',6);
      B(x,z,8,8,1.6,'cargo',height-1.6);
      B(x,z,4,4,3,'beam',height);
    }
    for(const z of [12,18])B(30,z,36,2,2,'beam',7);
    for(const x of [94,109]){
      B(x,20,10,23,8,'block');B(x,20,7,19,3,'beam',8);
    }
    B(73,21,9,6,4,'cargo');B(62,32,4,17,3,'cargo');
    B(98,49,28,7,7,'wall');B(102,60,9,5,1.25,'cover');
    B(83,70,3,14,6,'cargo');B(92,79,8,4,1.35,'cover');
    B(64,67,9,12,2.7,'cargo');
    // Sliding press and a walkable inspection gantry overlooking the machine.
    T(103,117,14,67,'track');
    B(103,92,11,30,7,'block');B(103,139,11,28,7,'door',slide?4.5:0);
    B(103,116,10,18,2,'beam',5.5);
    for(const z of [106,126])B(103,z,13,2,7.5,'beam');
    B(slide?117:103,slide?96:116,10,18,5.5,'door');
    B(110,96,27,1.4,1.1,'beam',8);
    B(103,106,1.4,22,1.1,'beam',8);
    B(87,156,13,6,1.5,'cover');
    // Raised service deck, 5 m above the floor, with stairs at both ends.
    B(103,166,46,6,.5,'deck',4.5);
    for(const z of [65,144])B(119,z,3,6,2.1,'cargo');
    for(const x of [82,124]){
      B(x,166,2,4,4.5,'beam');
      const sign=flip?-1:1;
      stairs(box,X(x),Z(184),0,-sign);
    }
    B(103,163.25,39,.5,1.1,'rail',5);
    B(103,168.75,32,.5,1.1,'rail',5);
    // Two very different approaches meet at a blast furnace inspection room.
    B(134,92,3,18,6);
    B(134,112,3,22,2.5,'beam',3.5);
    if(!shutter)B(134,112,1,22,3.5,'break');
    B(139,85,8,5,6,'block');
    B(145,111,5,2,1.35,'cover');
    B(153,108,3,2,1.3,'cargo');
    B(140,100,1.2,3,1.3,'cover');
    // Broad service hangars on the map edges provide a second flank.
    T(153,46,43,42,'room');
    B(144,25,25,1,7);B(170,25,10,1,7);
    B(160,67,28,1,7);B(135,67,8,1,7);
    B(132,34,1,18,7);B(132,59,1,16,7);
    B(174,41,1,32,7);
    B(153,46,43,43,.65,'deck',7);
    B(148,39,9,8,4,'block');B(157,54,11,3,1.3,'cover');
    B(164,40,2,15,3,'cargo');
    B(147,14,4,5,1.8,'cover');
    B(152,75,6,3,1.45,'cover');
  }
}
