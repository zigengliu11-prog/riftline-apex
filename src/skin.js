import * as T from 'three';

// Coordinates are in centimetres, the rest mesh faces local +Y and Z points up.
// Paint is evaluated in bind space. UV wear, stitching, AO and tangent-space
// normals still come from the original glTF and follow the same bones in motion.
const gear=[
  //      primary   secondary contrast    fabric    trim      visor     torso shoulders legs
  [0xf2efe9,0xff7a1a,0x1d222b,0x2a313c,0xff9d2e,0xffe066, .97, .96,  .96],
  [0x2b5d8c,0xdce7f2,0x1a2430,0x243242,0x38d4ff,0x7cf3ff, 1.13,1.15,1.08],
  [0x2d263b,0x6a4c93,0x171620,0x211f2d,0xc77dff,0xff5992, .92, .92,  .93],
  [0xeaf4f0,0x1fb57a,0x1b2b27,0x283c36,0x3ff5b0,0x7affdc, .99, .98,  .99],
  [0x2e2a2c,0xc93b2b,0x18171a,0x292324,0xff6b35,0xffb627, 1.09,1.12,1.05],
  [0x1d1c29,0x493b78,0x101119,0x191a26,0x7b6dff,0x64f4ff, .93, .93,  .94],
  [0xe8b23c,0x24476e,0x18212e,0x233042,0xffd15c,0x5ce6ff, .96,1.02, .96],
  [0xf0f6fc,0x266dd3,0x1a2738,0x293b52,0x45e3ff,0x8cf4ff, .97, .99,  .98],
  [0xc98a3b,0x332d29,0x191817,0x2b2623,0xffbe4f,0xffe484, 1.00,1.01, .99],
  [0x251d22,0x9e1f32,0x120f12,0x1e181b,0xff3355,0xff7a33, 1.11,1.16,1.07]
];
const cache=new WeakMap();
const clamp=x=>Math.max(0,Math.min(1,x));
function smooth(a,b,x){const p=clamp((x-a)/(b-a));return p*p*(3-2*p);}
function silhouette(src,role){
  const geo=src.clone(),attr=geo.attributes.position,shape=gear[role]||gear[0];
  // Broaden the thorax and shoulder shells locally without moving hands, socket
  // positions or visor, so the same firearm grip and animation clips still fit.
  for(let i=0;i<attr.count;i++){
    const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i),u=Math.abs(x);
    const trunk=smooth(107,126,z)*(1-smooth(149,159,z))*(1-smooth(19,39,u));
    const pauldron=smooth(15,29,u)*(1-smooth(38,50,u))*smooth(131,145,z);
    const thigh=smooth(12,35,z)*(1-smooth(95,117,z));
    const a=(shape[6]-1)*trunk,b=(shape[7]-1)*pauldron,c=(shape[8]-1)*thigh;
    const hand=smooth(44,49,u)*(1-smooth(62,72,u))*(shape[7]-1);
    attr.setXYZ(i,x*(1+a+b*.32)+(x-Math.sign(x)*10)*c,
      y*(1+a*.92+c)+(y+6)*(b+hand),z+(z-144)*(b+hand)*.78);
  }
  attr.needsUpdate=true;geo.computeBoundingSphere();geo.computeBoundingBox();
  return geo;
}
let detail;
export function materialAtlas(){
  if(detail)return detail;
  // Packed surface masks sampled in bind space. One shared, mipmapped texture.
  const n=512,b=new Uint8Array(n*n*4),fractal=new Float32Array(n*n);
  let seed=8717;
  const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  for(let step=2;step<=128;step*=2){
    const cells=n/step,values=Float32Array.from({length:cells*cells},rng);
    for(let j=0;j<n;j++){
      const row=Math.floor(j/step),v=j/step-row,above=cells*row,below=cells*((row+1)%cells);
      for(let i=0;i<n;i++){
        const col=Math.floor(i/step),next=(col+1)%cells,u=i/step-col;
        const lo=values[above+col]*(1-u)+values[above+next]*u;
        const hi=values[below+col]*(1-u)+values[below+next]*u;
        fractal[i+j*n]+=((1-v)*lo+v*hi-.5)*Math.pow(step,.16);
      }
    }
  }
  for(let i=0;i<n*n;i++){
    const x=i%n,y=i/n|0;
    b[i*4]=Math.round(rng()*255);
    b[i*4+1]=clamp(.5+fractal[i]*.23)*255;
    b[i*4+2]=0;
    b[i*4+3]=128+44*Math.sin((x-y)*Math.PI*.5)+25*Math.sin((x+y)*Math.PI*.5);
  }
  for(let j=0;j<1400;j++){
    let x=Math.floor(n*rng()),y=Math.floor(n*rng());
    const angle=rng()*Math.PI*2,length=2+rng()**5*69,depth=rng();
    for(let i=0;i<length;i++){
      const ix=(n+Math.round(x+i*Math.cos(angle)))%n,iy=(n+Math.round(y+i*Math.sin(angle)))%n;
      b[(ix+iy*n)*4+2]=Math.round(255*depth*(1-i/length)*rng());
    }
  }
  detail=new T.DataTexture(b,n,n,T.RGBAFormat);
  detail.wrapS=detail.wrapT=T.RepeatWrapping;
  detail.minFilter=T.LinearMipmapLinearFilter;detail.magFilter=T.LinearFilter;
  detail.generateMipmaps=true;detail.anisotropy=4;detail.needsUpdate=true;
  return detail;
}
const params=`
  varying vec3 vRig;
  uniform vec3 kPrimary,kSecondary,kShadow,kTextile,kTrim,kLens,kTeam;
  uniform float roleID;
  uniform sampler2D fabricMap;
  float zone(float v,float a,float b){return smoothstep(a-.24,a+.24,v)*(1.-smoothstep(b-.24,b+.24,v));}
  float camo(vec3 v){
    vec3 i=fract(floor(v*vec3(.52,.62,.68))*.1031);
    i+=dot(i,i.yzx+33.33);
    return fract((i.x+i.y)*i.z);
  }
`;
const suit=`
  vec3 raw=diffuseColor.rgb;
  float brightness=dot(raw,vec3(.30,.55,.15));
  float armor=smoothstep(.034,.115,raw.r-raw.b)*smoothstep(.072,.31,raw.r);
  float stripe=smoothstep(.036,.12,raw.r)*smoothstep(.046,.1,raw.r-raw.g*2.45);
  float cloth=(1.-armor)*(1.-stripe)*(1.-smoothstep(.119,.24,brightness));
  float x=vRig.x,y=vRig.y,z=vRig.z,u=abs(x);
  float head=zone(z,155.,186.)*(1.-smoothstep(10.,12.,u));
  float chest=zone(z,119.,155.)*(1.-smoothstep(17.,22.,u));
  float shoulders=step(137.,z)*zone(u,20.,43.);
  float arms=step(133.,z)*zone(u,43.,70.);
  float legs=zone(z,19.,103.);
  float kneecap=legs*zone(z,42.,61.);
  float shin=legs*zone(z,19.,42.);
  float gloves=step(130.,z)*smoothstep(63.,72.,u);
  vec2 suitUV=vec2(x+.67*y,z+.37*y);
  vec4 grain=texture2D(fabricMap,suitUV/32.);
  vec4 stain=texture2D(fabricMap,suitUV/81.);
  float cam=stain.g*.63+grain.g*.23+camo(vRig)*.14;
  float hexGrid=abs(sin(x*.85)+cos(z*.85))*.5;
  vec3 paint=kPrimary,fibre=kTextile,lines=kTrim;
  float trim=0.,energyGlow=0.;
  if(roleID<.5){
    // 0 逐风: Apex white-ceramic & high-vis racing orange aero plates
    paint=mix(kPrimary,kSecondary,max(shoulders,chest*zone(z-u*.45,126.,138.)));
    paint=mix(paint,kSecondary,kneecap);
    trim=arms*zone(u,52.,55.)+shoulders*zone(z-x*.28,139.,141.5)+shin*zone(z,28.,30.);
    energyGlow=chest*zone(z,136.,138.5)*zone(u,0.,6.);
  }else if(roleID<1.5){
    // 1 壁垒: Titanium blue & ceramic white Gibraltar siege shell
    paint=mix(kPrimary,kSecondary,max(shoulders*step(148.,z),chest*step(134.+u*.35,z)));
    paint=mix(paint,kSecondary,shin);
    trim=arms*(zone(u,52.5,54.)+zone(u,56.,57.5))+chest*zone(z,131.,132.4);
    energyGlow=shoulders*zone(z,146.,148.)*zone(u,24.,36.);
  }else if(roleID<2.5){
    // 2 夜隼: Obsidian stealth weave with glowing violet-crimson hunter chevrons
    fibre*=mix(.72,1.15,step(.58,hexGrid));
    paint=mix(kPrimary,kSecondary,max(shoulders*step(149.,z),chest*zone(z-u*.58,125.,134.)));
    trim=zone(z-u*.58,131.,132.5)*chest+arms*zone(u,55.,57.)+kneecap*zone(z,50.,52.);
    energyGlow=trim*.65;
  }else if(roleID<3.5){
    // 3 青藤: Crisp Lifeline surgical white & emerald bio-weave
    paint=mix(kPrimary,kSecondary,max(arms*zone(u,45.,58.),chest*zone(z+u*.35,122.,133.)));
    paint=mix(paint,kSecondary,kneecap);
    trim=arms*zone(u,56.,57.6)+shoulders*zone(z,148.,150.);
    energyGlow=chest*zone(z,138.,142.)*zone(u,0.,4.5);
  }else if(roleID<4.5){
    // 4 熔断: Charcoal ordnance plate & molten crimson hazard stripes
    paint=mix(kPrimary,kSecondary,max(shoulders,max(kneecap,chest*zone(u,6.,17.))));
    trim=arms*zone(u,52.,60.)*step(.45,fract((u+z*.55)*.24))+shoulders*zone(z-.38*u,136.,141.);
    energyGlow=chest*zone(z,134.,139.)*zone(u,0.,5.5);
  }else if(roleID<5.5){
    // 5 幽影: Voidwalker carbon-violet phase suit with glowing dimensional conduits
    fibre*=.68+.45*smoothstep(.45,.75,hexGrid);
    paint=mix(kPrimary,kSecondary,max(chest*zone(z+u*.4,128.,144.),shoulders));
    trim=arms*zone(u,48.,62.)*step(.62,fract((z-u)*.32))+chest*zone(u,7.,8.6);
    energyGlow=trim*.95;
  }else if(roleID<6.5){
    // 6 天穹: Valkyrie amber-gold flight fuselage & deep-sky navy wingsuit
    paint=mix(kSecondary,kPrimary,max(chest,max(shoulders,kneecap)));
    trim=arms*zone(u,53.,56.)+legs*zone(z,68.,71.);
    energyGlow=shoulders*zone(z,144.,146.5)+chest*zone(z,135.,137.)*zone(u,3.,9.);
  }else if(roleID<7.5){
    // 7 电弧: Wattson insulated white-cobalt hazard shell & glowing capacitor arcs
    paint=mix(kPrimary,kSecondary,max(shoulders,max(legs*zone(z,62.,96.),arms*zone(u,44.,56.))));
    trim=chest*zone(z,132.,134.)+arms*zone(u,56.,58.)+shin*zone(z,32.,34.);
    energyGlow=trim*.85;
  }else if(roleID<8.5){
    // 8 幻象: Mirage holo-gold & dark carbon jacket with glowing holo-pucks
    paint=mix(kSecondary,kPrimary,max(shoulders,max(chest*step(6.,u),arms*zone(u,45.,60.))));
    trim=chest*zone(u,5.5,7.4)+kneecap*zone(z,49.,52.);
    energyGlow=shoulders*zone(u,27.,32.)*zone(z,144.,149.)+arms*zone(u,53.,56.);
  }else{
    // 9 泰坦: Revenant obsidian-crimson synthetic chassis & molten rib core
    paint=mix(kPrimary,kSecondary,max(chest*zone(u,3.,15.)*step(.4,fract(z*.38)),shoulders*step(145.,z)));
    paint=mix(paint,kSecondary,kneecap);
    trim=chest*zone(u,0.,2.8)+arms*zone(u,51.,54.);
    energyGlow=chest*zone(z,130.,145.)*zone(u,0.,3.8);
  }
  paint=mix(paint,kTrim,clamp(trim,0.,1.));
  float leather=max(gloves,max(1.-smoothstep(8.,25.,z),zone(z,99.,117.)*.72));
  paint=mix(paint,kShadow,leather*.88);
  vec3 clothColor=fibre*clamp(brightness*14.+.22,.12,1.65);
  vec3 tinted=mix(raw,clothColor,cloth*.89);
  tinted=mix(tinted,paint*clamp(raw.r*1.38+.12,.24,1.24),armor);
  tinted=mix(tinted,lines*(.72+raw.r*1.25),stripe);
  float scratch=smoothstep(.36,.78,grain.b+stain.b*.48);
  float edgeWear=clamp(armor*(1.-armor)*4.,0.,1.)*smoothstep(.51,.81,grain.r);
  tinted=mix(tinted,vec3(.58,.62,.66),armor*scratch*.55+edgeWear*.34);
  tinted*=.84+.16*grain.r+.12*grain.g+.10*stain.g+cloth*(grain.a-.5)*.55;
  float badge=shoulders*zone(z,150.6,152.1)*zone(u,22.,39.);
  badge=max(badge,chest*zone(z,142.8,144.4)*zone(u,4.,12.));
  diffuseColor.rgb=mix(tinted,kTeam,badge*.9);
  totalEmissiveRadiance+=kTeam*badge*.55+kLens*clamp(energyGlow,0.,1.)*.75;
`;
const visor=`
  vec3 V=normalize(vViewPosition),N=normal;
  float f=pow(1.-max(.0,dot(N,V)),2.);
  vec3 ray=reflect(-V,N);
  float skyband=smoothstep(.06,.25,ray.y);
  float x=abs(vRig.x),z=vRig.z;
  float py=z-x*x*.022;
  float slit=zone(py,167.35,168.15);
  if(roleID<.5)slit*=.98-zone(x,2.7,3.24)*.75;
  else if(roleID<1.5)slit=max(zone(py,167.25,168.35),zone(x,-1.,.35)*zone(z,164.,168.));
  else if(roleID<2.5)slit=zone(z-.39*x,166.5,167.5)*zone(x,.8,4.8);
  else if(roleID<3.5)slit=zone(z,167.4,167.85)+zone(z,168.55,169.05);
  else if(roleID<4.5)slit=max(zone(py,167.35,167.9),zone(z,165.6,169.5)*zone(x,2.3,3.1));
  else if(roleID<5.5)slit=smoothstep(165.8,167.5,py)*(1.-smoothstep(168.2,169.8,py))*zone(x,0.,5.4);
  else if(roleID<6.5)slit=zone(z+.28*x,166.8,168.6)*zone(x,0.,5.6);
  else if(roleID<7.5)slit=zone(py,167.2,168.2)*(1.-zone(x,1.6,2.2)*.8);
  else if(roleID<8.5)slit=zone(py,167.1,168.5)*zone(x,.55,4.9);
  else slit=zone(z-.32*x,166.8,167.9)*zone(x,.6,4.6)+zone(x,0.,.45)*zone(z,164.5,169.2);
  float halo=exp(-abs(py-167.61)*1.15);
  float keylight=pow(max(0.,dot(ray,normalize(vec3(.41,.57,.72)))),56.);
  float reflection=pow(max(0.,dot(ray,normalize(vec3(-.67,.32,.59)))),12.);
  vec3 tint=mix(kLens,vec3(.31,.47,.54),.25);
  vec3 marks=texture2D(fabricMap,vRig.xz*.082).rgb;
  diffuseColor.rgb=vec3(.012,.015,.02)+kLens*.02;
  totalEmissiveRadiance+=tint*(.04+.32*skyband+.22*halo+reflection*.52)+kLens*slit*1.75+
    vec3(.3,.34,.4)*f+keylight*vec3(.92,.98,1.)+marks.b*.18;
`;
function finish(source,hero,ally,isLens){
  const m=source.clone();
  m.name=isLens?'Optical Glass':'Ballistic Weave';
  m.color.setHex(0xffffff);m.metalness=isLens?.65:.34;m.roughness=isLens?.14:.44;
  m.envMapIntensity=isLens?1.5:1.2;
  if(m.normalScale)m.normalScale.multiplyScalar(isLens?.23:.85);
  if(m.map)m.map.anisotropy=Math.max(m.map.anisotropy,4);
  m.customProgramCacheKey=()=>isLens?'rift-visor-2':'rift-shell-2';
  m.onBeforeCompile=shader=>{
    const colors=gear[hero]||gear[0];
    for(const [i,name] of ['kPrimary','kSecondary','kShadow','kTextile','kTrim','kLens'].entries())
      shader.uniforms[name]={value:new T.Color(colors[i])};
    shader.uniforms.kTeam={value:new T.Color(ally?0x2cf2ff:0xff442b)};
    shader.uniforms.roleID={value:hero};
    shader.uniforms.fabricMap={value:materialAtlas()};
    shader.vertexShader='varying vec3 vRig;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRig=position;');
    shader.fragmentShader=params+shader.fragmentShader;
    if(isLens)shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+visor);
    else shader.fragmentShader=shader.fragmentShader
      .replace('#include <map_fragment>','#include <map_fragment>\n'+suit)
      .replace('#include <opaque_fragment>',`
        float rim=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.6);
        vec3 rimTint=mix(vec3(.22,.3,.38),kTeam,.68);
        outgoingLight+=rimTint*rim*(.55+.55*smoothstep(-.45,.55,normal.y+.5*normal.x));
        #include <opaque_fragment>
      `)
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=mix(.42,.04,cloth)+scratch*.22;roughnessFactor=mix(.38,.82,cloth)+.08*(grain.g-.5)-.18*scratch;');
  };
  return m;
}
export function fitSkin({body,visor,hero=0,ally=false}){
  if(!body||!visor)return {dispose(){}};
  if(!gear[hero])hero=0;
  const source=body.geometry;
  let pool=cache.get(source);
  if(!pool){pool=new Map();cache.set(source,pool);}
  let kit=pool.get(hero);
  if(!kit){
    kit={shape:silhouette(source,hero),variants:new Map(),lens:finish(visor.material,hero,ally,true),count:0};
    pool.set(hero,kit);
  }
  if(!kit.variants.has(!!ally))kit.variants.set(!!ally,finish(body.material,hero,ally,false));
  body.geometry=kit.shape;
  body.material=kit.variants.get(!!ally);
  visor.material=kit.lens;
  kit.count++;
  let released=false;
  return {dispose(){
    if(released)return;
    released=true;
    if(--kit.count===0){
      kit.shape.dispose();kit.lens.dispose();
      for(const m of kit.variants.values())m.dispose();
      pool.delete(hero);
    }
  }};
}
