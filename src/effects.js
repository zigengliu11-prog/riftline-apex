import * as T from 'three';

// Fixed buffers: one instanced batch for hot streaks, one for fragments,
// one for pressure rings, and a single soft particle pass for local flashes.
export function createFX(scene){
  const V=T.Vector3,rand=Math.random,PI=Math.PI;
  const axis=new V(0,0,1),scratch=new V(),colour=new T.Color(),tmp=new T.Object3D();
  const additive={transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,fog:false};
  const hot=new T.MeshBasicMaterial(additive);
  function pool(geo,mat,N){
    const mesh=new T.InstancedMesh(geo,mat,N);
    mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count=0;mesh.setColorAt(0,colour);mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.visible=false;scene.add(mesh);
    return {mesh,idx:0,list:Array.from({length:N},()=>({life:0,age:0,pos:new V(),v:new V(),tone:new T.Color()}))};
  }
  const beams=pool(new T.BoxGeometry(),hot,200);
  const shards=pool(new T.BoxGeometry(),new T.MeshLambertMaterial({flatShading:true}),110);
  const shock=pool(new T.RingGeometry(.958,1,42),new T.MeshBasicMaterial({...additive,side:T.DoubleSide,forceSinglePass:true}),10);
  const groups=[beams,shards,shock];
  const count=64,geom=new T.BufferGeometry(),flares=Array.from({length:count},()=>({p:new V(),c:new T.Color(),life:0}));
  const position=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const rgbd=new T.BufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage);
  geom.setAttribute('position',position);geom.setAttribute('rgbd',rgbd);
  const glow=new T.Points(geom,new T.ShaderMaterial({
    ...additive,
    vertexShader:`
      attribute vec4 rgbd;
      varying vec3 tint;
      void main(){
        tint=rgbd.rgb;
        vec4 eye=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(rgbd.a*520.*projectionMatrix[1][1]/max(.1,-eye.z),1.,164.);
      }
    `,
    fragmentShader:`
      varying vec3 tint;
      void main(){
        vec2 v=gl_PointCoord*2.-1.;
        float s=max(0.,1.-length(v));
        gl_FragColor=vec4(tint*(s*s*.09+s*s*s*s*1.28),1.);
        #include <colorspace_fragment>
      }
    `
  }));
  glow.frustumCulled=false;glow.visible=false;scene.add(glow);
  let fi=0;
  function flash(pos,size,life,tone){
    const f=flares[fi++%count];f.p.copy(pos);f.c.set(tone);f.size=size;f.life=life;f.age=0;
  }
  function make(pool,p,life,tone,size){
    const b=pool.list[pool.idx++%pool.list.length];
    b.life=life;b.age=0;b.pos.copy(p);b.tone.set(tone);b.width=size;b.phase=rand()*PI*2;
    b.glass=false;b.beam=false;b.v.set(0,0,0);return b
  }
  function sparks(pos,n,r){
    for(let i=0;i<n;i++){
      const b=make(beams,pos,.065+rand()*.195,i%3===0?0xff6a17:0xffde86,(.013+rand()*.019)*r);
      const angle=b.phase,speed=(3+rand()*6)*r;
      b.v.set(Math.cos(angle)*speed,(rand()*8-1)*r,Math.sin(angle)*speed);
      b.length=.069+rand()*.28*r
    }
  }
  function rupture(p,burst){
    const n=burst?17:29;
    for(let i=0;i<n;i++){
      const a=make(shards,p,.51+rand()*.59,[0x604431,0x605f59,0x85969a,0x90a0b2][i%4],.058+rand()*(burst?.23:.39));
      const v=(burst?8:4)*(.26+rand());
      a.v.set(Math.cos(a.phase)*v,rand()*5+2,Math.sin(a.phase)*v);
      if(!burst)a.pos.y+=rand()*1.9-.7;
    }
    for(let i=0;i<2;i++){
      const a=make(shock,p,.25+(.105*i),i===0?0xffb02c:0xffefce,burst?5.6:2.83);
      a.phase=i===0?PI*.49:PI*.19;
    }
    for(let j=0;j<7;j++){
      scratch.copy(p);
      scratch.x+=rand()*2.2-1.1;scratch.z+=rand()*2.2-1.1;scratch.y+=rand()*1.62;
      flash(scratch,(burst?2.8:1.4)*(.7+rand()),.12+.15*rand(),j%2?0xff5712:0xff9a29);
    }
    sparks(p,22,2);flash(p,burst?6:3,.38,0xff8b17)
  }
  function shot(start,end,team,burst=false,arc=false){
    const direction=scratch.subVectors(end,start),distance=direction.length();
    if(distance<.04||!Number.isFinite(distance))return;
    direction.divideScalar(distance);
    const duration=.057+Math.min(distance/1050,.064);
    const beamTint=arc?(team===0?0x39ecff:0xb56dff):(team===0?0xffa12a:0xff5523);
    for(let j=0;j<2;j++){
      const a=make(beams,start,duration,j===0?beamTint:0xfff6d6,(j===0?.052:.021)*(burst?2:arc?1.25:1));
      a.beam=true;a.v.copy(direction);a.distance=distance;
      a.length=Math.min(22,Math.max(1.3,distance*.58));a.core=j>0;
    }
    flash(start,burst?.85:.44,.083,arc?0x6bf2ff:team===0?0xffbd56:0xff763e);
    if(burst)rupture(end,true);
    else{
      scratch.copy(end).addScaledVector(beams.list[(beams.idx-1)%beams.list.length].v,-.065);
      sparks(scratch,arc?10:7,arc?1.2:1);flash(scratch,.82,.126,arc?0x4ee8ff:0xffaa3f)
    }
  }
  const evoTones=[0xdceaf7,0x36c8ff,0xb975ff,0xff355e];
  function shieldHit(p,tier=0,cracked=false){
    const col=evoTones[Math.min(3,tier|0)]||0x36c8ff;
    const n=cracked?24:10;
    for(let i=0;i<n;i++){
      const b=make(beams,p,.08+rand()*.19,i%3===0?0xffffff:col,.018+rand()*.022);
      const ang=b.phase,spd=(cracked?7.5:4.2)+rand()*6;
      b.v.set(Math.cos(ang)*spd,(rand()*7-1.5),Math.sin(ang)*spd);
      b.length=.11+rand()*(cracked?.42:.24);
    }
    if(cracked){
      for(let i=0;i<2;i++){
        const ring=make(shock,p,.24+i*.09,i?0xffffff:col,2.6+i*1.1);
        ring.phase=i?PI*.48:PI*.12;
      }
      flash(p,3.2,.24,col);
    }else flash(p,1.25,.11,col);
  }
  function breakAt(p,panel){
    if(panel?.kind!=='glass'){rupture(p,false);return}
    // Thin edge-lit splinters leave the true area of the panel. Keep them
    // in the regular debris pool and skip the explosive pressure wave.
    for(let i=0;i<44;i++){
      const a=make(shards,p,.34+rand()*.52,i%4===0?0xf0fdff:0x89ccde,.032+rand()*.165);
      a.glass=true;a.pos.x+=(rand()-.5)*panel.w;a.pos.z+=(rand()-.5)*panel.d;
      a.pos.y=panel.y+rand()*panel.h;
      a.v.set((rand()-.5)*6,rand()*4,(rand()-.5)*6)
    }
    flash(p,.87,.086,0xb9f1ff)
  }
  const shutters=[];
  function raise(b){
    const door=new T.Group(),shape=new T.BoxGeometry(),panel=new T.MeshLambertMaterial({color:0xbd7122}),groove=new T.MeshLambertMaterial({color:0x653c29});
    const n=12;
    for(let i=0;i<n;i++){
     const seg=new T.Mesh(shape,i===0?groove:panel);seg.position.y=-(i+.5)*b.h/n;
     seg.scale.set(b.w,b.h/n*.91,b.d);door.add(seg)
    }
    door.position.set(b.x,b.h+b.y,b.z);scene.add(door);
    shutters.push({door,age:0,dispose(){door.removeFromParent();panel.dispose();groove.dispose();shape.dispose()}})
  }

  // Persistent 3D Sci-Fi Arena Props: Holographic Objective Beacon, Jump Pads,
  // Overcharge Crystal Pedestals, Rift Care Package Pod + Skybeam, and 3D Ultimate Forcefields.
  const arenaRoot=new T.Group();
  arenaRoot.visible=false;
  scene.add(arenaRoot);
  const darkMetal=new T.MeshStandardMaterial({color:0x1b2632,roughness:.36,metalness:.82});
  const goldMetal=new T.MeshStandardMaterial({color:0xffb940,emissive:0x663a00,roughness:.28,metalness:.86});
  function holoMat(hex,opacity=.55){
    return new T.MeshBasicMaterial({color:hex,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false});
  }
  // 1. Objective Capture Beacon
  const beacon=new T.Group();
  const bOuterMat=holoMat(0x2cf2ff,.52),bSpireMat=holoMat(0x2cf2ff,.22),bCoreMat=holoMat(0xffffff,.85);
  const bOuter=new T.Mesh(new T.RingGeometry(5.68,5.96,48),bOuterMat);
  bOuter.rotation.x=-PI/2;bOuter.position.y=.05;
  const bHex=new T.Mesh(new T.RingGeometry(1.95,2.22,6),bOuterMat);
  bHex.rotation.x=-PI/2;bHex.position.y=.07;
  const bSpire=new T.Mesh(new T.CylinderGeometry(.14,.68,6.4,6,1,true),bSpireMat);
  bSpire.position.y=3.22;
  const bCore=new T.Mesh(new T.OctahedronGeometry(.48,0),bCoreMat);
  bCore.position.y=2.35;
  beacon.add(bOuter,bHex,bSpire,bCore);
  arenaRoot.add(beacon);

  // 2. Apex Jump Pads Pool
  const padGeoBase=new T.CylinderGeometry(1.34,1.54,.16,6);
  const padGeoCore=new T.CircleGeometry(1.12,6);
  const padGeoRing=new T.RingGeometry(.76,.98,6);
  const padGlowMat=holoMat(0x26f7b2,.74),padWaveMat=holoMat(0x66fff0,.58);
  const padPool=Array.from({length:6},()=>{
    const g=new T.Group();
    const base=new T.Mesh(padGeoBase,darkMetal);base.position.y=.08;
    const membrane=new T.Mesh(padGeoCore,padGlowMat);membrane.rotation.x=-PI/2;membrane.position.y=.17;
    const wave=new T.Mesh(padGeoRing,padWaveMat);wave.rotation.x=-PI/2;wave.position.y=.35;
    g.add(base,membrane,wave);g.userData.wave=wave;g.visible=false;
    arenaRoot.add(g);return g;
  });

  // 3. Overcharge Crystal Pedestals Pool
  const chgBaseGeo=new T.CylinderGeometry(.62,.78,.22,6);
  const chgGemGeo=new T.OctahedronGeometry(.38,0);
  const chgPool=Array.from({length:4},()=>{
    const g=new T.Group(),mat=holoMat(0x4de8ff,.82);
    const base=new T.Mesh(chgBaseGeo,darkMetal);base.position.y=.11;
    const gem=new T.Mesh(chgGemGeo,mat);gem.position.y=1.18;
    const ring=new T.Mesh(padGeoRing,mat);ring.rotation.x=-PI/2;ring.position.y=.06;ring.scale.setScalar(.85);
    g.add(base,gem,ring);g.userData={gem,mat};g.visible=false;
    arenaRoot.add(g);return g;
  });

  // 4. Rift Care Package Pod + Golden Skybeam
  const dropGroup=new T.Group();
  const dropBeamMat=holoMat(0xffc94a,.28),dropRingMat=holoMat(0xffd66b,.72);
  const dropBeam=new T.Mesh(new T.CylinderGeometry(.38,1.25,46,12,1,true),dropBeamMat);
  dropBeam.position.y=23;
  const dropPod=new T.Group();
  const podBody=new T.Mesh(new T.CylinderGeometry(.76,.94,2.05,6),darkMetal);podBody.position.y=1.03;
  const podCap=new T.Mesh(new T.CylinderGeometry(.42,.82,.38,6),goldMetal);podCap.position.y=2.22;
  const podStrips=new T.Mesh(new T.CylinderGeometry(.8,.98,1.22,6,1,true),holoMat(0xffbe3d,.66));podStrips.position.y=1.05;
  dropPod.add(podBody,podCap,podStrips);
  const dropRing=new T.Mesh(new T.RingGeometry(2.1,2.42,32),dropRingMat);
  dropRing.rotation.x=-PI/2;dropRing.position.y=.06;
  dropGroup.add(dropBeam,dropPod,dropRing);
  dropGroup.visible=false;
  arenaRoot.add(dropGroup);

  // 5. 3D Ultimate Battlefield Forcefields Pool (Dome, Void, Pylon, Heal, Cluster)
  const domeGeo=new T.SphereGeometry(1,20,12,0,PI*2,0,PI*.5);
  const fieldRingGeo=new T.RingGeometry(.94,1,40);
  const coreSphereGeo=new T.IcosahedronGeometry(.58,1);
  const pylonGeo=new T.CylinderGeometry(.16,.34,1.9,6);
  function makeDomeShader(){
    return new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false,
      uniforms:{uTime:{value:0},uColor:{value:new T.Color(0x36d6ff)}},
      vertexShader:`
        varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){
          vP=position;
          vec4 mv=modelViewMatrix*vec4(position,1.0);
          vN=normalize(normalMatrix*normal);
          vV=normalize(-mv.xyz);
          gl_Position=projectionMatrix*mv;
        }
      `,
      fragmentShader:`
        uniform float uTime; uniform vec3 uColor;
        varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){
          float fres=pow(1.0-abs(dot(normalize(vN),normalize(vV))),1.85);
          float hex=sin(vP.x*22.0)*sin(vP.y*22.0-uTime*3.2)*sin(vP.z*22.0);
          float grid=smoothstep(0.42,0.58,abs(hex));
          float band=smoothstep(0.08,0.0,vP.y)*0.65;
          float a=clamp((fres*0.62+0.12)*(0.58+0.42*grid)+band,0.0,0.86);
          gl_FragColor=vec4(uColor*(1.15+0.4*grid),a);
        }
      `
    });
  }
  const fieldPool=Array.from({length:6},()=>{
    const g=new T.Group();
    const domeMat=makeDomeShader();
    const dome=new T.Mesh(domeGeo,domeMat);
    const ringMat=holoMat(0x36d6ff,.72);
    const ring=new T.Mesh(fieldRingGeo,ringMat);ring.rotation.x=-PI/2;ring.position.y=.05;
    const coreMat=holoMat(0x8b5cff,.82);
    const core=new T.Mesh(coreSphereGeo,coreMat);core.position.y=1.35;
    const pylon=new T.Mesh(pylonGeo,darkMetal);pylon.position.y=.95;
    g.add(dome,ring,core,pylon);
    g.userData={dome,domeMat,ring,ringMat,core,coreMat,pylon};
    g.visible=false;arenaRoot.add(g);return g;
  });

  let arenaClock=0,wasLanded=false;
  function syncArena(ms,me,dt){
    if(!ms?.map){arenaRoot.visible=false;return}
    arenaRoot.visible=true;
    arenaClock+=dt;
    const m=ms.map,allyTeam=me?.team??0;
    // 1. Capture Beacon (Rule 0/1/2)
    if(m.rule!==3){
      const gz=ms.zone?m.zones?.[ms.zone-1]||m.goal:m.goal;
      beacon.visible=true;
      beacon.position.set(gz[0],0,gz[1]);
      const col=ms.owner<0?0xffe082:ms.owner===allyTeam?0x2cf2ff:0xff4935;
      bOuterMat.color.setHex(col);bSpireMat.color.setHex(col);bCoreMat.color.setHex(ms.owner<0?0xffffff:col);
      bHex.rotation.z=arenaClock*.85;
      bCore.rotation.y=arenaClock*1.9;
      bCore.position.y=2.25+Math.sin(arenaClock*3.1)*.22;
      const pulse=1+.028*Math.sin(arenaClock*4);
      bOuter.scale.setScalar(pulse);
    }else beacon.visible=false;

    // 2. Jump Pads
    const pads=ms.apex&&m.pads?m.pads:[];
    for(let i=0;i<padPool.length;i++){
      const g=padPool[i],p=pads[i];
      if(!p){g.visible=false;continue}
      g.visible=true;
      g.position.set(p.x,p.y||0,p.z);
      const phase=(arenaClock*1.7+i*.35)%1;
      g.userData.wave.position.y=.18+phase*1.15;
      g.userData.wave.scale.setScalar(1-phase*.28);
    }

    // 3. Overcharge Pedestals
    const charges=ms.apex&&m.charges?m.charges:[];
    for(let i=0;i<chgPool.length;i++){
      const g=chgPool[i],c=charges[i];
      if(!c){g.visible=false;continue}
      g.visible=true;
      g.position.set(c.x,c.y||0,c.z);
      const ready=(ms.chargeCd?.[i]||0)<=0;
      g.userData.gem.visible=ready;
      g.userData.mat.opacity=ready?.82:.2;
      g.userData.gem.rotation.y=arenaClock*2.4+i;
      g.userData.gem.position.y=1.18+Math.sin(arenaClock*3.4+i)*.14;
    }

    // 4. Rift Care Package Drop
    const d=ms.drop;
    if(ms.apex&&d){
      dropGroup.visible=true;
      dropGroup.position.set(d.x,d.y||0,d.z);
      const altitude=d.open?0:Math.max(0,(d.eta||0)*7.5);
      dropPod.position.y=altitude;
      dropPod.rotation.y=d.open?arenaClock*.5:arenaClock*2.6;
      dropBeamMat.opacity=d.open?.26+.08*Math.sin(arenaClock*5):.16;
      const rScale=d.open?1+.08*Math.sin(arenaClock*6):.65+.35*Math.sin(arenaClock*9);
      dropRing.scale.setScalar(rScale);
      if(d.open&&!wasLanded){
        scratch.set(d.x,(d.y||0)+.4,d.z);
        rupture(scratch,false);
      }
      wasLanded=!!d.open;
    }else{
      dropGroup.visible=false;wasLanded=false;
    }

    // 5. Ultimate 3D Forcefields
    const fields=ms.fields||[];
    for(let i=0;i<fieldPool.length;i++){
      const g=fieldPool[i],f=fields[i];
      if(!f){g.visible=false;continue}
      g.visible=true;
      g.position.set(f.x,f.y||0,f.z);
      const ally=f.team===allyTeam;
      const u=g.userData;
      const r=f.r||6.5;
      u.ring.scale.setScalar(r);
      if(f.kind==='dome'){
        const col=ally?0x2ce8ff:0xff4c38;
        u.dome.visible=true;u.core.visible=false;u.pylon.visible=false;
        u.dome.scale.setScalar(r);
        u.domeMat.uniforms.uTime.value=arenaClock;
        u.domeMat.uniforms.uColor.value.setHex(col);
        u.ringMat.color.setHex(col);
      }else if(f.kind==='void'){
        u.dome.visible=false;u.core.visible=true;u.pylon.visible=false;
        u.coreMat.color.setHex(0x945eff);u.ringMat.color.setHex(0x945eff);
        u.core.scale.setScalar(1.35+.22*Math.sin(arenaClock*8));
        u.core.rotation.set(arenaClock*3.2,arenaClock*2.4,0);
      }else if(f.kind==='pylon'){
        const col=ally?0x3be8ff:0xff5538;
        u.dome.visible=false;u.core.visible=true;u.pylon.visible=true;
        u.coreMat.color.setHex(col);u.ringMat.color.setHex(col);
        u.core.position.y=2.12+Math.sin(arenaClock*5)*.08;
        u.core.scale.setScalar(.72);
        u.core.rotation.y=arenaClock*4;
      }else if(f.kind==='heal'){
        const col=ally?0x4ef5a5:0xff7b54;
        u.dome.visible=false;u.core.visible=true;u.pylon.visible=false;
        u.coreMat.color.setHex(col);u.ringMat.color.setHex(col);
        u.core.position.y=1.35+Math.sin(arenaClock*3.5)*.16;
        u.core.scale.setScalar(.85);
        u.core.rotation.y=arenaClock*2.1;
      }else{
        // cluster scorch zone
        u.dome.visible=false;u.core.visible=true;u.pylon.visible=false;
        u.coreMat.color.setHex(0xff6b2b);u.ringMat.color.setHex(0xff511f);
        u.core.position.y=.65+.15*Math.sin(arenaClock*9);
        u.core.scale.setScalar(.95);
      }
    }
  }

  function step(dt){
    dt=Math.min(.09,Math.max(0,dt||0));
    for(let i=shutters.length-1;i>=0;i--){
      const s=shutters[i];s.age+=dt;
      if(s.age>=.34){s.dispose();shutters.splice(i,1)}
      else s.door.scale.y=(1-s.age/.34)**2
    }
    for(const group of groups){
      const mesh=group.mesh;
      let n=0;
      for(const a of group.list){
        if(a.life<=0)continue;
        const f=a.age/a.life;
        if(f>=1){a.life=0;continue}
        const w=1-f;a.age+=dt;
        let luma=1;
        if(a.beam){
          const hi=Math.min(a.distance,a.distance*(.33+f*1.44)),lo=Math.max(Math.min(1.6,a.distance*.1),hi-a.length*(1-f*.62));
          tmp.position.copy(a.pos).addScaledVector(a.v,(hi+lo)*.5);
          tmp.quaternion.setFromUnitVectors(axis,a.v);
          tmp.scale.set(a.width*w,a.width*w,hi-lo);
          luma=(a.core?2.4:.79)*w;
        }else if(group===shock){
          const size=a.width*(.12+.88*(1-w*w));
          tmp.position.copy(a.pos);tmp.rotation.set(a.phase,0,0);tmp.scale.setScalar(size);
          luma=.77*w*w;
        }else{
          a.v.y-=dt*(group===shards?21:15);
          a.pos.addScaledVector(a.v,dt);
          tmp.position.copy(a.pos);
          if(group===beams){
            tmp.quaternion.setFromUnitVectors(axis,scratch.copy(a.v).normalize());
            tmp.scale.set(a.width*w,a.width*w,a.length*w);
            luma=1.35*w;
          }else{
            if(a.pos.y<.06&&a.v.y<0){a.pos.y=.06;a.v.y*=-.3;a.v.x*=.57;a.v.z*=.57}
            tmp.rotation.set(a.phase+f*8,f*5,a.phase*2+f*12);
            const k=a.width*Math.min(1,w*3.7);
            if(a.glass)tmp.scale.set(k,k*.1,k*1.6);else tmp.scale.set(k,k*.47,k*.76)
          }
        }
        tmp.updateMatrix();mesh.setMatrixAt(n,tmp.matrix);
        mesh.setColorAt(n++,colour.copy(a.tone).multiplyScalar(luma))
      }
      mesh.count=n;mesh.visible=n>0;
      if(n){mesh.instanceColor.needsUpdate=true;mesh.instanceMatrix.needsUpdate=true}
    }
    let n=0;
    for(const f of flares)if(f.life>0){
      const w=1-f.age/f.life;
      if(w<=0){f.life=0;continue}
      f.age+=dt;
      const k=w*w;position.setXYZ(n,f.p.x,f.p.y,f.p.z);
      rgbd.setXYZW(n++,k*f.c.r,k*f.c.g,k*f.c.b,f.size*(.52+.48*w));
    }
    glow.visible=n>0;geom.setDrawRange(0,n);
    if(n){position.needsUpdate=true;rgbd.needsUpdate=true}
  }
  function reset(){
    arenaRoot.visible=false;wasLanded=false;
    for(const s of shutters)s.dispose();shutters.length=0;
    for(const g of groups){g.mesh.visible=false;g.mesh.count=0;for(const a of g.list)a.life=0}
    for(const f of flares)f.life=0;glow.visible=false
  }
  return {step,shot,shieldHit,syncArena,breakAt,reset,raise}
}
