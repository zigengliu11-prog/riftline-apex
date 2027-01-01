import * as T from 'three';

// These structures pass around the train in its local frame. Nothing is
// attached to the camera and no scenery participates in aiming or collision.
const sides=[-1,1], travel=36, mid=108, axis=new T.Vector3(1,0,0);
const steel=0x405060, iron=0x202c38, zinc=0x8292a0, concrete=0xa6acae,
      orange=0xff9825, amber=0xffbb49, ice=0xbcf6ff, red=0xf34023;
const smooth=(v,a,b)=>T.MathUtils.smoothstep(v,a,b);

// Each assembly is one opaque draw plus a second, unlit draw for luminaires.
// Reuse the two instanced material variants already used by the overhead wire.
function assembly(parent,name){
  const group=new T.Group(),batches=[[],[]],q=new T.Quaternion(),p=new T.Vector3(),
    size=new T.Vector3(),direction=new T.Vector3(),color=new T.Color();
  group.name=name;
  function box(x,y,z,w,h,d,tint,lit=false,rotation=null){
    const m=new T.Matrix4();
    if(rotation)m.compose(p.set(x,y,z),rotation,size.set(w,h,d));
    else m.makeScale(w,h,d).setPosition(x,y,z);
    batches[+lit].push([m,tint]);
  }
  function bar(x,y,z,X,Y,Z,h,d,tint,lit=false){
    direction.set(X-x,Y-y,Z-z);
    const l=direction.length();
    q.setFromUnitVectors(axis,direction.normalize());
    box((x+X)/2,(y+Y)/2,(z+Z)/2,l,h,d,tint,lit,q);
  }
  function seal(){
    batches.forEach((items,k)=>{
      if(!items.length)return;
      const mesh=new T.InstancedMesh(new T.BoxGeometry(),k?new T.MeshBasicMaterial():new T.MeshLambertMaterial(),items.length);
      items.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color.set(c))});
      mesh.computeBoundingSphere();mesh.raycast=()=>{};
      group.add(mesh);
    });
    parent.add(group);
    return group;
  }
  return {box,bar,seal};
}

function bore(scene,length){
  const {box,bar,seal}=assembly(scene,'Rail · avalanche gallery');
  const m=length*.5;
  box(m,20,29,length,2,49,steel);
  box(m,-6,29,length,1.8,68,iron);
  for(const s of sides){
    const z=29+s*33;
    box(m,2.3,z,length,16.6,1.8,zinc);
    // A chamfered vault. The hanging cable trays run well above the two cabs.
    const angle=new T.Quaternion().setFromAxisAngle(axis,-s*Math.PI/4);
    box(m,14.75,z-s*4.4,length,1.6,13.8,steel,false,angle);
    box(m,-1,z-1.2*s,length,3,1.1,steel);
    box(m,2,z-.96*s,length,.87,.18,iron);
    box(m,2.33,z-1.07*s,length,.14,.1,orange);
    box(m,2.06,z-1.07*s,length,.068,.1,concrete);
    for(const y of [6.6,7.22,8.32])box(m,y,z-1.12*s,length,.26,.43,y>8?iron:steel);
    for(const k of [1,3.3,17.5])box(m,18.65,29+k*s,length,.7,.38,iron);
    for(let x=0;x<length;x+=12){
      const width=Math.min(12,length-x);
      const skin=x%36===0?0x758596:0x586c80;
      box(x+width/2,4.9,z-.935*s,width-.24,2.56,.1,skin);
      box(x+width/2,18.91,29+10.8*s,width-.2,.32,12.9,skin);
      box(x,4.5,z-1.58*s,.76,11.9,.92,steel);
      box(x,14.13,z-5.86*s,.81,1.04,12.67,zinc,false,angle);
      box(x,18.31,29+11.59*s,.85,.87,23.2,steel);
      box(x,17.88,29+11.59*s,1.18,.15,23.22,zinc);
      box(x,3.1,z-2.11*s,1.2,1.81,.23,iron);
      box(x,3.26,z-2.26*s,.42,.91,.13,x%36?ice:amber,true);
      box(x+width/2,18.13,29+14*s,width-.9,1,1.78,iron);
      box(x+width/2,17.54,29+14*s,width-1.43,.24,1.23,ice,true);
      box(x+width/2,17.49,29+12.97*s,width-3,.14,.16,amber,true);
      if(x%36===0){
        box(x+3,4.8,z-1.03*s,4.8,2.4,.28,iron);
        for(const dx of [1.5,2.8,4.1])for(const j of sides)
          bar(x+dx,4.8+j*.81,z-1.21*s,x+dx+.8,4.8,z-1.21*s,.35,.08,amber,true);
      }
    }
  }
  for(const s of sides){
    const x=m+s*m;
    box(x,23.26,29,5,8.6,77,concrete);
    box(x+s*2.56,20.52,29,.43,2.71,71,iron);
    box(x+s*2.9,21.51,29,.35,.21,71,orange);
    box(x,27.83,29,6,.75,79,steel);
    for(const k of sides){
      const z=29+k*35;
      box(x,4.3,z,6,33,6,concrete);
      box(x,2,z,6.61,16,7,steel);
      box(x,11,z,6.51,2,7,orange);
      box(x,13.95,z-k*5,5,2.8,15.1,concrete,false,
        new T.Quaternion().setFromAxisAngle(axis,-k*Math.PI/4));
      for(const dx of [-1,1])box(x+dx*1.7,4,z-k*3.69,.28,11,.39,ice,true);
      for(const offset of [0,1.93,3.86])for(const j of sides)
        bar(x+s*2.89,21.14,29+k*(14+offset)+j*.94,x+s*2.89,19.97,29+k*(14+offset),.38,.38,ice,true);
    }
  }
  return seal();
}

// A separate two-track viaduct diverges over the river. The first piers are
// below the main line and the far end disappears into the wooded slope.
function turnout(scene){
  const {box,bar,seal}=assembly(scene,'Rail · turnout');
  const path=x=>11-x*.092-x*x*.00046;
  for(let x=0;x<420;x+=21){
    const z=path(x),end=path(x+21);
    const y=-4.8+Math.min(11,x*.047),top=-4.8+Math.min(11,(x+21)*.047);
    bar(x,y,z,x+21,top,end,1.95,9.7,concrete);
    box(x,(y-32)*.5,z,3.3,y+31,4.2,0x717e84);
    box(x,y-1.78,z,5.6,1.9,9.4,zinc);
    for(const s of sides){
      bar(x,y-2,z+s*2,x+8,y-1,z+s*3,1,1.22,steel);
      bar(x,y+1.04,z+s*2.6,x+21,top+1.04,end+s*2.6,.26,.28,iron);
      bar(x,y+.56,z+s*4.93,x+21,top+.56,end+s*4.93,.48,.24,orange);
      bar(x,y+1.98,z+s*4.8,x+21,top+1.98,end+s*4.8,.14,.11,steel);
      for(let j=0;j<4;j++)box(x+j*5.25,y+1.35+(top-y)*j/4,z+(end-z)*j/4+s*4.8,.19,1.52,.14,steel);
      if(x<84||x%42)continue;
      box(x,y+6,z+s*5.21,.39,13,.55,iron);
      box(x,y+5,z+s*5.21,.75,1.72,.87,orange);
      box(x,y+5.23,z+s*4.72,.51,.59,.18,s===1?ice:red,true);
      bar(x,y+8,z+s*5.21,x,y+12,z+s*2,.32,.32,steel);
    }
    if(x>=84&&x%42===0)box(x,y+12,z,.68,.62,11,steel);
  }
  return seal();
}

// Split a 14 m gangway at the centre joint. Both halves and debris are
// cosmetic; the host removes their playable floor atomically on detonation.
function fracture(scene){
  const leaves=sides.map(s=>{
    const {box,bar,seal}=assembly(scene,'Rail · broken gangway');
    box(0,-.24,-3.5*s,5.88,.36,6.92,steel);
    for(let j=0;j<9;j++)box(0,-.08,-(j+.5)*.76*s,4.7,.12,.68,j%2?steel:zinc);
    for(const side of sides){
      box(side*2.86,.45,-3.5*s,.19,1.52,7,steel);
      box(side*2.86,1.18,-3.5*s,.25,.1,7,orange);
      box(side*2.51,-.12,-3.5*s,.41,.32,6.99,orange);
      for(let j=0;j<4;j++){
        bar(side*2.81,.19,-(j*1.75)*s,side*2.81,1.12,-(j*1.75+1.6)*s,.12,.13,zinc);
        box(side*2.62,-.46,-(j*1.75+.7)*s,.35,.74,.26,iron);
      }
    }
    return seal();
  });
  // Fixed seed and closed-form motion keep pause/resume and replay stable.
  const count=90,burst=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),count);
  burst.name='Rail · shear debris';
  const c=new T.Color(),mx=new T.Matrix4(),size=new T.Vector3();
  const fragments=Array.from({length:count},(_,i)=>{
    const angle=i*2.39996;
    burst.setColorAt(i,c.set([zinc,amber,iron,orange,0xfff2ab][i%5]));
    return [Math.cos(angle)*(2+i%8),Math.sin(angle)*(3+i%6),3+(i*13%16)*.67,i%2?.034:.17];
  });
  burst.frustumCulled=false;burst.raycast=()=>{};scene.add(burst);
  return age=>{
    const live=age>=0&&age<2.36;
    for(let j=0;j<2;j++){
      const mesh=leaves[j],s=sides[j];
      mesh.visible=live;
      if(!live)continue;
      mesh.rotation.x=-s*Math.min(2.23,age*age*2.43+age*.34);
      mesh.rotation.z=s*age*.42;
      mesh.position.set(184+s*age*1.6,-7.6*age*age,29+s*(7-age*.8));
    }
    burst.visible=live&&age<1.85;
    if(!burst.visible)return;
    for(let i=0;i<count;i++){
      const [x,z,y,r]=fragments[i],d=age+.033,w=r*(1-smooth(age,1.1,1.85));
      mx.makeRotationZ(i+d*x).scale(size.set(w*3,w,w*1.42));
      mx.setPosition(184+x*d,.35+y*d-11*d*d,29+z*d);
      burst.setMatrixAt(i,mx);
    }
    burst.instanceMatrix.needsUpdate=true;
  };
}

function couplers(scene){
  // Interlocking cargo hooks are below the sill and never form a false floor.
  // Upon release they swing away from the centre joint into the undercarriage.
  const jaws=sides.map(s=>{
    const {box,seal}=assembly(scene,'Rail · coupler');
    const X=83+s*.54;
    box(X,0,3.68*s,.61,.58,6.26,iron);
    box(X,.29,3.65*s,.47,.07,5.91,zinc);
    box(X,0,5.21*s,.83,.72,2.73,steel);
    for(const j of [4.17,5.28,6.18])box(X,0,j*s,.94,.87,.26,orange);
    box(X,0,.38*s,.67,.96,1.7,steel);
    box(X,.04,-.37*s,.97,.92,.39,orange);
    for(const k of sides){
      box(X+k*.42,.04,2.46*s,.17,.18,2.76,zinc);
      box(X+k*.53,.04,3.69*s,.39,.28,.49,iron);
    }
    const m=seal();m.position.set(0,-1.13,29+s*7);
    return m;
  });
  return age=>{
    for(let j=0;j<2;j++){
      const mesh=jaws[j];
      mesh.visible=age<1.35;
      if(!mesh.visible)continue;
      mesh.rotation.x=sides[j]*smooth(age,0,.8)*1.4;
      mesh.position.z=29+sides[j]*(7+smooth(age,.72,1.35)*2.2);
    }
  };
}

export function railSequence(scene,sky,sun,fill,hemi){
  const length=9*travel,gallery=bore(scene,length),branch=turnout(scene),collapse=fracture(scene);
  const daylight=scene.fog.color.clone(),twilight=new T.Color(0x526477);
  const release=couplers(scene);
  let t=0,previous=-1,broken=false,changed=false,destroyedAt=-10,changedAt=-100,releaseAt=Infinity;
  sky.userData.railTime=(time,map,dt)=>{
    if(!Number.isFinite(time)||!map)return;
    const init=previous<0||time<previous-1;
    // Guests receive the match clock at snapshot frequency. Evenly distribute
    // small clock corrections over frames so the portal never steps sideways.
    if(init||!dt||Math.abs(t-time)>1.4)t=time;
    else if(time>0){
      const predicted=t+dt;
      t=predicted+T.MathUtils.clamp((time-predicted)*dt*3,-dt*.24,dt*.24);
    }
    const blown=!!map.flags[3],switched=!!map.flags[5];
    if(init||!blown)destroyedAt=-10;
    else if(!broken)destroyedAt=t;
    if(init||!switched)changedAt=0;
    else if(!changed)changedAt=t;
    if(!map.flags[4])releaseAt=Infinity;
    else if(init)releaseAt=-10;
    else if(releaseAt===Infinity)releaseAt=t;
    broken=blown;changed=switched;previous=time;
  };
  return camera=>{
    // Use the match clock for the portal position, then derive the amount
    // of shade from the local eye. Players at opposite ends enter 6 s apart.
    const phase=t%60,start=mid+(12-phase)*travel,x=camera.position.x;
    gallery.position.x=start;
    gallery.visible=start<x+440&&start+length>x-440;
    const shade=smooth(x-start,-10,26)*smooth(start+length-x,-10,26);
    // Low-amplitude moving light pools. No high-contrast strobe or added
    // shadow pass; all three light uniforms return to the exact day values.
    const pool=.5+.5*Math.cos((x-start-6)*Math.PI/6);
    sun.intensity=3.08-(2.64-.09*pool)*shade;
    fill.intensity=.86+(.24+.12*pool)*shade;
    hemi.intensity=1.42-(.54-.05*pool)*shade;
    scene.fog.color.copy(daylight).lerp(twilight,shade);
    scene.fog.density=.0042+.0028*shade;
    // The switch brings a branch out of the valley. Let the approach remain
    // below the gallery floor while the trains are in the mountain.
    const age=(t-changedAt)%38;
    branch.position.x=mid+(8-age)*travel;
    branch.position.y=-54*(1-smooth(age,0,3.4))-
      54*smooth(x-start,-100,0)*smooth(start+length-x,-100,0);
    branch.visible=changed&&branch.position.y>-51&&branch.position.x<x+440&&branch.position.x+420>x-440;
    collapse(t-destroyedAt);
    release(t-releaseAt);
  };
}
