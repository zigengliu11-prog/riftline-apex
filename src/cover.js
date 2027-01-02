// Apex-style cover dressing for large open aprons. Every piece is a real box in
// m.boxes, so collision, nav grid, line of sight, minimap and rendering all
// agree (no clipping). Placement is seeded per map id, so host and guests
// always build an identical world.
const clearance=5.2;
export function apexCover(m){
  if(m.id===4)return 0;
  let seed=m.id*7919+4242;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const keep=[[m.start,15],[m.end,15],[m.goal,9.5],...(m.zones||[]).map(z=>[z,9.5]),...m.actions.map(a=>[[a.x,a.z],7])];
  const bad=m.tiles.filter(t=>t.kind==='void'||t.kind==='track');
  const placed=[];
  function gap(x,z,w,d){
    // Distance from the rectangle to the nearest existing structure footprint.
    let best=1e9;
    for(const b of m.boxes){
      const dx=Math.max(0,Math.abs(b.x-x)-(b.w+w)/2),dz=Math.max(0,Math.abs(b.z-z)-(b.d+d)/2);
      best=Math.min(best,Math.hypot(dx,dz));
      if(best<clearance)return best;
    }
    return best;
  }
  function ok(x,z,w,d){
    if(x-w/2<10||x+w/2>m.w-10||z-d/2<10||z+d/2>m.d-10)return false;
    for(const [p,r] of keep)if(Math.hypot(p[0]-x,p[1]-z)<r+Math.max(w,d)/2)return false;
    for(const t of bad)if(Math.abs(t.x-x)<(t.w+w)/2+2&&Math.abs(t.z-z)<(t.d+d)/2+2)return false;
    for(const p of placed)if(Math.hypot(p[0]-x,p[1]-z)<9)return false;
    return gap(x,z,w,d)>=clearance;
  }
  const step=13;
  for(let gx=step;gx<m.w-step*.5;gx+=step)for(let gz=step;gz<m.d-step*.5;gz+=step){
    if(rnd()>.62)continue;
    const x=gx+(rnd()-.5)*5,z=gz+(rnd()-.5)*5,along=rnd()<.5,kind=rnd();
    if(kind<.42){
      // Low barricade with a short return, classic Apex chest-high cover.
      const L=3.4,T=.8;
      const w=along?L:T,d=along?T:L;
      if(!ok(x,z,L+1.2,L+1.2))continue;
      m.box(x,z,w,d,1.2,'cover');
      const s=rnd()<.5?-1:1;
      if(along)m.box(x+s*(L/2-T/2),z+T*1.4,T,2,1.2,'cover');
      else m.box(x+T*1.4,z+s*(L/2-T/2),2,T,1.2,'cover');
    }else if(kind<.78){
      // Supply crate stack: big crate plus a smaller one offset on top.
      if(!ok(x,z,3.6,3.6))continue;
      m.box(x,z,1.9,1.9,1.5,'cargo');
      m.box(x+(rnd()-.5)*.5,z+(rnd()-.5)*.5,1.25,1.25,1.05,'cargo',1.5);
      m.box(x+(along?1.9:0),z+(along?0:1.9),1.3,1.3,1.1,'cargo');
    }else{
      // Twin barrier pair forming a lane-side pocket.
      if(!ok(x,z,5.4,3))continue;
      const o=1.6;
      if(along){m.box(x-o,z,2.2,.75,1.35,'cover');m.box(x+o,z+.9,2.2,.75,1.35,'cover');}
      else{m.box(x,z-o,.75,2.2,1.35,'cover');m.box(x+.9,z+o,.75,2.2,1.35,'cover');}
    }
    placed.push([x,z]);
  }
  m.coverCount=placed.length;
  return placed.length;
}
