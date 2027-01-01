// Two parallel trains in the reference frame of both decks, 8 cars of 25 m per consist.
// Outer walls mark carriage ends; blue starts on the south consist, B is a doorway into the north command car.
export function train(m){
 const {box,tile,point,action}=m;
 m.start=[14,43];m.end=[202,15];m.goal=[111,15];
 tile(108,29,216,58,'void');
 const gate=action(103,36,'放下登车跳板','两列车之间新增一条通道，进攻方能直插指挥车。'),
       hole=action(67,43,'炸开货舱隔板','穿过南侧货舱，避开外廊的交叉火力。'),
       door=action(144,15,'撞碎检修玻璃','检修舱已打通，北车厢可直达。'),
       blown=action(184,35.2,'引爆尾桥','尾桥断裂！请改走 152 米处的中桥。'),
       release=action(83,36,'解锁货运车钩','联接平台已放下，货舱可从侧翼登车。'),
       switchLine=action(111,16,'切换指挥车道岔','列车驶入支线，指挥舱两侧舱门间开启直通桥。');
 m.ladders=[];
 const crossings=[152];
 if(!blown){
   crossings.push(184);
   box(186.15,35.2,1.04,.85,1.21,'break');
   m.boxes.at(-1).trigger=3;
 }
 if(gate)crossings.push(103);
 if(release)crossings.push(83);
 if(switchLine)crossings.push(117);
 // Only the console chassis is solid. Buttons and grips sit within its footprint.
 box(80.58,36.49,.84,.67,1.13,'console');
 box(110.68,17.24,1.14,.58,1.13,'console');
 for(let x of crossings){
  tile(x,29,6,14,'track');tile(x,29,4.5,14,'road');
  for(let dx of [-2.9,2.9])box(x+dx,29,.18,14,1.25,'rail');
  for(let z=24;z<35;z+=1.5)tile(x,z,5,.09,'stripe')
 }
 function side(lo,hi,z,gaps,h=3.6,k='wall',d=.4){
  let p=lo;for(const [x,r] of [...gaps.sort((a,b)=>a[0]-b[0]),[hi,0]]){
   const e=x-r;if(e>p)box((p+e)/2,z,e-p,d,h,k);p=x+r
  }
 }
 for(let z of [15,43]){
   const dir=z===15?1:-1;
   tile(108,z,200,14,'road');tile(108,z,200,10,'room');
   for(let dx of [-1,1]){
    box(108+100*dx,z,.48,14,3.4,'block');
    // Solid collision volume inside the modelled locomotives, including the cab above the deck.
    box(108+104.25*dx,z,8,13.88,7.58,'locomotive');
    tile(108,z+dx*6.4,200,.22,'stripe')
   }
   side(8,208,z-dir*7,[],1.45,'rail',.32);
   side(8,208,z+dir*7,crossings.map(x=>[x,3]),1.45,'rail',.32);
   // Access corridors remain open on both flanks, except at the two guarded bulkheads.
   for(let i=0;i<8;i++){
    const x=20.5+i*25, enclosed=(i+Number(z===15))%3!==0;
    tile(x,z,24.2,9.8,enclosed?'room':'paint');
    for(const dz of [-1,1]){
     if(enclosed){
      let e=x+(i%2?4:-4);
      if(z===15&&i===3)e=103;
      if(z===43&&i===3)e=103;
      side(x-11.7,x+11.7,z+dz*5,[[e,1.7]]);
      box(e,z+dz*5,3.4,.42,.8,'beam',2.8);
     }
    }
    if(enclosed){
      box(x,z,23.5,10,.28,'deck',3.6);
      for(const side of [-1,1])m.ladders.push({x:x+(i%2?-6.45:6.45),z:z+side*5.88,side});
      box(x-2,z+dir*3.12,2.65,1.35,.86,'cover',3.88);
      // Leave space for a full strafe in either direction from the two team spawns.
      const spawnDeck=z===43&&i===2||z===15&&i===4;
      box(x+(spawnDeck?.25:4.5),z-dir*3.12,2.65,1.35,.86,'cover',3.88);
    }else box(x,z,23.5,3,.22,'deck',3.66);
    if(i<7){
      const nextEnclosed=(i+1+Number(z===15))%3!==0;
      box(x+12.5,z,1.5,enclosed&&nextEnclosed?10:3,.22,'deck',3.66);
    }
    for(let k of [-1,1]){
      const xx=x+k*11.7;
      for(let sign of [-1,1])box(xx,z+sign*3.27,.5,3.3,3.6,'wall');
      box(xx,z,.56,3.25,.7,'beam',2.9)
    }
    for(let k of [-1,1]){
     if(k>0&&!enclosed&&i!==7)continue;
     const xx=x+k*6.5;
     box(xx,z+dir*k*3.1,4.4,2.4,k>0?1.15:2.15,i%2?'cargo':'cover');
    }
    if(i===1||i===4||i===6)box(x+1,z-dir*.8,1.5,2.3,1.25,'cover');
    if(!enclosed&&i!==7){
      const side=i===3?-dir:dir;
      for(let j=0;j<12;j++)box(x+3.7+j*.56,z+3.48*side,.58,2.38,(j+1)*.32,'step');
      box(x+10.95,z+3.14*side,1.6,3.28,.22,'deck',3.66);
    }
   }
 }
 for(let [x,z,on,kind] of [[67,43,hole,'break'],[144,15,door,'glass']]){
   for(let k of [-1,1])box(x,z+k*3.35,.6,3.45,3.55,'wall');
   if(!on)box(x,z,.56,3.3,3.5,kind)
 }
 tile(111,15,11,7,'zone');
 point('登舰段',153,29);point('指挥车',113,4);point('货运舱',69,54);point('检修车',184,4);point('动力车',177,54)
}
