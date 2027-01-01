// Scale sheet. Metres, positive Z is south. 1.8 m player, 2.8 m doorway head,
// 4.34 m roof, 14 x 0.31 m risers on each north/south pair of stairways.
// City 240 x 168. Opposite spawns (12,84), (228,84). Meet (120,84).
// West arrival: stepped shop roof, north truck lane, south courtyard, or
// breach the brick shop and raise the apartment gate. East arrival mirrors it.
// Lab 196 x 156. Spawns (10,78), (186,78). Meet (98,78).
// Octagon within octagon, perimeter cooling pipes, inner cyclotron galleries.
// Outer decon locks, then a destructible observation shield across the core.
export function streets(m) {
  if (m.id === 0) city(m)
  else lab(m)
}

function kit(m, invert) {
  const X = x => invert ? m.w - x : x, Z = z => invert ? m.d - z : z
  const b = (x,z,...args) => m.box(X(x), Z(z), ...args)
  const t = (x,z,...args) => m.tile(X(x), Z(z), ...args)
  const h = (z,a,e,height=4,kind='wall',y=0,th=.8) => b((a+e)/2,z,e-a,th,height,kind,y)
  const v = (x,a,e,height=4,kind='wall',y=0,th=.8) => b(x,(a+e)/2,th,e-a,height,kind,y)
  function gate(line, p,a,e,mid,wide,blocked, height=4) {
    const lo=mid-wide/2, hi=mid+wide/2
    if (a<lo) line(p,a,lo,height)
    if (hi<e) line(p,hi,e,height)
    line(p,lo,hi,height-2.8,'beam',2.8)
    if (blocked) line(p,lo,hi,2.8,blocked,0,.78)
  }
  function steps(x,lip) {
    for (let i=1;i<=14;i++)
      b(x,lip-(14.5-i)*.8,4,.8,.31*i,'step')
    for(const side of [-1,1]) {
      for(let j=0;j<7;j++) b(x+side*2.1,lip-(6.5-j)*1.6,.2,1.6,1.3+.62*j,'rail')
    }
  }
  return {b,t,h,v,gate,steps}
}

function city(m) {
  m.start=[12,84]; m.end=[228,84]; m.goal=[120,84]
  const shop=m.action(66,84,'爆破店铺后墙','从沿街店面直穿后巷，绕开北侧货车道。')
  const lobby=m.action(90,84,'升起公寓卷帘门','打开西楼大堂，从柜台旁进入中庭。')
  const east=m.action(150,84,'击碎东楼橱窗','打通东侧展厅，让红方从街角切入中庭。')
  const {t,b,h,v}=kit(m,false)
  t(120,84,240,168,'room')
  t(120,41,240,14); t(120,127,240,14)
  for(const x of [35,77,163,205]) t(x,84,12,168)
  for (const z of [41,127]) for(let x=6;x<240;x+=12) t(x,z,5,.3,'stripe')
  t(120,84,24,74,'paint'); t(120,84,16,16,'zone')
  // Two raised spans connect the apartment roofs over the open courtyard.
  for(const z of [67,101]) {
    b(120,z,24,4,.34,'deck',4)
    for(const i of [-1,1]) {
      h(z+1.96*i,108,132,.88,'rail',4.34,.18)
      b(120+i*6,z,1.4,2.5,4,'beam')
    }
  }
  for(const turn of [false,true]) {
    const {b,t,h,v,gate,steps}=kit(m,turn)
    // Recessed spawn, bus shelter and alley routes. The dog-leg barricades
    // block the full east-west sightline even with all three actions toggled.
    t(12,84,16,16,'paint')
    b(26,84,3,9,1.1,'cover')
    b(18,71,6,2,1.15,'cover')
    b(18,97,6,2,1.15,'cover')
    for(const z of [18,150]) b(15,z,23,25,13,'block')
    for(const z of [58,112]) {
      const a=z-11,e=z+11
      t(14,z,21,22,'room')
      v(3,a,e); gate(v,25,a,e,z,5)
      gate(h,a,3,25,10,4); gate(h,e,3,25,18,4)
      b(14,z,7,2,1.25,'cover')
      b(14,z,23,23,.34,'deck',4)
    }
    // Three shop bays under a single walkable roof. The central rear wall
    // is the breach. Side arcades have independent front and rear entrances.
    t(54,90,24,70,'room')
    gate(h,55,42,66,61,4); gate(h,125,42,66,49,4)
    gate(v,42,55,70,62,5); gate(v,42,70,100,84,6)
    gate(v,42,100,125,113,6)
    if(turn) v(66,55,125)
    else gate(v,66,55,125,84,5,shop ? null:'break')
    gate(h,70,42,66,51,4); gate(h,100,42,66,59,4)
    b(54,90,25,71,.34,'deck',4)
    steps(54,54.5)
    b(55,75,8,2,1.06,'cover')
    b(59,94,2,7,2.15,'cargo')
    b(52,109,8,1.4,1.08,'cover')
    b(61,116,4,3,2.1,'cargo')
    b(54,62,4,1.8,1.3,'cover')
    v(42,56,125,.7,'rail',4.34,.24)
    v(66,56,125,.7,'rail',4.34,.24)
    b(57,79,9,14,9.6,'block',4.34)
    b(58,78,6,9,2.3,'beam',13.94)
    b(49,107,9,10,5.3,'block',4.34)
    b(40,84,4,24,.32,'deck',3.2)
    for(const z of [72,79,89,96]) b(38.2,z,.45,.45,3.2,'beam')
    b(40,62,4,10,.32,'deck',3.2)
    b(40,114,4,12,.32,'deck',3.2)
    // Street frontage and apartment. A through room is accessed from the
    // courtyard, its outer wall is sealed until the specified event.
    t(99,79,18,62,'room')
    gate(v,90,48,110,84,6,turn?(east?null:'glass'):(lobby?null:'door'))
    gate(v,108,48,110,84,5)
    gate(h,48,90,108,95,3.6); gate(h,110,90,108,101,4)
    gate(h,69,90,108,104,3.6)
    gate(h,96,90,108,95,3.6)
    b(99,79,19,63,.34,'deck',4)
    steps(101,47.5)
    b(97,57,6,3,1.1,'cover')
    b(99,77,2,7,1.28,'cover')
    b(101,92,8,2,1.25,'cover')
    b(97,103,3,2,1.6,'cargo')
    v(90,49,109,.9,'rail',4.34,.3)
    b(96,80,9,16,17,'block',4.34)
    b(96,78,6,10,6,'block',21.34)
    b(102,98,4,4,1.2,'cover',4.34)
    // Angled interior approach around the bronze sculpture.
    b(113,81,3,4,2.8,'beam'); b(114,93,5,2,1.2,'cover')
    b(122,53,8,3,2.9,'block')
    // North logistics zone. Two-sided garages with partial walls, trucks,
    // islands and a staggered street screen the long lanes along the edges.
    b(46,17,11,24,8,'block')
    b(92,13,20,17,9,'block')
    gate(h,6,55,72,67,4)
    h(30,55,72)
    gate(v,55,6,30,13,5); gate(v,72,6,30,24,5)
    b(63.5,18,18,25,.34,'deck',4)
    b(65,16,2,5,1.15,'cover')
    gate(v,109,4,29,20,4); gate(v,131,4,29,11,4)
    h(4,109,131); gate(h,29,109,131,119,7)
    b(120,16.5,23,26,.34,'deck',4)
    b(117,14,3,7,2.75,'cargo')
    b(125,21,4,4,1.25,'cover')
    b(145,27,6,13,2.4,'cargo')
    b(155,10,8,9,2.4,'cargo')
    b(180,15,28,19,12,'block')
    b(146,41,13,3.4,3.2,'cargo')
    b(178,33,10,3,1.1,'cover')
    b(74,43,10,3,1.3,'cover')
    b(80,76,3.6,11,3.25,'cargo')
    b(73,97,4,8,1.1,'cover')
    b(80,117,10,2.6,2.5,'beam')
    b(33,103,3,10,2.2,'cargo')
    b(37,65,4,5,1.1,'cover')
    b(105,122,4,4,1.2,'cover')
  }
  m.point('修车库',120,17);m.point('沿街商铺',54,112)
  m.point('西公寓',99,59);m.point('货运巷',162,78)
  m.point('东天桥',120,101);m.point('仓储区',60,153)
}

function lab(m) {
  m.start=[10,78]; m.end=[186,78]; m.goal=[98,78]
  const west=m.action(42,78,'开启消毒闸门','跳过北侧消毒通道，从西翼进入环形走廊。')
  const glass=m.action(68,78,'解除双侧隔离','解除东西两侧观察窗的隔离屏障，双方都能直取中央反应室。')
  const east=m.action(154,78,'打开卸货气闸','红方可以从装卸口穿过外环，进入东翼。')
  const {t,b,h,v}=kit(m,false)
  t(98,78,196,156,'room')
  for (const [w,d] of [[112,52],[88,96],[48,124]]) t(98,78,w,d,'paint')
  for (const [w,d] of [[60,36],[40,60],[24,70]]) t(98,78,w,d,'zone')
  t(98,78,37,31,'room'); t(98,78,13,13,'zone')
  // The complete ceiling leaves a continuous 8.5 m volume over the labs,
  // the inner observation balconies overhang the central hall by 5 m.
  b(98,78,196,156,.55,'deck',8.5)
  h(.25,0,196,8.5,'wall',0,.5); h(155.75,0,196,8.5,'wall',0,.5)
  v(.25,0,156,8.5,'wall',0,.5); v(195.75,0,156,8.5,'wall',0,.5)
  for (const turn of [false,true]) {
    const {b,t,h,v,gate,steps}=kit(m,turn)
    // Exterior undercroft: staggered vestibules feed two independent
    // coolant corridors. Airlocks are full height, not low jumpable props.
    t(13,78,26,24,'paint')
    t(34,78,16,10,'zone')
    b(20,78,3,8,1.12,'cover')
    b(27,78,2,3.5,4.2,'beam')
    b(32,72,3,5,1.12,'cover'); b(32,84,3,5,1.12,'cover')
    gate(h,58,0,25,12,5,null,8.5)
    gate(h,98,0,25,12,5,null,8.5)
    gate(v,25,58,98,78,13,null,8.5)
    // First lock ring. A staircase footprint never cuts across a door.
    gate(v,42,52,104,78,7,(turn?east:west)?null:'door',8.5)
    for (const sign of [-1,1]) {
      const Z=n=>78+(n-78)*sign
      const cut=(x,z,end,mid,w)=>gate(v,x,Math.min(Z(z),Z(end)),Math.max(Z(z),Z(end)),Z(mid),w,null,8.5)
      h(Z(52),42,54,8.5)
      cut(54,30,52,39,5)
      h(Z(30),54,74,8.5)
      v(74,Math.min(Z(16),Z(30)),Math.max(Z(16),Z(30)),8.5)
      t(53,Z(39),13,4,'stripe')
      // Clean-room test stations and divider screens in the outer ring.
      b(51,Z(62),6,4,1.2,'cover')
      b(62,Z(69),2,6,2.7,'beam')
      b(67,Z(46),5,6,3.4,'cargo')
      b(76,Z(37),3,6,1.14,'cover')
      b(48,Z(72),5,1.5,1,'cover')
      b(56,Z(73),1,6,2.8,'beam')
      // Step the inner chamber inwards a second time, so a flanker rotates
      // through two right angles before emerging at a blind side of B.
      h(Z(60),68,78,8.5)
      v(78,Math.min(Z(48),Z(60)),Math.max(Z(48),Z(60)),8.5)
      h(Z(48),78,86,8.5)
      v(86,Math.min(Z(43),Z(48)),Math.max(Z(43),Z(48)),8.5)
      b(76,Z(66),3,5,3,'beam')
      b(84,Z(58),4,8,1.18,'cover')
      b(87,Z(72),4.5,4.5,2.3,'cover')
      b(92,Z(64),2,4,8.5,'beam')
      b(93,Z(82),3,3,1.05,'cover')
      // Pressure suites in the wings, each with a working east/west and
      // north/south entrance; full-height utility spines split long lanes.
      h(Z(9),8,42,8.5)
      cut(8,9,44,30,5); cut(42,9,44,36,4)
      gate(h,Z(44),8,42,29,5,null,8.5)
      gate(h,Z(21),8,42,21,4,null,4)
      b(14,Z(15),5,3,2.5,'beam')
      b(35,Z(15),9,3,1.15,'cover')
      for(let px of [16,24,32]) b(px,Z(32),3,8,1.17,'cover')
      b(39,Z(24),2,5,2.5,'cargo')
      t(25,Z(32),33,22,'paint')
      b(52,Z(14),4,12,8.5,'beam')
      b(64,Z(19),4,10,8.5,'beam')
      b(37,Z(57),4,4,1.2,'cover')
      b(17,Z(51),6,3,1.25,'cover')
    }
    gate(v,68,60,96,78,6,glass?null:'glass',8.5)
    // Distinct north/south flanks: long side channel, mantraps, scanner
    // equipment and a no-crossfire stagger leading into the reaction hall.
    gate(h,16,74,122,98,8,null,8.5)
    gate(h,43,86,110,98,7,null,8.5)
    b(98,28,7,4,3.2,'beam')
    b(88,23,5,5,1.13,'cover')
    b(108,33,5,5,1.13,'cover')
    b(87,7,8,4,3.6,'cargo')
    b(111,7,5,5,1.3,'cover')
    // Elevated lab balconies. Keep a clear 4m passage under each catwalk.
    b(80,80,6,32,.34,'deck',4)
    steps(80,64)
    v(83,66,76,1.03,'rail',4.34,.2)
    v(83,80,94,1.03,'rail',4.34,.2)
    b(78,73,1,4,.96,'cover',4.34)
    b(81,89,2,3,1.25,'cover',4.34)
    b(95,56,3,5,2.45,'beam')
    for (const x of [74,97,122]) b(x,39,.36,25,.45,'beam',7.5)
    t(98,40,3,5,'stripe')
  }
  m.point('样本库',26,30); m.point('冷却廊',98,28)
  m.point('环形走廊',56,93); m.point('观测台',116,64)
  m.point('过滤室',98,128); m.point('供能舱',170,126)
}
