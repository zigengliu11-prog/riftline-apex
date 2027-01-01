// world plan in metres; 1.80 m body with .35 m horizontal clearance, eye 1.65 m. Covers typically 1.2 m.
// Ground walking vectors use a 0.5m grid, so a 2m open door leaves three clear path samples.
const sizes=[[240,168],[196,156],[280,176],[300,200],[216,58],[280,184],[244,204],[320,208],[288,208],[240,180],[284,190],[232,216],[256,194],[276,170],[224,236],[314,176]];
const names=['镜像都市','零号实验室','断裂空间站','机械迷城','钢铁大动脉','风暴货港','云脊天线阵','远星航站楼','黑石水坝','雨巷旧城','七号干船坞','云顶客运港','旧城盐市','风切靶场','白桦采石场','深潮发电站'];
export function base(id,flags=[false,false,false]){
 const [w,d]=sizes[id], m={w,d,id,flags:flags.slice(),name:names[id],boxes:[],tiles:[],points:[],actions:[]};
 m.box=(x,z,w,d,h=5,kind='wall',y=0)=>{if(w>0&&d>0&&h>0)m.boxes.push({x,z,w,d,h,kind,y})};
 m.tile=(x,z,w,d,kind='road')=>m.tiles.push({x,z,w,d,kind});
 m.point=(text,x,z)=>m.points.push({text,x,z});
 m.action=(x,z,label,note)=>!!m.flags[m.actions.push({x,z,label,note})-1];
 return m;
}
export function grid(m){
 const s=2,w=m.w*s+1,d=m.d*s+1,total=w*d;
 const solid=new Uint8Array(total),walls=[];
 solid.fill(1,0,w);solid.fill(1,total-w);
 for(let y=0;y<d;y++)solid[y*w]=solid[y*w+w-1]=1;
 // Use the same train and bridge floor as the movement controller. The space underneath a
 // raised walkway is water, even when a straight sightline between trains is clear.
 const barriers=m.boxes.slice();
 if(m.id===4){
   const add=(l,t,r,b)=>{if(r>l)barriers.push({x:(l+r)/2,z:(t+b)/2,w:r-l,d:b-t,h:1,y:0})};
   let last=0;
   for(const bridge of m.tiles.filter(b=>b.kind==='track').sort((a,b)=>a.x-b.x)){
     add(last,22,bridge.x-bridge.w/2,36);last=bridge.x+bridge.w/2
   }
   add(last,22,m.w,36);add(0,0,m.w,8);add(0,50,m.w,m.d);
   add(0,8,8,50);add(208,8,m.w,50)
 }
 for(let b of barriers){
   if(b.y>=1.81||b.h+b.y<=.02)continue;
   const a=Math.max(0,b.x-b.w*.5-.36),r=Math.min(m.w,b.x+b.w*.5+.36),t=Math.max(0,b.z-b.d*.5-.36),k=Math.min(m.d,b.z+b.d*.5+.36);
   if(r<a||k<t)continue;
   walls.push([a,t,r,k]);
   for(let j=Math.ceil(t*s);j<=k*s;j++)solid.fill(1,j*w+Math.ceil(a*s),j*w+Math.floor(r*s)+1);
 }
 const idx=([x,y])=>Math.round(x*s)+Math.round(y*s)*w;
 function free([x,y]){return x>.36&&x<m.w-.36&&y>.36&&y<m.d-.36&&!walls.some(([l,u,r,b])=>x>=l&&x<=r&&y>=u&&y<=b)}
 function clear([x,y],[x1,y1]){
   const dx=x1-x||1e-10,dy=y1-y||1e-10;
   for(const [l,u,r,b] of walls){
     const a=(l-x)/dx,e=(r-x)/dx,f=(u-y)/dy,g=(b-y)/dy;
     if(Math.max(0,Math.min(a,e),Math.min(f,g))<Math.min(1,Math.max(a,e),Math.max(f,g))-1e-9)return false
   }
   return true
 }
 const dirs=[1,-1,w,-w,1+w,1-w,w-1,-1-w];
 function path(p,q){
  const start=idx(p),end=idx(q),gx=end%w,gy=Math.floor(end/w);
  if(solid[start]||solid[end])return null;
  const prev=new Int32Array(total),cost=new Float64Array(total),closed=new Uint8Array(total);
  const heap=[],push=(v,f)=>{
   let j=heap.length;
   while(j>0){let par=(j-1)>>1;if(heap[par][1]<=f)break;heap[j]=heap[par];j=par}
   heap[j]=[v,f]
  };
  push(start,0);cost.fill(Infinity);cost[start]=0;
  while(heap.length){
   const node=heap[0][0],last=heap.pop();
   if(heap.length){
    let j=0;while(j*2+1<heap.length){let child=j*2+1;if(child+1<heap.length&&heap[child+1][1]<heap[child][1])child++;
     if(heap[child][1]>=last[1])break;heap[j]=heap[child];j=child
    }heap[j]=last
   }
   if(closed[node])continue;closed[node]=1;
   if(node===end){
     const raw=[];for(let j=node;;j=prev[j]){raw.push([(j%w)/s,Math.floor(j/w)/s]);if(j===start)break}
     raw.reverse();
     // Preserve the nearest grid sample when the new start sits near a wall.
     // The shortcut check below discards it only if the next leg is visible.
     if(raw[0][0]!==p[0]||raw[0][1]!==p[1])raw.unshift(p);
     if(raw.at(-1)[0]!==q[0]||raw.at(-1)[1]!==q[1])raw.push(q);
     let route=[p],len=0;
     if(raw.length===1&&clear(p,q)){len=Math.hypot(p[0]-q[0],p[1]-q[1]);return {route:[p,q],len,time:len/8}}
     for(let i=0;i<raw.length-1;){
       let j=raw.length-1;
       while(j>i+1&&!clear(raw[i],raw[j]))j--;
       let a=raw[i],b=raw[j];if(j===i+1&&!clear(a,b))return null;
       len+=Math.hypot(b[0]-a[0],b[1]-a[1]);route.push(b);i=j
     }
     return {route,len,time:len/8}
   }
   for(let l=0;l<8;l++){
     const v=node+dirs[l];if(solid[v]||closed[v])continue;
     if(l>=4&&(solid[node+(l<=5?1:-1)]||solid[node+(l%2?-w:w)]))continue;
     const c=cost[node]+(l<4?1:Math.SQRT2);
     if(c>=cost[v])continue;
     prev[v]=node;cost[v]=c;
     let dx=Math.abs(gx-v%w),dy=Math.abs(gy-Math.floor(v/w));
     push(v,c+Math.max(dx,dy)+.41421356237*Math.min(dx,dy))
   }
  }
  return null
 }
 return {path,free,clear}
}
export function solve(m){
 const nav=grid(m);m.paths=[nav.path(m.start,m.goal),nav.path(m.end,m.goal)];return m
}
