// Six additional fronts. All distances are metres. Roofs at 4.2 m connect
// to the street using 14 solid .30 m risers. z increases toward the south.
export function fronts(m){
 const [w,d,name,start,end,goal,build]=[
   [284,190,'七号干船坞',[12,95],[272,95],[142,95],drydock],
   [232,216,'云顶客运港',[116,10],[116,206],[116,108],terminal],
   [256,194,'旧城盐市',[13,22],[243,172],[127,94],bazaar],
   [276,170,'风切靶场',[12,123],[264,47],[138,85],range],
   [224,236,'白桦采石场',[20,211],[204,25],[112,118],quarry],
   [314,176,'深潮发电站',[12,88],[302,88],[157,88],dam]
 ][m.id-10];
 Object.assign(m,{w,d,name,start,end,goal});
 build(m,construction(m));
 const [x,z]=goal;
 m.tile(x,z,14,14,'zone');
 for(const [a,b] of m.zones||[])m.tile(a,b,14,14,'zone');
 for(const [a,b] of [start,end])m.tile(a,b,12,12,'paint')
}
function construction(m){
 const {box:b,tile:t,point:p,action}=m;
 function lock(x,z,kind,name,note,w=6){
   return [x,z,w,action(x,z,name,note)?null:kind]
 }
 // Openings are absolute along a partition. A lock supplies its own coordinates.
 function fence(vertical,line,a,e,holes=[],top=3.9){
   const wall=(x,y,h=top,kind='wall',base=0)=>{
     if(y<=x)return;
     if(vertical)b(line,(x+y)/2,.72,y-x,h,kind,base);
     else b((x+y)/2,line,y-x,.72,h,kind,base)
   };
   let lo=a;
   for(const door of holes){
     const [mid,w,kind]=Array.isArray(door)?[door[vertical?1:0],door[2],door[3]]:[door,4.8,null];
     const left=mid-w*.5,right=mid+w*.5;
     wall(lo,left);wall(left,right,top-2.82,'beam',2.82);
     if(kind)wall(left,right,2.82,kind);
     lo=right
   }
   wall(lo,e)
 }
 const v=(...a)=>fence(true,...a),h=(...a)=>fence(false,...a);
 function room(x,z,w,d,doors={},high=3.9){
   const a=x-w/2,c=x+w/2,f=z-d/2,e=z+d/2;
   h(f,a,c,doors.n,high);h(e,a,c,doors.s,high);
   v(a,f,e,doors.w,high);v(c,f,e,doors.e,high);
   b(x,z,w+.72,d+.72,.3,'deck',high);
   t(x,z,w,d,'room')
 }
 function stair(x,z,sx,sz,width=4.8,y=0){
   for(let i=0;i<14;i++){
     const q=(i+.5)*.82;
     b(x+sx*q,z+sz*q,sx?.82:width,sx?width:.82,4.2-.3*i,'step',y)
   }
 }
 function bridge(x,z,w,d,rail=true){
   b(x,z,w,d,.30,'deck',3.9);
   if(rail)for(const k of [-1,1]){
     if(w>d)b(x,z+k*(d/2-.1),w,.22,.87,'rail',4.2);
     else b(x+k*(w/2-.1),z,.22,d,.87,'rail',4.2)
   }
 }
 function pile(x,z,w=6,d=3,h=2.5){b(x,z,w,d,h,h<1.56?'cover':'cargo')}
 function low(...arr){for(const [x,z,w=6,d=2,ht=1.13] of arr)pile(x,z,w,d,ht)}
 function block(x,z,w,d,h=10,y=0){
   b(x,z,w,d,h,'block',y);
   if(h>7)b(x+1,z-1,w*.67,d*.56,1.6,'beam',h+y)
 }
 function crane(x,z,w,d,H=12){
   for(const i of [-1,1])for(const j of [-1,1])b(x+i*w/2,z+j*d/2,1.5,1.5,H,'beam');
   for(const i of [-1,1])b(x+i*w/2,z,2,d+6,1.7,'beam',H);
   b(x,z,w+14,3,1.1,'beam',H+1.7);
   b(x-w*.24,z,5,4,3,'cargo',H-1.3)
 }
 function tarmac(x,z,w,d,kind='road'){
   t(x,z,w,d,kind);
   const vert=w<d;
   for(let i=6;i<Math.max(w,d)-3;i+=12)
     t(vert?x:x+i-w/2,vert?z+i-d/2:z,vert?.33:5,vert?5:.33,'stripe')
 }
 return {b,t,p,lock,v,h,room,stair,bridge,pile,low,block,crane,tarmac}
}

function drydock(m,u){
 const {b,t,p,lock,v,h,room,stair,bridge,pile,low,block,crane,tarmac}=u;
 m.zones=[[142,32],[142,158]];
 const cargo=lock(108,95,'door','升起货舱侧门','由西岸直接进入船腹，避开船首吊机。',8);
 const bulk=lock(176,95,'break','爆破右舷隔板','贯通右舷与主货舱。');
 const bow=lock(142,54,'glass','击碎舰桥玻璃','打开船首到主货舱的中路。');
 t(142,95,284,190,'room');t(142,95,103,190,'paint');
 for(const x of [85,199])tarmac(x,95,12,190);
 // A walkable hull with bow and stern hatches, gangways on both flanks.
 room(142,95,68,82,{w:[65,cargo,125],e:[67,bulk,126],n:[bow],s:[132,154]});
 h(76,108,176,[120,144,165]);h(116,108,176,[116,142,162]);
 for(const x of [126,158]){
   pile(x,88,4,12);pile(x,103,3,5);
   b(x,99,3,3,3.9,'beam');
   pile(x,65,8,3);pile(x,125,5,4);
 }
 block(142,75,23,16,8,4.2);
 block(142,74,14,9,5,13.8);
 b(142,75,1,1,11,'beam',20.4);
 for(const k of [-1,1]){
   const x=142+k*78,r=142+k*115;
   room(x,95,24,64,{n:[x],s:[x],w:[78,96,114],e:[79,94,115]});
   for(const z of [80,110]){
     h(z,x-12,x+12,[x+4*k]);pile(x-6*k,z+5,4,3);
     bridge(142+k*50,z,32,5);
   }
   stair(x,62.64,0,-1);stair(x,127.36,0,1);
   for(const z of [30,160]){
     crane(142+k*29,z,33,27);
     block(r,z,34,37,11);
     for(const j of [-1,1]){
       pile(x+j*8,z+j*8,6,14,3.7);
       pile(142+20*k,z+j*6,10,4)
     }
     low([142+k*7,z+k*4,3,8],[142+45*k,z-6,7,2],[x,z,4,8])
   }
   pile(r,95,4,12);pile(r-k*10,84);pile(r-k*10,110);
   low([r,62,8,3],[r,128,8,3],[142+k*47,89,10,2],[142+k*48,121,8,3],[142+7*k,95+k*5,8,2])
 }
 p('船首吊机',142,19);p('西岸仓库',64,80);p('主货舱',142,95);p('右舷栈桥',191,110);p('船尾吊机',142,172)
}

function terminal(m,u){
 const {b,t,p,lock,v,h,room,stair,bridge,pile,low,block,tarmac}=u;
 m.zones=[[38,108],[194,108]];
 const checkpoint=lock(116,64,'door','放行安检闸','进入值机岛中央的快速通道。',7);
 const lounge=lock(73,108,'glass','击碎贵宾厅落地窗','打通西翼到中央厅的通路。',8);
 const claim=lock(158,108,'break','炸穿行李输送墙','从东侧行李厅切入中庭。',6);
 for(const z of [39,177])tarmac(116,z,232,13);
 // Open concourse under saw-toothed skylights. The two wings are enclosed.
 t(116,108,98,98,'room');
 for(const x of [84,100,116,132,148]){
   b(x,108,12,96,.65,'deck',11);
   for(const z of [66,89,127,150])b(x+6,z,1.7,1.7,11,'beam');
 }
 h(64,73,158,[84,checkpoint,146]);h(152,73,158,[87,116,145]);
 v(73,64,152,[82,lounge,134]);v(158,64,152,[83,claim,134]);
 for(const k of [-1,1]){
   const z=108+k*80,x=116+k*82;
   block(x,z,46,31,7);
   for(const j of [-1,1]){
     const side=116+j*39;
     room(side,z-k*8,22,24,{w:[z-k*9],e:[z-k*8],n:[side],s:[side]});
     pile(side+5,z-k*10,4,6);
     low([116+j*16,z-k*13,8,2],[116+j*13,108+k*29,16,2],[116+j*18,108+k*15,3,11]);
     b(side,108+k*30,2,12,3.8,'cargo');
   }
   b(116,z,12,3,2.4,'cargo');
   for(const i of [-1,0,1])pile(116+i*22,108+k*37,9,2,2.6);
   room(x,108,48,40,{n:[x-10,x+10],s:[x-10,x+10],w:[108],e:[108]});
   for(const j of [-1,1]){
     const a=108+j*40;
     room(x,a,39,20,{n:[x+6*j],s:[x-4*j],w:[a],e:[a]});
     t(x+6,a,11,12,'paint');pile(x-9,a-4,4,6);
     bridge(x+13*j,108+j*25,6,10);
     stair(x+19.86*k,a, k,0);
     low([x+j*8,108+6*j,9,2],[x+j*8,108-6*j,4,2],[116+9*j,108+5*k,3,5])
   }
   bridge(116+k*51.5,98,14.5,6,false);
   stair(116+k*51.5,95,0,-1);
   pile(116+k*24,108+k*7,6,3);
   b(x+6*k,108,2,2,3.9,'beam')
 }
 p('北安检',116,60);p('西翼候机厅',34,108);p('天窗中庭',116,108);p('行李转运厅',198,108);p('南落客台',116,177)
}

function bazaar(m,u){
 const {b,t,p,lock,v,h,room,stair,bridge,pile,low,block,tarmac}=u;
 const wine=lock(82,61,'break','打穿盐仓','穿过北街盐仓，绕开市集拱门。');
 const kiosk=lock(173,131,'door','开启南街门廊','通往染坊天井。');
 const shop=lock(127,75,'glass','砸开珠宝铺前窗','从屋内射击回廊，直达钟楼广场。');
 t(128,97,256,194,'room');tarmac(128,94,256,18,'paint');tarmac(127,97,19,194,'paint');
 // A serpentine alley of houses around an asymmetric cart market.
 room(62,54,40,46,{w:[44,66],e:[wine],n:[52],s:[58,76]});
 h(51,42,82,[68]);v(60,51,77,[62]);
 room(193,135,40,46,{e:[123,147],w:[kiosk],n:[181,207],s:[198]});
 v(196,112,158,[142]);h(127,196,213,[205]);
 room(127,59,28,32,{n:[120],s:[shop],w:[66],e:[53]});
 room(124,136,24,40,{n:[119,131],s:[124],w:[132],e:[147]});
 stair(47,30.64,0,-1);stair(190,158.36,0,1);
 stair(127,42.64,0,-1);stair(124,156.36,0,1);
 bridge(97.5,55,31,5);bridge(154.5,141,37,5);
 block(53,39,11,12,8,4.2);block(202,149,13,11,5,4.2);
 block(130,128,8,10,15,4.2);
 b(130,128,10,12,1.6,'deck',20.8);
 for(const x of [16,96,159,235])for(const z of [18,55,134,172]){
   if(x===16&&z===18||x===235&&z===172)continue;
   if((x===96||x===159)&&z>20&&z<160){
     for(const d of [-1,1]){
       low([x,z+11*d,5,2]);b(x,z+11*d,9,6,.23,'deck',3.15);
       for(const k of [-1,1])b(x+4*k,z+11*d,.3,.3,3.15,'beam')
     }
   }else if((z===55||z===134)){
     room(x,z,20,34,{w:[z-4],e:[z+5],n:[x],s:[x]});low([x-3,z,7,2])
   }else block(x,z,20,21,9)
 }
 for(const [x,z] of [[61,136],[194,52]]){
   for(const k of [-1,1]){
     room(x+k*16,z,20,48,{n:[x+k*16],s:[x+k*16],w:[z-11,z+11],e:[z-10,z+10]});
     pile(x+k*16,z,7,4);
     block(x+k*17,z+k*14,10,11,5,4.2)
   }
   bridge(x,z,12,5);stair(x+16,z+(z>90?24.36:-24.36),0,z>90?1:-1);
   low([x,z,6,2],[x,z+39,8,2],[x,z-39,8,2])
 }
 for(const x of [26,49,72,95,149,172,195,218,241]){
   const z=x%2?88:100;
   b(x,z,14,6,.28,'deck',3.3);
   for(const k of [-1,1])b(x+k*6,z,.4,.4,3.3,'beam');
   low([x,z,8,2]);pile(x+4,z+(x%2?3:-3),3,2,1.6)
 }
 low([20,28,7,3,2.2],[234,167,9,3,2.4],[134,101,3,8],[121,88,3,7],
     [55,62,4,3],[72,39,5,4],[184,121],[201,150],[124,56],[121,138]);
 p('盐仓',62,49);p('钟塔广场',127,94);p('香料街',190,89);p('染坊',193,134);p('西旅店',62,134)
}

function range(m,u){
 const {b,t,p,lock,v,h,room,stair,bridge,pile,low,block,tarmac}=u;
 const lane=lock(101,111,'door','升起射道靶门','开放二号射击通道的横向出口。');
 const tower=lock(175,56,'glass','击碎靶场观察窗','从东看台直接突入中央试射场。');
 const barrier=lock(138,96,'break','爆破防弹墙','穿过无人机障碍区，进入射击指挥台。');
 tarmac(138,85,276,14);t(138,85,68,128,'paint');
 v(101,17,153,[34,71,lane,142]);v(175,17,153,[28,tower,98,132]);
 h(96,101,175,[113,barrier,162]);h(73,112,164,[126,153]);
 for(const k of [-1,1]){
   const x=138+k*55,a=138+k*100,base=85-k*38;
   // Alternating solid ballistic separators and staggered target lanes.
   for(let i=0;i<6;i++){
     const z=20+i*26;
     b(138+k*(i%2?78:97),z,55,2,3.7,'block');
     b(138+k*(i%2?118:58),z,9,4,2.8,'cargo');
     for(const j of [-1,1]){
       const xx=138+k*(i%2?76:93)+j*13;
       b(xx,z,1.5,4,5,'beam');
       low([xx,z+j*6,4,2])
     }
   }
   b(138+k*119,base,3,9,2.2,'cargo');
   room(x,85,22,18,{w:[85],e:[85],n:[x-5],s:[x+5]});
   stair(x+11.36*k,81,k,0);
   room(a,85,18,18,{w:[85],e:[85],n:[a],s:[a]});
   pile(a,80,7,3);
   room(138+13*k,85+53*k,22,24,{w:[85+53*k],e:[85+53*k],n:[138+13*k],s:[138+13*k]});
   bridge(138+32*k,85+53*k,16,5);
   stair(138+40*k,85+53*k,k,0);
   block(138+15*k,85+k*55,6,7,6,4.2);
   for(const z of [39,59,111,132]){
     const a=138+21*k,z1=z+3*k;
     if((k<0&&z<50)||(k>0&&z>120))continue;
     b(a,z1,13,2,2.25,'wall');b(a+k*6,z1-5,1,9,2.25,'wall');
     low([a-6*k,z1-6,5,2])
   }
   low([138+9*k,85+k*4,3,7],[138+6*k,85+k*30,7,3])
 }
 p('一号靶道',50,31);p('西看台',83,85);p('指挥台',138,85);p('障碍场',133,116);p('东弹药库',238,85)
}

function quarry(m,u){
 const {b,t,p,lock,v,h,room,stair,bridge,pile,low,block,crane,tarmac}=u;
 const split=lock(82,151,'break','爆破矿道封板','打通西南坑道与采掘平台。');
 const cab=lock(142,85,'glass','击破起吊室玻璃','连接北坡与采石坑。');
 const hoist=lock(112,159,'door','升起料斗闸','穿过碎石厂闸机进入下层。',8);
 t(112,118,126,144,'paint');
 // Terraced outcrops cut two sides of the bowl. Conveyor and crane sit above it.
 for(const k of [-1,1]){
   const x=112+66*k,z=118+68*k;
   for(let j=0;j<3;j++){
     const w=57-j*13,d=56-j*16;
     b(x+j*3*k,z+j*5*k,w,d,4.2,'block',j*4.2)
   }
   stair(x,z-k*28,0,-k);stair(x-7*k,z-k*15,0,-k,4.8,4.2);
   tarmac(112-k*56,z,74,13);
   room(112+k*52,118-k*27,44,42,{n:[112+42*k],s:[112+60*k],w:k>0?[cab]:[133,156],e:k<0?[split]:[80,100]});
   stair(112+74.36*k,118-k*32,k,0);
   b(112+k*51,118-k*33,18,3,2.6,'cargo');
   h(118-k*24,112+k*52-22,112+k*52+22,[112+k*58]);
   v(112+30*k,Math.min(118-k*48,118-k*66),Math.max(118-k*48,118-k*66),[],3.9);
   room(112+8*k,118+57*k,40,32,{w:[118+52*k],e:[118+61*k],n:k>0?[hoist]:[100],s:[112+13*k]});
   pile(112+16*k,118+58*k,6,10);
   bridge(112+10*k,118+28*k,7,26);
   stair(112+10*k,118+15*k,0,-k);
   for(const i of [-1,1]){
     const a=112+89*k,b=118+33*i;
     pile(a,b,6,13,3);pile(a-12*k,b-9,7,5);
     low([112+32*i,118+74*k,5,3],[112+42*i,118+31*k,7,3])
   }
   block(112-44*k,118+91*k,26,22,8);
   block(112+8*k,118+100*k,33,16,11);
   pile(112-79*k,118+89*k,4,11);pile(112-54*k,118+52*k,12,4);
   low([112+5*k,118+5*k,3,9],[112+18*k,118-9*k,5,4],[112+23*k,118-56*k,4,8])
 }
 crane(112,118,44,43,16);
 b(112,118,9,9,5,'cargo',9);
 for(const i of [-1,1])b(112+3*i,118,.4,.4,3,'beam',14);
 p('北坡',99,41);p('起吊室',160,90);p('露天采坑',112,118);p('西南坑道',61,140);p('碎石厂',121,175)
}

function dam(m,u){
 const {b,t,p,lock,v,h,room,stair,bridge,pile,low,block,crane,tarmac}=u;
 const sluice=lock(127,88,'door','开泄洪闸','打通西岸引水渠。',9);
 const panel=lock(187,88,'break','爆破东岸检修门','从变电站进入水轮机大厅。');
 const glass=lock(157,49,'glass','打碎调度室幕墙','从调度厅下切机房腹地。');
 t(157,88,314,176,'room');tarmac(157,23,314,13);tarmac(157,153,314,13);
 t(157,88,60,176,'paint');
 v(127,4,172,[25,59,sluice,115,153],8.4);v(187,4,172,[24,63,panel,120,152],8.4);
 room(157,36,40,26,{w:[33],e:[39],s:[glass],n:[151,164]});
 room(157,141,40,26,{w:[142],e:[141],s:[157],n:[145,168]});
 b(157,88,60,80,.6,'deck',12.8);
 for(const i of [-1,1]){
   const x=157+15*i;
   for(const z of [65,111]){
     b(x,z,13,13,2.65,'block');b(x,z,10,10,6.4,'beam',2.65);
     b(x,z,14,14,1.2,'beam',9.05);b(x,z,4,4,2.55,'beam',10.25)
   }
   bridge(157+4*i,88,5,79);
   stair(157+4*i,22.64,0,-1);stair(157+4*i,154.36,0,1);
   const a=157+66*i,c=157+112*i;
   for(const z of [58,118]){
     room(a,z,34,36,{w:[z-9,z+9],e:[z],n:[a],s:[a]});
     h(z-3,a-17,a+17,[a-9*i]);pile(a+8*i,z+6,7,3);
     stair(a+17.36*i,z-14,i,0);
     block(c,z,23,30,12);
     b(c,z,6,6,9,'beam',13.6);
     for(const k of [-1,1])pile(c+k*15,z-9*k,6,3)
   }
   bridge(a,88,6,24);pile(a,88,5,8);
   for(const z of [18,158]){
     crane(c,z,36,16,11);
     pile(c,z,12,4);pile(a,z+5*i,5,11)
   }
   room(157+139*i,88,22,52,{w:[76,100],e:[76,100],n:[157+139*i],s:[157+139*i]});
   b(157+133*i,88,3,10,2.6,'cargo');
   low([157+91*i,88,6,2],[157+43*i,90,5,8],[157+6*i,88+i*5,9,2],[157+8*i,34,4,2],[157+9*i,144,4,3])
 }
 p('引水闸',103,88);p('调度室',157,35);p('水轮机大厅',157,88);p('南廊桥',157,140);p('变电站',250,88)
}
