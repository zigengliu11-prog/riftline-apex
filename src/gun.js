import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Flipfront viewmodel library. Dimensions are centimetres in sight space.
const PI = Math.PI,
  HALF = PI / 2,
  vec = (...C) => new T.Vector3(...C),
  ease = (C, A, I) => T.MathUtils.smoothstep(I, C, A),
  ink = 1579042,
  graphite = 2894902,
  slate = 4802645,
  steel = 7960961,
  alloy = 11709606,
  ceramic = 14997705,
  accent = 16737038,
  rubber = 856086,
  plasma = 1304821
// Grain and wear data are generated locally at boot.
function finishShader() {
  let C = 707,
    A = new Uint8Array(256 * 256 * 4)
  for (let g = 0; g < A.length; g++) (C = (1664525 * C + 1013904223) >>> 0), (A[g] = C >>> 24)
  let I = new T.DataTexture(A, 256, 256)
  return (
    (I.wrapS = I.wrapT = T.RepeatWrapping),
    (I.magFilter = T.LinearFilter),
    (I.minFilter = T.LinearMipmapLinearFilter),
    (I.generateMipmaps = !0),
    (I.needsUpdate = !0),
    new T.ShaderMaterial({
      uniforms: {
        grain: { value: I },
        pulse: { value: 1 },
        charge: { value: 24 },
        shift: { value: 0 },
        burst: { value: 0 },
        tunnel: { value: 0 },
        sweep: { value: new T.Vector3() },
        dotAlpha: { value: 1 },
      },
      vertexShader: `
      uniform vec3 sweep;
      attribute vec4 finish;
      attribute vec4 extent;
      attribute vec3 piece;
      varying vec4 finishV;
      varying vec4 ext;
      varying vec3 n,p,local,bounds;
      void main(){
        finishV=finish;
        ext=extent;
        bounds=piece;
        local=position;
        vec3 P=position, N=normal;
        // Per-piece pivots let the flywheel and charging handle stay in
        // the same draw as the upper, lower and firing hand.
        if(extent.w==2.) {
          mat2 turn=mat2(sweep.x,sweep.y,-sweep.y,sweep.x);
          P.yz=turn*P.yz;
          N.yz=turn*N.yz;
          P+=vec3(-4.54,-9.19,2.75);
        }else if(extent.w==5.){
          P+=vec3(-3.55,-7.72,sweep.z);
        }
        n=normalMatrix*N;
        vec4 pos=modelViewMatrix*vec4(P,1.);
        p=pos.xyz;
        gl_Position=projectionMatrix*pos;
      }`,
      fragmentShader: `
      uniform sampler2D grain;
      uniform float pulse,charge,shift,burst,tunnel;
      varying vec4 finishV;
      varying vec4 ext;
      varying vec3 n,p,local,bounds;
      float sat(float a){return clamp(a,0.,1.);}
      float band(float x,float r,float w){
        return 1.-smoothstep(r,r+w,abs(x));
      }
      float facing(vec3 n,vec3 key,float power){
        return pow(max(0.,dot(n,normalize(key))),power);
      }
      // A pair of sunlit decks separated by a narrow band of open sky.
      // The reflective material sees this in the same space as the hands.
      vec3 skyline(vec3 r,float g){
        float t=.025+(.91-g)*.132;
        float skyline=band(r.y+.13*r.x-.18,.25,t);
        float tower=band(r.x+.04*r.y+.66,.113,t*.8);
        float rail=band(r.y+.11*r.x-.44,.044,t*.84);
        float station=band(r.x+.17*r.y-.42,.33,t);
        float sun=facing(r,vec3(-.62,.77,.21),11.);
        float crown=band(r.y+.165*r.x-.74,.095,t);
        float floorSky=band(r.y-.21*r.x+.43,.061,t);
        vec3 sky=mix(vec3(.13,.125,.12),vec3(.63,.735,.95),skyline*(.6+.35*r.y));
        sky+=vec3(.78,.91,1.)*(rail*.7+crown*.37+floorSky*.29)*(1.-tower*.8);
        sky*=1.-station*.55-tower*.21;
        sky+=vec3(1.,.74,.56)*sun*(1.+tower);
        return sky;
      }
      void main(){
        vec3 E=normalize(-p);
        vec2 t=vec2(local.x+.71*local.z,local.y-.29*local.z+.38*local.x);
        vec4 fine=texture2D(grain,t*.117)-.5;
        vec4 scuff=texture2D(grain,t*.0189);
        vec4 etch=texture2D(grain,t*vec2(.019,.155)+.1);
        vec4 smudge=texture2D(grain,t*.0038);
        vec3 N=normalize(n+.020*(smudge.xyz-.5)+.035*fine.xyz);
        vec3 R=reflect(-E,N);
        float type=finishV.w;
        float fabric=step(type,-.1);
        float bright=step(1.25,type);
        float gloss=clamp(type,0.,1.);
        vec3 base=finishV.rgb;
        vec3 depth=max(vec3(0.),ext.xyz-abs(bounds));
        float distanceToEdge=min(max(depth.x,depth.y),max(depth.z,min(depth.x,depth.y)));
        float lip=band(distanceToEdge,0.018,.058+fwidth(distanceToEdge)*.31);
        float rim=band(distanceToEdge,.036,.19);
        float wearSeed=.45*scuff.x+.28*etch.g+.27*smudge.z;
        float rub=smoothstep(.45,.81,wearSeed)*rim;
        float scratch=smoothstep(.739,.945,etch.x)*smoothstep(.39,.71,scuff.z);
        float peel=smoothstep(.765,.95,scuff.x)*smoothstep(.62,.83,scuff.y);
        float amount=sat(peel*.7+rub*.67+scratch*.44)*(1.-fabric)*(1.-bright);
        float white=smoothstep(.59,.83,base.b);
        base=mix(base,mix(vec3(.7,.60,.52),vec3(.2,.17,.15),white),amount*.89);
        float fres=pow(max(0.,1.-sat(dot(N,E))),2.8);
        float key=facing(N,vec3(-.76,.86,-.44),1.1);
        float sky=max(0.,N.y);
        float bounce=facing(N,vec3(-.24,-.97,.07),1.2);
        float fill=facing(N,vec3(-.7,.27,.81),1.);
        float sunlight=facing(R,vec3(-.56,.73,.39),42.);
        float warmEdge=facing(R,vec3(-.8,.68,-.33),87.);
        float sunStrip=band(R.y-.26*R.z-.51,.02,.11);
        float occlusion=1.;
        float cavity=length(local.yz-vec2(-9.19,2.75));
        float roughness=sat(1.-gloss+.12*smudge.x-.072-.21*amount);
        if(ext.w<1.5){
          occlusion-=.52*band(local.x,1.6,1.6)*band(local.z,2.6,4.)*band(local.y+4.3,.22,1.6);
          occlusion-=.27*band(local.x,2.6,.8)*band(local.z-9.5,3.8,1.4)*band(local.y+8.6,.32,.47);
          occlusion-=.43*band(local.x,2.8,.8)*band(local.z-12.7,2.4,1.55)*band(local.y+5.1,.21,1.04);
          occlusion-=.37*band(local.x,2.,1.2)*band(local.z-1.4,.57,1.94)*band(local.y+2.,.22,.96);
          occlusion-=.21*band(local.y+8.55,.42,.87)*band(local.z+20.,3.,8.);
          occlusion-=.41*band(local.x,3.12,.33)*band(cavity,4.67,.78);
          occlusion-=.27*band(local.y+6.44,.94,.95)*band(local.z+8.,5.,1.57)*band(local.x,3.06,.28);
          occlusion-=.28*band(local.y+7.7,.81,.78)*band(local.z-16.91,2.35,.99)*band(local.x,2.81,.18);
        }
        vec3 lighting=vec3(.265,.270,.32)+vec3(.85,.72,.575)*key+vec3(.16,.16,.178)*fill+vec3(.27,.16,.11)*bounce+vec3(.216,.269,.36)*sky;
        vec3 a=base*lighting;
        if(fabric>.5){
          vec2 threadPos=t;
          if(ext.w>3.5) threadPos=vec2(atan(local.x,local.z)*length(local.xz),local.y);
          float weave=sin((threadPos.x+threadPos.y)*25.)*sin((threadPos.y-threadPos.x)*31.);
          float thread=1.-smoothstep(.042,.158,length(fwidth(threadPos)));
          float rib=sin(threadPos.x*28.)*.018+sin(threadPos.y*44.)*.025;
          a+=(weave*.083+rib)*thread+fine.x*.18+(scuff.x-.5)*.061;
          a+=vec3(1.,.73,.53)*(.22*key+.025)*(.34+fres);
          a+=vec3(.82,.85,.92)*(.08*fres+.025*fill);
          a*=.9+.18*smudge.g;
          if(ext.w>3.5){
            float theta=atan(local.x,local.z);
            float seam=band(local.y-7.78,.032,.083);
            float strap=band(local.y-3.,1.36,.37);
            float stitch=smoothstep(-.29,.54,cos(theta*76.));
            a*=1.-.48*band(local.y-7.87,.055,.086);
            a+=seam*stitch*vec3(.41,.24,.143);
            a*=1.-.43*band(local.y-5.,.16,.68);
            a+=strap*stitch*band(abs(local.y-3.)-1.13,.047,.093)*vec3(.154,.132,.095);
          }
        }else{
          float spec=1.-roughness;
          vec3 reflected=skyline(R,gloss);
          float glare=spec*(.08+.37*fres+lip*.19+.17*lip*smudge.g);
          a=a*(.95-.14*spec)+reflected*glare;
          a+=vec3(1.,.838,.69)*(sunlight*.55+warmEdge*.7+sunStrip*.14+lip*(.12+.56*key))*(spec+.17);
          a+=vec3(1.,.82,.66)*sat(.23*rim+scratch*.315+.38*lip)*gloss*sat(.12+sky+key);
          a+=vec3(.63,.72,.81)*fres*(.15+sky*.2);
          a+=fine.x*(.088+gloss*.096)+gloss*(.041*(scuff.z-.5)+.068*(etch.g-.5));
          a*=occlusion*(.945+.092*smudge.x);
        }
        float halo=band(cavity-2.89,.10,1.26);
        a+=band(local.x+4.54,.04,1.47)*halo*vec3(.005,.24,.27)*(.49+.36*pulse);
        if(type>1.9)base=mix(vec3(.03,.10,.114),charge<=6.?vec3(1.,.29,.04):base,step(type-2.,charge));
        if(ext.w>1.5 && ext.w<2.5){
          float w=smoothstep(-1.,1.,cos(atan(local.z,local.y)*3.+shift));
          base*=.38+.77*w;
          base+=vec3(.43,.39,.31)*w*w*step(.6,abs(N.x));
        }
        a*=mix(vec3(1.),vec3(.46,.56,.71),tunnel);
        a=mix(a,base*vec3(.93,1.,1.)*(.6+.28*pulse)+.08*sky,bright);
        float radiant=band(p.z+86.,3.,31.)*(.097+.68*max(-N.z,0.)+.175*rim);
        a+=vec3(1.,.55,.192)*radiant*burst;
        a=1.-(1.-min(a,.765))*exp(-max(vec3(0.),a-.765)*3.65);
        gl_FragColor=vec4(clamp(a,0.,1.),1.);
      }`,
    })
  )
}
var cornerLattice = mergeVertices(
    new T.BoxGeometry(1, 1, 1, 3, 3, 3).deleteAttribute('uv').deleteAttribute('normal'),
  ),
  cornerNormals = Array.from({ length: cornerLattice.attributes.position.count }, (C, A) => {
    let I = vec().fromBufferAttribute(cornerLattice.attributes.position, A),
      g = vec(Math.sign(I.x), Math.sign(I.y), Math.sign(I.z))
    return { sign: g, n: I.addScaledVector(g, -1 / 6).normalize() }
  })
function castBox(C, A, I, g) {
  g = Math.min(C / 2, A / 2, I / 2, g)
  let B = new T.BufferGeometry(),
    Q = new T.BufferAttribute(new Float32Array(cornerNormals.length * 3), 3),
    i = Q.clone()
  for (let E = 0; E < cornerNormals.length; E++) {
    let { sign: t, n: o } = cornerNormals[E]
    Q.setXYZ(E, (C / 2 - g) * t.x + o.x * g, (A / 2 - g) * t.y + o.y * g, (I / 2 - g) * t.z + o.z * g),
      i.setXYZ(E, o.x, o.y, o.z)
  }
  return B.setIndex(cornerLattice.index).setAttribute('position', Q).setAttribute('normal', i)
}
function weld(C) {
  let A = ({ array: E }) => new Uint32Array(E.buffer, E.byteOffset, E.length),
    I = A(C.attributes.position),
    g = A(C.attributes.normal),
    B = new Map(),
    Q = []
  for (let E = 0; E < I.length; E += 3) {
    let t = [I[E], I[E + 1], I[E + 2], g[E], g[E + 1], g[E + 2]].join(','),
      o = B.get(t)
    o === void 0 && ((o = B.size), B.set(t, o), I.copyWithin(o * 3, E, E + 3), g.copyWithin(o * 3, E, E + 3)),
      Q.push(o)
  }
  let i = (E) => new T.BufferAttribute(new Float32Array(E.buffer, E.byteOffset, B.size * 3), 3)
  return C.setIndex(Q).setAttribute('position', i(I)).setAttribute('normal', i(g))
}
// All five receiver sets share an induction chassis and the same attachment
// coordinates. Ceramics, jacket cloth, optics and feed units vary by role.
const parts = [
  { mark: 'K-31', finish: 0xf0ece4, trim: 0xff7a1a, sleeve: 0xe06820, cuff: 0xf2ebe1, muzzle: -48.14 },
  { mark: 'M-9', finish: 0xd4e2ee, trim: 0x2fd0ff, sleeve: 0x2d5b88, cuff: 0x89b8d6, muzzle: -42.2 },
  { mark: 'SR-7', finish: 0x574c73, trim: 0xc882ff, sleeve: 0x2d263d, cuff: 0x7b5aa6, muzzle: -68.4 },
  { mark: 'LM-80', finish: 0xe2f2ec, trim: 0x35f0a6, sleeve: 0x218c62, cuff: 0xdff2ea, muzzle: -55.3 },
  { mark: 'KX-8', finish: 0xc43b2d, trim: 0xffa62b, sleeve: 0x362c2d, cuff: 0xb83a2c, muzzle: -49.4 },
  { mark: 'VK-47', finish: 0x39325c, trim: 0x64f4ff, sleeve: 0x1e1c2e, cuff: 0x6f5ef7, muzzle: -47.6 },
  { mark: 'R-99', finish: 0xe8b23c, trim: 0x5ce6ff, sleeve: 0x224368, cuff: 0xebbe4b, muzzle: -41.6 },
  { mark: 'VOLT', finish: 0xeaf2fa, trim: 0x3ce0ff, sleeve: 0x2665c4, cuff: 0xdcebf7, muzzle: -46.8 },
  { mark: 'WING-6', finish: 0xc98a3b, trim: 0xffd25a, sleeve: 0x332c27, cuff: 0xd49642, muzzle: -39.2 },
  { mark: 'DEV-5', finish: 0x8f1f30, trim: 0xff385c, sleeve: 0x241b20, cuff: 0xa82337, muzzle: -56.2 },
]
function assembly(parent, material, name) {
  let pieces = [],
    groupId = name.startsWith('L21')
      ? 1
      : name.startsWith('Induction')
        ? 2
        : name.startsWith('Wrist')
          ? 4
          : name === 'Side bolt'
            ? 5
            : 3
  function append(n, a, h, S, r, D = 0, k = 0, y = 0, w = 0.45) {
    const palette = parts[parent.userData.role || 0]
    if (a === ceramic) a = palette.finish
    else if (a === accent) a = palette.trim
    else if (a === 14704927) a = palette.sleeve
    else if (a === 15623710) a = palette.cuff
    n.deleteAttribute('uv'), n.index || weld(n), n.computeBoundingBox()
    let l = n.boundingBox.getCenter(vec()),
      U = n.boundingBox.getSize(vec()).multiplyScalar(0.5),
      J = n.attributes.position.clone(),
      f = new Float32Array(J.count * 4)
    for (let u = 0; u < J.count; u++)
      J.setXYZ(u, J.getX(u) - l.x, J.getY(u) - l.y, J.getZ(u) - l.z),
        (f[u * 4] = U.x),
        (f[u * 4 + 1] = U.y),
        (f[u * 4 + 2] = U.z),
        (f[u * 4 + 3] = groupId)
    n.setAttribute('piece', J),
      n.setAttribute('extent', new T.BufferAttribute(f, 4)),
      n.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(D, k, y))),
      n.translate(h, S, r)
    let M = new Float32Array(n.attributes.position.count * 4),
      G = (a >> 16) / 255,
      N = ((a >> 8) & 255) / 255,
      R = (a & 255) / 255
    for (let u = 0; u < M.length; u += 4) (M[u] = G), (M[u + 1] = N), (M[u + 2] = R), (M[u + 3] = w)
    n.setAttribute('finish', new T.BufferAttribute(M, 4)), pieces.push(n)
  }
  let box = (n, a, h, S, r, D, k, y = 0.08, w = 0.45, l = 0, U = 0, J = 0) =>
      append(y && Math.min(r, D, k) > 0.2 ? castBox(r, D, k, y) : new T.BoxGeometry(r, D, k), n, a, h, S, l, U, J, w),
    cylinder = (n, a, h, S, r, D, k, y = 'x', w = 24, l = 0.72) =>
      append(new T.CylinderGeometry(r, D, k, w), n, a, h, S, y === 'z' ? HALF : 0, 0, y === 'x' ? HALF : 0, l),
    ring = (n, a, h, S, r, D, k = 0.74) =>
      append(new T.TorusGeometry(r, D, 5, r < 2 ? 24 : 36), n, a, h, S, 0, -HALF, 0, k),
    oval = (n, a, h, S, r, D, k, y = 0, w = 0, l = 0, U = -1) =>
      append(new T.SphereGeometry(1, 11, 8).scale(r, D, k), n, a, h, S, y, w, l, U)
  function plate(n, a, h, S, r = 0.09, D = 0.46) {
    let k = new T.ExtrudeGeometry(new T.Shape(a.map(([y, w]) => new T.Vector2(y, w))), {
      depth: S,
      bevelEnabled: r > 0,
      bevelThickness: r,
      bevelSize: r,
      bevelSegments: 1,
    })
    append(k, n, h + S / 2, 0, 0, 0, -HALF, 0, D)
  }
  function seal() {
    let n = new T.Mesh(mergeGeometries(pieces, !1), material)
    return (n.name = name), parent.add(n), n
  }
  return { append: append, box: box, cyl: cylinder, ring: ring, oval: oval, plate: plate, finish: seal }
}
function serialPlates(C) {
  let A = document.createElement('canvas')
  ;(A.width = 1024), (A.height = 512)
  let I = A.getContext('2d'),
    g = []
  ;(I.textAlign = 'center'), (I.textBaseline = 'middle')
  function B(t, o, e, s, n, a, h, S, r, D = -HALF, k = 0) {
    ;(I.font = '900 ' + e + 'px Arial'), (I.fillStyle = s), I.fillText(t, 512, o * 128 + 66, 996)
    let y = new T.PlaneGeometry(S, r),
      w = y.attributes.uv
    for (let l = 0; l < w.count; l++) w.setY(l, (w.getY(l) + 3 - o) * 0.25)
    y.rotateY(D), y.rotateX(k), y.translate(n, a, h), g.push(y)
  }
  B(parts[C.userData.role].mark + '   /   M K . I I', 0, 109, '#d9d7cd', -3.593, -5.75, -8.43, 4.42, 0.87),
    B('T R A C E     \u2022     0 1', 1, 94, '#cac6bf', 0, -3.2, 4.926, 2.7, 0.43, 0),
    B('7 7 1  0 2   /   2 4', 2, 91, '#373339', -3.785, -7.47, 10.64, 3.91, 0.48)
  let Q = 409
  for (let t = 0; t < 114; t++)
    (I.fillStyle = '#b1b1b6'), t % 6 !== 5 && I.fillRect(39 + 8 * t, Q, 2 + ((t * 17) % 5), 76)
  B('', 3, 97, '#373339', -3.603, -11.74, -9.25, 2.37, 0.38)
  let i = new T.CanvasTexture(A)
  ;(i.anisotropy = 4), (i.colorSpace = T.SRGBColorSpace)
  let E = new T.Mesh(
    mergeGeometries(g, !1),
    new T.MeshBasicMaterial({ map: i, transparent: !0, opacity: 0.76, depthWrite: !1, toneMapped: !1 }),
  )
  ;(E.name = 'L21 / engraved serials'), C.add(E)
}
function quartzCover(C, A, I, g) {
  let B = new T.Mesh(
    new T.RingGeometry(1.76, 4.26, 64),
    new T.ShaderMaterial({
      uniforms: { pulse: A.uniforms.pulse, shift: A.uniforms.shift },
      transparent: !0,
      depthWrite: !1,
      blending: T.AdditiveBlending,
      vertexShader: `
      varying vec2 coord;
      void main(){
        coord=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 coord;
      uniform float pulse,shift;
      void main(){
        float r=length(coord);
        float x=coord.x+.53*coord.y+shift*.21;
        float gleam=exp(-6.*abs(x+1.47))+.36*exp(-2.*abs(x+2.17));
        float mask=1.-smoothstep(.41,1.31,abs(r-2.76));
        float core=.064+.073*pulse;
        vec3 c=vec3(.008,.207,.228)*mask+vec3(.12,.72,.78)*mask*gleam;
        c+=vec3(.62,.87,.94)*.23*exp(-16.*abs(r-3.28));
        gl_FragColor=vec4(c*(.95+.07*pulse),min(.86,core+mask*.74));
      }`,
    }),
  )
  B.position.set(-4.74, I, g), (B.rotation.y = -HALF), (B.name = 'Flywheel / quartz shield'), C.add(B)
}
// Optics and class-specific external parts. Join all parts to the base
// chassis batch, including knurling on the precision optic's adjustment rings.
function opticProfile(radius) {
  return Array.from(
    { length: 28 },
    (_, i) => new T.Vector2(Math.sin((i * PI) / 14) * radius, Math.cos((i * PI) / 14) * radius),
  )
}
function customHardware({ append, box, cyl, plate }, role) {
  const shroud = (color, z, r, length, segments = 20) => cyl(color, 0, -8.7, z, r, r, length, 'z', segments)
  const bezel = (color, z, r, depth, bore = 2.12, finish = 0.6) => {
    const shape = new T.Shape(opticProfile(r))
    shape.holes.push(new T.Path(opticProfile(bore).reverse()))
    append(new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), color, 0, 0, z, 0, 0, 0, finish)
  }
  if (role === 1) {
    shroud(graphite, -37.9, 1.91, 8.6)
    for (let i = 0; i < 5; i++) shroud(i === 0 ? accent : slate, -41.4 + 1.28 * i, 2.14, 0.46)
    box(graphite, 0, -5.46, -35.41, 2.45, 1.74, 6.5, 0.32)
    box(accent, 0, -4.71, -35.41, 1.42, 0.33, 4, 0.12)
    for (const sign of [-1, 1]) {
      plate(
        ink,
        [
          [4.4, -5.63],
          [6.6, -4.31],
          [8.4, -4.31],
          [6.9, -7.44],
          [5.1, -7.44],
        ],
        sign * 3.78,
        0.27,
        0.045,
      )
      for (let j = 0; j < 3; j++) box(accent, sign * 4.03, -5.87, 5.15 + j * 0.6, 0.21, 1.47, 0.22, 0, 0.4, 0.36)
      box(slate, sign * 2.58, -0.19, -0.58, 0.46, 3.34, 2.8, 0.2)
      box(accent, sign * 2.84, 0.11, -0.58, 0.1, 0.44, 1.43, 0, 0.58)
      cyl(steel, sign * 2.84, -0.55, -0.86, 0.23, 0.23, 0.14, 'x', 10)
    }
  } else if (role === 2) {
    shroud(slate, -51.8, 1.37, 10)
    shroud(ink, -60.9, 2.28, 15)
    for (let j = 0; j < 8; j++) shroud(j === 5 ? accent : slate, -67.4 + 1.73 * j, 2.36, 0.39)
    bezel(ink, -10.2, 2.85, 13.5)
    for (const z of [-10.35, -9.54, -8.75, -2.4, 0.78, 1.62, 2.5]) bezel(slate, z, 3.07, 0.45)
    bezel(steel, 3.1, 2.86, 0.22)
    bezel(graphite, 3.25, 2.7, 0.51)
    bezel(plasma, 3.77, 2.26, 0.09, 2.16, 1.45)
    for (let j = 0; j < 30; j++) {
      const a = (j * PI) / 15
      box(graphite, 3.07 * Math.cos(a), 3.07 * Math.sin(a), 1.9, 0.39, 0.23, 2.42, 0, 0.59, 0, 0, a)
    }
    for (const [y, r, h, c] of [
      [2.82, 1.42, 1.4, graphite],
      [3.57, 1.55, 0.42, steel],
      [3.98, 1.55, 0.6, ink],
      [4.36, 1.18, 0.3, accent],
    ])
      cyl(c, 0, y, -4, r, r, h, 'y', 16)
    for (const k of [-1, 1]) {
      cyl(graphite, 3.21 * k, 0, -4, 1.21, 1.16, 1.69, 'x', 16)
      cyl(steel, 4.13 * k, 0, -4, 1.12, 1.12, 0.19, 'x', 16)
      cyl(ink, 4.34 * k, 0, -4, 0.98, 0.98, 0.31, 'x', 16)
      box(graphite, k * 3.12, -8.72, -26.4, 1.15, 1.66, 13, 0.32, 0.5)
      cyl(slate, k * 3.61, -8.7, -20.5, 0.92, 0.92, 0.46, 'x', 12)
    }
  } else if (role === 3) {
    shroud(graphite, -48.23, 2.38, 14.14)
    for (let i = 0; i < 9; i++) shroud(i === 6 ? accent : steel, -54.71 + i * 1.49, 2.55, 0.47, 12)
    for (const k of [-1, 1]) {
      box(ink, k * 2.85, -0.05, -0.51, 0.89, 4.47, 4.39, 0.37)
      box(ceramic, k * 3.27, 0.28, -0.56, 0.39, 2.84, 3.35, 0.21)
      box(accent, k * 3.45, -0.37, -0.42, 0.17, 0.47, 1.63, 0, 0.45)
      plate(
        ceramic,
        [
          [-27, -4.8],
          [-15, -4.8],
          [-13, -6.6],
          [-24, -6.6],
        ],
        k * 3.15,
        0.47,
      )
      for (let i = 0; i < 6; i++) box(ink, k * 3.53, -5.78, -24.4 + i * 1.53, 0.61, 1.08, 0.69, 0.07, 0.39, 0.3)
    }
    box(ceramic, 0, 2.24, -0.61, 6.24, 0.81, 4.02, 0.26)
    box(ink, 0, 2.64, -0.42, 4.16, 0.39, 3.6, 0.16)
    for (let i = 0; i < 5; i++) {
      const z = -12.7 + i * 1.42
      cyl(0xc5944a, -3.91, -9.8, z, 0.58, 0.58, 3.81, 'y', 10)
      cyl(0xb9783e, -3.91, -7.35, z, 0.17, 0.56, 1.08, 'y', 10)
      cyl(steel, -3.91, -11.59, z, 0.65, 0.65, 0.35, 'y', 10)
    }
    box(ink, -4.19, -9.92, -9.86, 0.83, 1.41, 7.93, 0.24)
  } else if (role === 4) {
    shroud(slate, -42.4, 2.4, 14, 12)
    shroud(ink, -47.49, 2.71, 1.02, 12)
    for (const k of [-1, 1]) {
      cyl(graphite, k * 1.41, -11.32, -39.41, 1.24, 1.24, 16, 'z', 14)
      for (let j = 0; j < 4; j++) cyl(steel, k * 1.41, -11.32, -46.1 + j * 1.38, 1.31, 1.31, 0.44, 'z', 14)
    }
    bezel(graphite, -1.54, 2.53, 1.86, 1.93)
    bezel(ceramic, 0.32, 2.52, 0.41, 1.99)
    bezel(steel, 0.73, 2.2, 0.12, 1.88)
    bezel(0xffba62, 0.86, 1.985, 0.08, 1.86, 1.53)
    box(ink, -3.65, -7.93, -9.14, 1.04, 3.96, 10, 0.16)
    for (let j = 0; j < 5; j++) {
      const z = -12.62 + j * 1.79
      cyl(0xa64036, -4.49, -7.21, z, 0.79, 0.79, 5.64, 'y', 12)
      cyl(0xd49041, -4.49, -4.44, z, 0.83, 0.83, 1.22, 'y', 12)
      cyl(0xf2c678, -4.49, -3.88, z, 0.91, 0.91, 0.21, 'y', 12)
      cyl(steel, -4.49, -3.74, z, 0.31, 0.31, 0.11, 'y', 10)
    }
    box(ink, -5.08, -7.55, -9.11, 0.56, 2.32, 10, 0.23)
    for (let j = 0; j < 4; j++) box(slate, -5.43, -7.55, -12.03 + j * 1.79, 0.26, 1.49, 0.41, 0.05)
  } else if (role === 5) {
    // VK-47 Void Flatline: angular phase-shroud + cyan energy ribs
    shroud(ink, -41.5, 2.05, 12.2, 8)
    for (let j = 0; j < 6; j++) shroud(j % 2 ? plasma : accent, -46.2 + j * 1.55, 2.24, 0.36, 8)
    for (const k of [-1, 1]) {
      box(ceramic, k * 2.75, -7.8, -28.5, 0.75, 2.8, 14.5, 0.18)
      box(plasma, k * 3.18, -7.8, -28.5, 0.14, 0.52, 11.8, 0.03, 1.65)
    }
  } else if (role === 6) {
    // R-99 Vector SMG: compact finned compensator & twin aero stabilizers
    shroud(graphite, -36.8, 1.85, 8.2)
    for (let i = 0; i < 6; i++) shroud(i === 0 ? plasma : accent, -40.8 + 1.15 * i, 2.12, 0.38)
    for (const sign of [-1, 1]) {
      box(ceramic, sign * 2.62, -0.15, -0.58, 0.48, 3.2, 3.1, 0.18)
      box(plasma, sign * 2.9, 0.12, -0.58, 0.12, 0.48, 1.9, 0, 1.55)
    }
  } else if (role === 7) {
    // VOLT Energy SMG: glowing twin plasma induction rails & floating arc rings
    shroud(ceramic, -40.4, 1.92, 11.4, 16)
    for (let j = 0; j < 7; j++) shroud(plasma, -45.6 + j * 1.48, 2.28, 0.32, 16)
    for (const k of [-1, 1]) {
      box(ceramic, k * 2.8, -8.2, -31.0, 0.82, 2.2, 15.2, 0.2)
      box(plasma, k * 3.25, -8.2, -31.0, 0.18, 0.68, 13.4, 0.04, 1.85)
    }
    bezel(plasma, 0.82, 2.12, 0.1, 1.95, 1.7)
  } else if (role === 8) {
    // WING-6 Heavy Hand-Cannon: revolving 6-chamber cylinder & heavy slab barrel
    cyl(steel, 0, -8.2, -19.5, 3.35, 3.35, 7.6, 'z', 18)
    cyl(accent, 0, -8.2, -19.5, 3.45, 3.45, 0.9, 'z', 18)
    box(ceramic, 0, -5.8, -32.2, 2.6, 2.4, 13.8, 0.24)
    for (const k of [-1, 1]) box(accent, k * 1.38, -5.8, -32.5, 0.16, 0.55, 11.2, 0.04, 1.35)
    bezel(accent, 0.72, 2.08, 0.1, 1.88, 1.55)
  } else if (role === 9) {
    // DEV-5 Turbo Heavy Machine Gun: tri-coil turbocharger shroud & crimson heat vents
    shroud(graphite, -48.6, 2.48, 15.2, 12)
    for (let i = 0; i < 9; i++) shroud(i % 2 ? accent : steel, -55.2 + i * 1.52, 2.68, 0.48, 12)
    for (const k of [-1, 1]) {
      box(ceramic, k * 3.1, -7.2, -25.4, 0.95, 3.6, 16.4, 0.22)
      for (let i = 0; i < 5; i++) box(accent, k * 3.62, -7.2, -31.2 + i * 2.6, 0.18, 1.4, 1.2, 0.04, 1.65)
    }
  }
}
function buildRifle(parent, material, role) {
  let {
    append: append,
    box: box,
    cyl: cyl,
    ring: ring,
    plate: plate,
    finish: seal,
  } = assembly(parent, material, 'L21 / shroud, chassis & sight')
  if (role !== 1 && role !== 6 && role !== 8) {
    cyl(ink, 0, -8.7, -39, 1.48, 1.48, 15, 'z', 18)
    for (let [D, k, y, w] of [
      [-46.5, 1.88, 2.6, graphite],
      [-47.91, 1.7, 0.25, steel],
      [-44.95, 1.55, 0.42, alloy],
      [-44.15, 1.7, 0.62, slate],
      [-41.85, 1.92, 3, ink],
      [-39.8, 2.01, 0.86, steel],
      [-37, 2.15, 4.6, slate],
    ])
      cyl(w, 0, -8.7, D, k, k, y, 'z', 12)
    for (let D = 0; D < 5; D++) box(ink, 0, -6.96, -38.7 + D * 0.6, 2.6, 0.8, 0.4, 0.1)
  }
  box(graphite, 0, -8.55, -23.6, 4.86, 6.17, 22, 0.65),
    box(ink, 0, -10.46, -24, 4.95, 2.54, 17, 0.23),
    box(ink, 0, -5.35, -23, 3.74, 0.67, 21, 0.1),
    box(slate, 0, -4.88, -22, 3.3, 0.34, 21.2, 0.06)
  for (let D = 0; D < 17; D++) box(graphite, 0, -4.55, -29.95 + D * 1.08, 3.6, 0.56, 0.69, 0.088)
  box(ink, 0, -4.5, -32.5, 2.88, 1.73, 1.82, 0.22)
  for (let D of [-1, 1])
    box(slate, D * 1.08, -3.77, -32.53, 0.63, 1.42, 1.46, 0.126, 0.63, 0, 0, D * 0.09),
      box(ink, D * 0.82, -3.08, -32.52, 0.69, 0.58, 1.58, 0.095, 0.36, 0, 0, D * 0.46)
  box(steel, 0, -2.93, -32.55, 1.44, 0.38, 1.38, 0.092)
  if (role !== 1 && role !== 6 && role !== 8) {
    box(slate, 0, -6.75, -39.82, 2.44, 1.08, 9.28, 0.28, 0.54),
      box(ink, 0, -6.1, -40.37, 1.42, 0.22, 6.93, 0.09, 0.19),
      box(8950682, -1.92, -8.23, -42.06, 0.29, 1.18, 5.44, 0.11, 0.72),
      box(ink, -2.11, -8.24, -42.06, 0.14, 0.94, 5.08, 0.06, 0.29),
      box(plasma, -2.15, -8.24, -42.14, 0.06, 0.24, 3.9, 0.01, 1.48)
  }
  for (let D of [-1, 1]) {
    box(graphite, D * 2.44, -8.58, -22, 0.34, 3.73, 17, 0.12, 0.32),
      box(ink, D * 2.68, -8.62, -22, 0.17, 1.33, 16, 0.03),
      box(slate, D * 2.64, -7.18, -22, 0.27, 1.06, 16, 0.08),
      box(slate, D * 2.68, -10.22, -22, 0.18, 1.36, 16, 0.09)
    let k = (y, w, l = 3.1) => {
      cyl(ink, D * l, y, w, 0.27, 0.27, 0.08, 'x', 12),
        cyl(steel, D * (l + 0.035), y, w, 0.19, 0.19, 0.078, 'x', 9),
        cyl(rubber, D * (l + 0.075), y, w, 0.116, 0.116, 0.015, 'x', 6)
    }
    plate(
      ceramic,
      [
        [-34, -5.3],
        [-32.6, -4.94],
        [-24.4, -4.94],
        [-26.02, -9.66],
        [-32.83, -9.66],
      ],
      D * 2.84,
      0.56,
    ),
      plate(
        ink,
        [
          [-32.9, -6.1],
          [-26.13, -6.1],
          [-27, -8.89],
          [-32, -8.89],
        ],
        D * 3.14,
        0.07,
        0.04,
      )
    for (let y = 0; y < 3; y++) box(slate, D * 3.2, -7.5, -30.95 + y * 1.47, 0.13, 2.8, 0.6, 0.03, 0.5, 0.22)
    k(-5.52, -32.4, 3.24),
      k(-9.05, -26.62, 3.24),
      plate(
        slate,
        [
          [-23.9, -5.18],
          [-14.76, -5.18],
          [-13.38, -6.1],
          [-13.38, -9.11],
          [-15.27, -9.97],
          [-16.15, -6.48],
          [-24.4, -6.48],
        ],
        D * 2.71,
        0.7,
      ),
      box(steel, D * 2.89, -10.9, -16.06, 0.85, 1.93, 1.53, 0.15),
      k(-5.97, -15.58, 3.16)
  }
  box(ceramic, 0, -5.28, -29.7, 5.8, 0.69, 9.24, 0.16),
    box(graphite, 0, -8.48, -1.23, 5.91, 7.27, 28.5, 0.57),
    box(ink, 0, -8.21, -0.87, 6.01, 4.87, 28, 0.35),
    box(slate, 0, -6.04, -2.36, 6.25, 2.48, 25.9, 0.39),
    box(ink, 0, -4.67, -1.7, 4.57, 0.5, 25.66, 0.19)
  for (let D = 0; D < 8; D++) box(slate, 0, -4.28, -12.66 + D * 1.29, 4.12, 0.6, 0.77, 0.16)
  box(graphite, 0, -8.71, 18.13, 5.1, 6.67, 15.27, 0.55, 0.24),
    box(ink, 0, -10.18, 18, 5.14, 1.66, 16, 0.29, 0.26),
    box(ink, 0, -8.75, 25.73, 5.32, 6.89, 1.37, 0.47, 0.13),
    box(accent, 0, -8.02, 24.83, 5.16, 5.65, 0.32, 0.16, 0.2),
    box(ink, 0, -5.23, 16.28, 4.7, 0.65, 7.44, 0.23, 0.21),
    box(slate, 0, -4.97, 16.58, 4.32, 0.47, 6.1, 0.14, 0.38),
    box(graphite, 0, -4.69, 16.33, 2.47, 0.14, 4.61, 0.06)
  for (let D = 0; D < 5; D++) box(slate, 0, -4.57, 14.83 + D * 0.76, 2.12, 0.13, 0.21, 0.05, 0.37)
  for (let D of [6.8, 10.35, 14.5]) box(slate, 0, -5.01, D, 3.66, 0.69, 2.3, 0.21)
  box(ink, 0, -14.25, 8.4, 3.34, 10.5, 4.89, 0.58, 0.06, -0.28),
    box(graphite, 0, -14.03, 2.62, 1.66, 3.94, 0.61, 0.19, 0.13),
    box(graphite, 0, -15.69, 4.71, 1.66, 0.71, 4.96, 0.21, 0.21),
    box(ink, 0, -10.8, -7.55, 5.62, 4.25, 9.96, 0.35)
  for (let D of [-1, 1]) {
    plate(
      slate,
      [
        [-15, -8.9],
        [-3.47, -8.9],
        [-2.16, -11.8],
        [3.3, -11.8],
        [5.17, -13.1],
        [-7.62, -13.1],
        [-8.42, -12.24],
        [-14.21, -12.24],
      ],
      D * 2.89,
      0.73,
    ),
      box(ink, D * 3.32, -10.09, -8.73, 0.13, 1.31, 6.12, 0.05)
    for (let k = 0; k < 3; k++) box(alloy, D * 3.4, -10.13, -10.56 + k * 1.12, 0.07, 0.82, 0.5, 0.02, 0.48, 0.39)
    if (
      (plate(
        slate,
        [
          [-14, -4.9],
          [-1, -4.9],
          [-2.78, -7.1],
          [-11.9, -7.1],
          [-12.9, -6.82],
          [-14, -6.82],
        ],
        D * 3.05,
        0.37,
      ),
      box(ink, D * 3.17, -7.95, -8.14, 0.22, 1.36, 8.28, 0.12),
      box(graphite, D * 3.25, -11, -3.82, 0.44, 5.12, 1.33, 0.19),
      plate(
        ink,
        [
          [-11.93, -4.83],
          [-5.64, -4.83],
          [-5.06, -5.48],
          [-4.33, -5.48],
          [-3.64, -6.66],
          [-10.97, -6.66],
        ],
        D * 3.29,
        0.145,
        0.053,
        0.28,
      ),
      plate(
        5460313,
        [
          [-11.97, -4.87],
          [-5.74, -4.87],
          [-5.13, -5.56],
          [-4.54, -5.56],
          [-4.26, -6.03],
          [-4.55, -6.47],
          [-10.84, -6.47],
        ],
        D * 3.44,
        0.15,
        0.055,
        0.64,
      ),
      box(graphite, D * 3.2, -8.64, -13.62, 0.52, 3.97, 1.67, 0.15, 0.39, 0.08),
      box(ink, D * 3.39, -8.69, -13.62, 0.24, 2.79, 0.98, 0.074, 0.31, 0.08),
      box(steel, D * 3.52, -8.74, -13.62, 0.17, 1.97, 0.53, 0.08, 0.67, 0.08),
      plate(
        7367273,
        [
          [-12.65, -11.2],
          [-6.2, -11.2],
          [-5.27, -12.96],
          [-3.65, -12.96],
          [-3.65, -13.82],
          [-6.05, -13.82],
          [-7.09, -12.31],
          [-12.53, -12.31],
        ],
        D * 3.23,
        0.34,
        0.073,
        0.51,
      ),
      box(3355186, D * 3.51, -11.73, -9.25, 0.16, 0.56, 2.82, 0.084, 0.26),
      plate(
        ceramic,
        [
          [4.2, -4.97],
          [5.28, -4.16],
          [12.91, -4.16],
          [14.6, -5.94],
          [14.6, -7.48],
          [13.28, -8.16],
          [7.46, -8.16],
          [6.26, -5.9],
          [4.2, -5.9],
        ],
        D * 3.14,
        0.9,
        0.175,
        0.3,
      ),
      D === -1)
    ) {
      box(ceramic, 0, -4.57, 9.12, 6.48, 1.08, 7.72, 0.21, 0.36),
        box(ink, 0, -4.09, 9.33, 2.84, 0.51, 8.61, 0.15, 0.32),
        box(slate, 0, -3.84, 9.4, 2.43, 0.44, 6.93, 0.2, 0.4),
        box(ink, 0, -3.59, 9.32, 1.87, 0.1, 4.77, 0.08, 0.1)
      for (let k = 0; k < 3; k++) box(graphite, 0, -3.51, 8.1 + k * 1.19, 1.65, 0.23, 0.61, 0.09)
    }
    plate(
      ink,
      [
        [14.26, -6.11],
        [15.42, -5.88],
        [18.5, -5.88],
        [19.54, -6.95],
        [19.54, -9],
        [14.15, -9],
      ],
      D * 2.56,
      0.2,
      0.09,
      0.3,
    ),
      plate(
        slate,
        [
          [15.02, -6.48],
          [15.56, -6.27],
          [18.52, -6.27],
          [19.69, -7.38],
          [19.69, -8.76],
          [14.62, -8.76],
        ],
        D * 2.69,
        0.21,
        0.077,
        0.5,
      )
    for (let k = 0; k < 3; k++)
      box(ink, D * 2.91, -7.56, 15.95 + k * 1.06, 0.21, 1.57, 0.53, 0.024, 0.12, 0.26),
        box(graphite, D * 3.04, -7.65, 15.91 + k * 1.06, 0.07, 1.27, 0.31, 0.02, 0.23, 0.26)
    plate(
      graphite,
      [
        [7.31, -8.88],
        [13.72, -8.88],
        [14.69, -7.96],
        [14.69, -9.38],
        [13.94, -10.84],
        [7.76, -10.84],
      ],
      D * 2.99,
      0.22,
      0.11,
      0.35,
    ),
      plate(
        graphite,
        [
          [8.32, -6.56],
          [9.73, -5.1],
          [10.88, -5.1],
          [10.09, -6.12],
        ],
        D * 3.8,
        0.04,
        0,
        0.11,
      ),
      plate(
        accent,
        [
          [10.09, -6.12],
          [11.92, -6.12],
          [10.86, -7.17],
        ],
        D * 3.8,
        0.04,
        0,
        0.11,
      ),
      box(slate, D * 3.14, -9.84, 9.1, 0.75, 1.36, 7.32, 0.16),
      box(ink, D * 3.42, -9.79, 9.39, 0.53, 1.23, 5.67, 0.21),
      box(alloy, D * 3.58, -9.76, 9.39, 0.57, 0.85, 4.93, 0.15, 0.78)
    for (let k of [7.41, 11.31]) box(steel, D * 3.72, -9.76, k, 0.61, 1.36, 0.65, 0.14, 0.49)
    box(accent, D * 3.52, -9.81, 12.28, 0.78, 1.88, 0.77, 0.17)
    for (let [k, y, w] of [
      [-5.68, 5.01, 3.75],
      [-5.06, 12.47, 3.75],
      [-7.51, 13.44, 3.75],
      [-11.26, -13.15, 3.35],
      [-5.67, -12, 3.33],
    ])
      cyl(ink, D * w, k, y, 0.188, 0.188, 0.1, 'x', 10),
        cyl(steel, D * (w + 0.05), k, y, 0.144, 0.144, 0.05, 'x', 10),
        cyl(graphite, D * (w + 0.08), k, y, 0.084, 0.084, 0.05, 'x', 6)
  }
  let t = -9.19,
    o = 2.75
  cyl(ink, -3.09, t, o, 4.7, 4.7, 1.63, 'x', 36),
    cyl(slate, -3.9, t, o, 4.23, 4.69, 0.55, 'x', 36),
    ring(steel, -4.07, t, o, 4.36, 0.078),
    cyl(rubber, -4.23, t, o, 4.02, 4.12, 0.15, 'x', 36),
    ring(graphite, -4.29, t, o, 3.8, 0.22),
    cyl(23659, -4.33, t, o, 3.59, 3.64, 0.24, 'x', 48, 0.5),
    ring(plasma, -4.51, t, o, 3.44, 0.06, 1.5),
    cyl(ink, -4.65, t, o, 1.88, 2.24, 0.78, 'x', 32),
    cyl(steel, -5.13, t, o, 1.71, 1.95, 0.5, 'x', 24),
    cyl(graphite, -5.56, t, o, 1.51, 1.72, 0.46, 'x', 24),
    ring(accent, -5.79, t, o, 1.11, 0.094, 0.65),
    cyl(rubber, -5.83, t, o, 0.9, 0.93, 0.11, 'x', 24),
    cyl(slate, -5.92, t, o, 0.65, 0.65, 0.1, 'x', 8),
    cyl(ink, -5.98, t, o, 0.3, 0.3, 0.06, 'x', 6),
    ring(2367259, -5.46, t, o, 1.73, 0.084, 0.29),
    ring(alloy, -5.8, t, o, 1.46, 0.052, 0.79),
    ring(4276805, -4.41, t, o, 2.19, 0.064, 0.57),
    ring(11184030, -4.28, t, o, 4.1, 0.061, 0.85)
  for (let D = 0; D < 8; D++) {
    let k = ((D + 0.5) * PI) / 4,
      y = t + 4.16 * Math.cos(k),
      w = o + 4.16 * Math.sin(k)
    box(1448995, -4.365, y, w, 0.14, 0.39, 0.54, 0.042, 0.34, k),
      cyl(ink, -4.5, y, w, 0.135, 0.135, 0.17, 'x', 8, 0.26)
  }
  box(graphite, 0, -4.09, 0.03, 4.83, 1.04, 8.95, 0.21),
    box(graphite, 0, -2.18, -0.31, 4.62, 1.11, 3.73, 0.19, 0.51),
    box(ink, 0, -2.26, -0.6, 4.92, 1.24, 2.66, 0.17, 0.26)
  for (let D of [-1, 1])
    box(slate, 2.3 * D, -1.92, -0.58, 0.55, 1.87, 1.62, 0.19, 0.37, 0, 0, 0.092 * D),
      box(accent, 2.6 * D, -2.52, -0.68, 0.13, 0.42, 1.42, 0.04, 0.21)
  box(slate, 0, -3.29, 0.31, 5.09, 1.22, 8.34, 0.27),
    box(ink, 0, -2.62, 2.47, 4.84, 0.67, 4.26, 0.25),
    box(graphite, 0, -2.46, 2.75, 4.21, 0.62, 3.31, 0.22),
    box(2630698, 0, -3.17, 4.43, 4.92, 1.22, 0.73, 0.19, 0.37),
    box(1052952, 0, -3.22, 4.79, 4.43, 0.77, 0.14, 0.071, 0.23),
    box(4604746, 0, -3.22, 4.86, 2.97, 0.61, 0.083, 0.058, 0.52)
  for (let D of [-1, 1])
    box(accent, D * 2.53, -3.18, -0.41, 0.28, 0.39, 3.66, 0.09),
      box(ink, D * 2.59, -1.03, -0.86, 0.21, 0.58, 0.93, 0.074),
      cyl(slate, D * 2.61, -0.55, -0.86, 0.23, 0.23, 0.13, 'x', 14),
      cyl(ink, D * 2.68, -0.55, -0.86, 0.14, 0.14, 0.05, 'x', 6),
      cyl(ink, D * 2.56, -3.2, 3.18, 0.86, 0.86, 0.62, 'x', 10),
      cyl(accent, D * 2.91, -3.2, 3.18, 0.62, 0.62, 0.21, 'x', 10),
      cyl(graphite, D * 3.02, -3.2, 3.18, 0.42, 0.42, 0.16, 'x', 8),
      box(plasma, D * 1.89, -3.19, 4.87, 0.34, 0.146, 0.12, 0.03, 1.5),
      cyl(ink, D * 2.15, -0.69, 0.145, 0.164, 0.164, 0.09, 'z', 12, 0.24),
      cyl(steel, D * 2.15, -0.69, 0.176, 0.117, 0.117, 0.059, 'z', 8, 0.63),
      cyl(ink, D * 2.15, -0.69, 0.213, 0.069, 0.069, 0.03, 'z', 6, 0.1),
      box(ink, D * 2.15, -1.47, 0.11, 0.36, 0.41, 0.46, 0.067, 0.31),
      box(accent, D * 2.15, -1.48, 0.34, 0.18, 0.22, 0.05, 0.01, 0.4)
  function e(D, k, y) {
    return [
      [-D + y, k],
      [D - y, k],
      [D, k - y],
      [D, -k + y],
      [D - y, -k],
      [-D + y, -k],
      [-D, -k + y],
      [-D, k - y],
    ].map((w) => new T.Vector2(...w))
  }
  function s(D, k, y, w, l, U, J) {
    let f = new T.Shape(k)
    f.holes.push(new T.Path(y.reverse())),
      append(
        new T.ExtrudeGeometry(f, {
          depth: l,
          bevelEnabled: J > 0,
          bevelThickness: J,
          bevelSize: J,
          bevelSegments: 2,
        }),
        D,
        0,
        0,
        w,
        0,
        0,
        0,
        U,
      )
  }
  customHardware({ append: append, box: box, cyl: cyl, ring: ring, plate: plate }, role)
  if (role !== 2 && role !== 4) {
    s(4801094, e(2.48, 1.94, 0.57), e(2.08, 1.61, 0.52), -1.63, 1.44, 0.83, 0.09),
      s(2894124, e(2.41, 1.92, 0.58), e(1.91, 1.41, 0.47), -0.72, 0.77, 0.57, 0.05),
      s(slate, e(2.43, 1.94, 0.58), e(2.36, 1.85, 0.54), 0.118, 0.027, 0.77, 0.01),
      s(6944252, e(1.93, 1.43, 0.45), e(1.86, 1.36, 0.42), 0.128, 0.028, 1.5, 0)
  }
  let n = new T.Mesh(
    new T.ShapeGeometry(
      new T.Shape(role === 2 || role === 4 ? opticProfile(role === 2 ? 2.16 : 1.86) : e(1.89, 1.39, 0.44)),
    ),
    new T.ShaderMaterial({
      transparent: !0,
      depthWrite: !1,
      uniforms: { shift: material.uniforms.shift, dotAlpha: material.uniforms.dotAlpha },
      vertexShader: `
      varying vec2 coord;
      void main(){
        coord=position.xy/vec2(1.89,1.39);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 coord;
      uniform float shift,dotAlpha;
      void main(){
        float edge=smoothstep(.56,1.18,length(coord));
        float x=coord.x-.45*coord.y+.117*shift;
        float strip=.12*exp(-9.*abs(x+.95))+.33*exp(-29.*abs(x+1.09));
        float horizon=.24*exp(-78.*abs(coord.y-.745-.025*shift));
        vec4 glass=vec4(.05+strip*2.+horizon,.73,1.,.031+.18*edge+strip+horizon);
        float d=length(coord*vec2(1.89,1.39));
        float core=1.-smoothstep(.036,.070,d);
        float glow=.84*exp(-15.*d);
        vec3 dotColor=mix(vec3(1.,.035,.017),vec3(1.,.95,.78),core);
        float mask=clamp(glow+1.-smoothstep(.085,.14,d),0.,1.)*dotAlpha;
        gl_FragColor=vec4(mix(glass.rgb,dotColor,min(1.,mask*2.7)),max(glass.a,mask));
      }`,
    }),
  )
  parent.add(n), seal(), serialPlates(parent), quartzCover(parent, material, t, o)
  let a = assembly(parent, material, 'Induction turbine')
  for (let D = 0; D < 24; D++) {
    let k = (D * Math.PI) / 12
    a.box(
      D % 4 === 0 ? 9437183 : plasma,
      0,
      Math.cos(k) * 2.83,
      Math.sin(k) * 2.83,
      0.16,
      1.28,
      0.32,
      0,
      1.5,
      k + 0.24,
    )
  }
  let h = a.finish()
  h.position.set(-4.54, t, o)
  let S = assembly(parent, material, 'Side bolt')
  S.box(ink, 0, 0, 0, 0.62, 0.99, 5.53, 0.14), S.box(accent, -0.39, 0.02, 0, 0.45, 0.61, 4.1, 0.1, 0.22)
  let r = S.finish()
  return r.position.set(-3.55, -7.72, -9.27), { rotor: h, bolt: r }
}
function supportHand(parent, material) {
  let { box: box, oval: oval, append: append, finish: seal } = assembly(parent, material, 'Support / grip'),
    i = 3552829,
    E = 1908779
  function finger(o, e, s) {
    let n = new T.CatmullRomCurve3(o.map((a) => vec(...a)))
    append(new T.TubeGeometry(n, 8, e, 8, !1), s, 0, 0, 0, 0, 0, 0, -1), oval(s, ...o[o.length - 1], e * 0.97, e, e)
  }
  oval(ink, -2.13, -1.24, 1.27, 3.97, 2.25, 4.76, 0.32, 0.01, 0.18),
    oval(graphite, -3.83, -0.61, 0.82, 2.41, 2.52, 4.56, 0.4, -0.06, 0.34),
    oval(i, -4.51, -0.49, 1.16, 1.79, 2.48, 4.31, 0.53, -0.082, 0.58),
    oval(E, -5.27, -0.54, 2.73, 1.76, 2.51, 2.58, 0.51, -0.11, 0.55),
    oval(graphite, -5.54, -0.63, 2.71, 1.68, 2.31, 2.52, 0.49, -0.17, 0.47),
    finger(
      [
        [-4.31, 0.74, 0.12],
        [-4.19, 2.18, -0.45],
        [-4.46, 3.53, -2],
        [-4.13, 4.24, -3.76],
      ],
      1.27,
      E,
    ),
    oval(i, -4.37, 3.26, -2.04, 1.36, 1.24, 2.54, 0.58, -0.05),
    oval(graphite, -4.35, 3.81, -3.22, 1.22, 1.21, 1.58, 0.52, 0.01)
  for (let o = 0; o < 3; o++) {
    let e = -2.27 + o * 0.27,
      s = 3.24 - 0.166 * o
    append(new T.TorusGeometry(1.286, 0.065, 4, 12), o === 1 ? 7234397 : ink, -4.36, s, e, 0.586, 0, 0, -1)
  }
  append(
    new T.TubeGeometry(
      new T.CatmullRomCurve3([
        vec(-4.9, 4.51, -3.95),
        vec(-5.49, 3.74, -2.91),
        vec(-5.65, 3.4, -2.23),
        vec(-5.41, 2.63, -0.96),
        vec(-5.24, 2.15, -0.28),
      ]),
      13,
      0.052,
      6,
    ),
    7694679,
    0,
    0,
    0,
    0,
    0,
    0,
    -1,
  ),
    box(2369072, -5.85, 1.03, 1.87, 0.84, 2.19, 3.37, 0.29, -1, 0.52, -0.13, 0.25),
    box(slate, -6.14, 0.98, 1.7, 0.48, 1.74, 2.86, 0.21, 0.18, 0.53, -0.16, 0.28),
    box(ink, -6.33, 0.95, 1.62, 0.32, 1.17, 2.43, 0.15, -1, 0.53, -0.17, 0.28),
    box(ink, -5.88, 0.52, 0.76, 0.47, 2.06, 3.94, 0.23, -1, 0.4, -0.15, 0.27),
    box(slate, -6.09, 0.61, 0.85, 0.26, 1.33, 2.97, 0.12, 0.32, 0.4, -0.15, 0.27)
  for (let o = 0; o < 4; o++) {
    let e = -3.45 + 2.05 * o
    finger(
      [
        [-2.62, -0.94, e],
        [0.6, -0.8, e],
        [2.98, -0.4, e],
        [4.02, 0.97, e],
        [3.79, 2.85 - 0.46 * o, e - 0.2],
      ],
      1.022,
      i,
    ),
      oval(graphite, 3.21, -0.22, e, 1.39, 1.12, 1.075, 0.04, 0, -0.51),
      oval(ink, 0.2, -1.93, e, 1.6, 0.49, 0.87, 0, 0, 0.07)
  }
  return seal()
}
function triggerHand(parent, material) {
  let { oval: oval, box: box, append: append, finish: seal } = assembly(parent, material, 'Trigger / grip')
  oval(graphite, 3.26, -15.24, 11.07, 3.17, 4.94, 3.47, -0.44, 0.33),
    oval(ink, 0.85, -14.88, 12.58, 3.17, 3.34, 2.34, -0.5),
    oval(graphite, -2.12, -13.31, 11.23, 1.49, 1.6, 3.63, -0.18, 0.18),
    oval(3421499, -3.05, -13.42, 9.57, 1.45, 1.48, 2.53, 0.14, 0.08),
    oval(ink, -3.19, -13.21, 7.39, 1.24, 1.14, 1.32)
  for (let i = 0; i < 3; i++)
    append(
      new T.TorusGeometry(1.39, 0.078, 4, 20),
      i === 1 ? 6707536 : 1974056,
      -3.09,
      -13.38,
      8.42 + i * 0.225,
      0.15,
      0.126,
      0,
      -1,
    )
  for (let i = 0; i < 2; i++)
    append(
      new T.TorusGeometry(1.56, 0.099, 4, 22),
      i ? ink : 4341833,
      -2.29,
      -13.33,
      10.67 + i * 0.171,
      -0.04,
      0.21,
      0,
      -1,
    )
  append(
    new T.TubeGeometry(
      new T.CatmullRomCurve3([
        vec(-3.53, -12.31, 7.41),
        vec(-4.04, -12.38, 8.71),
        vec(-4.18, -12.45, 9.49),
        vec(-4.06, -12.61, 10.34),
        vec(-3.57, -12.65, 11.76),
      ]),
      20,
      0.04,
      5,
    ),
    5655876,
    0,
    0,
    0,
    0,
    0,
    0,
    -1,
  ),
    box(ink, 3.35, -15.18, 13.02, 4.61, 5.21, 1.37, 0.57, -1, -0.51, 0.28),
    box(slate, 3.32, -15.18, 13.29, 3.94, 3.51, 1.21, 0.41, 0.2, -0.54, 0.28)
  for (let i = 0; i < 4; i++) {
    let E = -13.56 - i * 1.9,
      t = (i === 0 ? 4.55 : 5.85) + i * 0.56,
      o = new T.CatmullRomCurve3([
        vec(-2.53, E, t + 1.99),
        vec(-2.2, E, t + 0.72),
        vec(-1.14, E, t - 0.02),
        vec(0.72, E - 0.14, t),
        vec(2.1, E + 0.06, t + 0.62),
        vec(2.53, E + 0.19, t + 2.73),
      ])
    append(new T.TubeGeometry(o, 9, 1.06, 8), graphite, 0, 0, 0, 0, 0, 0, -1),
      oval(3750211, -2.29, E, t + 2.01, 1.15, 1.04, 1.81, 0.06, 0.09, 0.1),
      append(new T.TorusGeometry(1.095, 0.081, 4, 16), 1644834, -2.33, E - 0.03, t + 1.64, -0.02, -0.02, 0.09, -1),
      box(2368810, -3.35, E, t + 2.13, 0.35, 1.28, 1.44, 0.15, -1, 0.07, 0.03, 0.02),
      oval(ink, -1.53, E, t + 0.21, 1.21, 1.06, 1.19),
      oval(graphite, 2.67, E + 0.23, t + 2.47, 1.63, 1.17, 2.08)
  }
  return seal()
}
function sleeve(parent, material) {
  let { cyl: cyl, box: box, append: append, finish: seal } = assembly(parent, material, 'Wrist / jacket')
  cyl(ink, 0, 0.92, 0, 3.47, 3.14, 4.55, 'y', 22, -1), cyl(3487040, 0, 3, 0, 3.73, 3.54, 3.32, 'y', 28, -1)
  for (let s of [1.36, 4.52]) cyl(ink, 0, s, 0, 3.85, 3.85, 0.49, 'y', 28, -1)
  box(ink, 1.52, 2.85, 3.12, 3.77, 3.32, 0.89, 0.31, 0.3, 0, 0.43),
    box(slate, 1.777, 2.85, 3.61, 3.42, 2.86, 0.48, 0.22, 0.49, 0, 0.43),
    box(ink, 1.88, 2.85, 3.84, 2.97, 2.42, 0.24, 0.12, 0.14, 0, 0.43)
  for (let s = -1; s <= 1; s++)
    box(
      s === 1 ? accent : plasma,
      1.958 + s * 0.62,
      2.85,
      4.014 - s * 0.282,
      0.41,
      1.14,
      0.16,
      0.052,
      1.5,
      0,
      0.43,
      0.24,
    )
  for (let s of [-1, 1])
    cyl(ink, -1.72, 2.85 + s * 1.11, 3.37, 0.24, 0.25, 0.54, 'z', 10, 0.39),
      cyl(steel, -1.72, 2.85 + s * 1.11, 3.66, 0.13, 0.14, 0.068, 'z', 6, 0.66)
  cyl(10172951, 0, 5.89, 0, 4.69, 3.96, 2.24, 'y', 24, -1),
    cyl(15623710, 0, 7.13, 0, 4.71, 4.48, 2.67, 'y', 24, -1),
    cyl(9056788, 0, 8.48, 0, 4.76, 4.68, 0.32, 'y', 24, -1)
  let i = new T.CylinderGeometry(6.43, 4.61, 23.85, 30, 48, !0),
    E = i.attributes.position
  function t(s, n) {
    let a = 4.61 + ((s + 11.925) * 1.82) / 23.85,
      h = 1 - ease(3, 11, Math.abs(s)),
      S = Math.sin(1.39 * s + 2.53 * Math.cos(n - 0.5) + Math.sin(n * 4 + s * 0.54)) + Math.cos(s * 0.64 + n * 2),
      r = 0.29 + 0.71 * ease(0.02, 0.48, Math.abs(n + 0.355))
    return (
      (a +=
        ease(-11.95, -8.62, s) *
        (0.43 + r * (0.457 * S + 0.163 * Math.sin(12 * n + h) + 0.062 * Math.cos(22 * n + s)))),
      a + 0.081 * Math.sin(27 * n + 0.13 * s) * Math.exp(-Math.abs(s + 11.8) * 0.29)
    )
  }
  for (let s = 0; s < E.count; s++) {
    let n = E.getX(s),
      a = E.getY(s),
      h = E.getZ(s),
      S = Math.atan2(n, h),
      r = t(a, S)
    E.setXYZ(s, Math.sin(S) * r, a, Math.cos(S) * r)
  }
  i.computeVertexNormals()
  let o = i.attributes.normal
  for (let s = 0; s < o.count; s += 31) {
    let n = vec()
      .fromBufferAttribute(o, s)
      .add(vec().fromBufferAttribute(o, s + 30))
      .normalize()
    o.setXYZ(s, n.x, n.y, n.z), o.setXYZ(s + 30, n.x, n.y, n.z)
  }
  append(i, 14704927, 0, 20.3, 0, 0, 0, 0, -1)
  let e = []
  for (let s = 0; s < 48; s++) {
    let n = 7.89 + s * 0.32,
      a = t(n - 20.3, -0.355) + 0.047,
      h = -0.3476 * a,
      S = 0.9376 * a
    e.push(vec(h, n, S)),
      s < 45 &&
        (box(ink, h + 0.068, n, S - 0.141, 0.93, 0.45, 0.64, 0, -1, 0.077, -0.355, 0.042),
        box(
          s % 2 ? steel : slate,
          h - 0.16 + (s % 2) * 0.17,
          n,
          S + 0.206,
          0.36,
          0.17,
          0.158,
          0,
          0.36,
          0.089,
          -0.355,
          0.052,
        ))
  }
  for (let s of [-1, 1]) {
    let n = e.map((a) => a.clone().add(vec(s * 0.491, 0, 0.084 + s * 0.19)))
    append(new T.TubeGeometry(new T.CatmullRomCurve3(n), 44, 0.131, 6), 10174741, 0, 0, 0, 0, 0, 0, -1)
    for (let a = 2; a < 34; a++)
      box(15048019, n[a].x - 0.043, n[a].y, n[a].z + 0.129, 0.057, 0.143, 0.076, 0, -1, 0.129, -0.33, 0.081)
  }
  return (
    box(ink, -1.59, 8.15, 4.92, 1.16, 1.39, 0.44, 0.126, 0.45, 0.119, -0.32, 0.061),
    box(alloy, -1.755, 8.62, 5.22, 0.57, 1.52, 0.28, 0.129, 0.64, 0.18, -0.32, 0.061),
    box(ink, -1.87, 8.75, 5.36, 0.29, 0.66, 0.12, 0.079, 0.14, 0.18, -0.32, 0.061),
    cyl(steel, -0.58, 7.13, 4.69, 0.24, 0.26, 0.26, 'z', 10, 0.7),
    cyl(graphite, -0.58, 7.13, 4.84, 0.11, 0.12, 0.14, 'z', 6, 0.2),
    seal()
  )
}
function magazine(parent, material) {
  let { box: box, cyl: cyl, finish: seal } = assembly(parent, material, 'Exchange cell')
  const role = parent.userData.role
  if (role === 3 || role === 9) {
    const glow = role === 9 ? accent : plasma
    for (const [x, r, w, c] of [
      [0, 5.95, 8.9, graphite],
      [-4.39, 5.7, 0.55, steel],
      [-4.74, 5.32, 0.34, ink],
      [-4.98, 4.8, 0.28, ceramic],
      [-5.1, 3.84, 0.3, graphite],
      [-5.3, 1.26, 0.4, steel],
      [-5.55, 0.79, 0.28, ink],
    ])
      cyl(c, x, -1.18, 0, r, r, w, 'x', 30)
    for (let i = 0; i < 16; i++) {
      const a = (i * PI) / 8
      box(
        i % 2 ? steel : glow,
        -5.28,
        2.98 * Math.cos(a) - 1.18,
        2.98 * Math.sin(a),
        0.27,
        1.18,
        0.35,
        0,
        i % 2 ? 0.58 : 2.01 + i * 1.5,
        a,
      )
    }
    box(ink, 0, 4.3, 0, 5.7, 6.5, 7, 0.25)
    return seal()
  }
  if (role === 8) {
    cyl(graphite, 0, 3.6, 0, 2.85, 2.85, 5.4, 'z', 18)
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3
      cyl(steel, Math.cos(a) * 1.48, 3.6 + Math.sin(a) * 1.48, 0, 0.62, 0.62, 5.65, 'z', 10)
      cyl(accent, Math.cos(a) * 1.48, 3.6 + Math.sin(a) * 1.48, 2.86, 0.34, 0.34, 0.14, 'z', 8, 1.6)
    }
    box(ink, 0, 6.1, 0, 3.6, 2.4, 5.2, 0.22)
    return seal()
  }
  box(ink, 0, 0, 0, 4.45, 13, 6.88, 0.44),
    box(slate, 0, -0.27, 0, 4.76, 9.29, 7.07, 0.29),
    box(ink, 0, -5.89, 0, 5.01, 1.84, 7.61, 0.31),
    box(accent, 0, -5.07, 0, 4.91, 0.48, 7.59, 0.08, 0.17),
    box(graphite, 0, 5.54, 0, 4.03, 3, 6.17, 0.27)
  for (let Q of [-1, 1]) {
    box(graphite, Q * 2.38, -0.13, 0.27, 0.23, 7.45, 5.02, 0.21)
    for (let i = 0; i < 4; i++) box(plasma, Q * 2.56, 1.24 - i * 1.34, 0.82, 0.18, 0.64, 2, 0.02, 20.01 - 6 * i, 0.12)
    box(ink, Q * 2.62, -0.19, -1.72, 0.14, 6.26, 0.47, 0.03), cyl(graphite, Q * 2.39, 4.85, 1, 0.43, 0.43, 0.24, 'x')
  }
  return seal()
}
function muzzleFlash(C) {
  let A = document.createElement('canvas')
  A.width = A.height = 256
  let I = A.getContext('2d')
  I.translate(128, 128), (I.globalCompositeOperation = 'lighter')
  function g(s, n, a, h, S, r, D) {
    I.save(), I.translate(s, n), I.rotate(a), I.scale(h, S)
    let k = I.createRadialGradient(0, 0, 0, 0, 0, 1)
    k.addColorStop(0, r),
      k.addColorStop(0.42, D),
      k.addColorStop(1, '#ff570000'),
      (I.fillStyle = k),
      I.fillRect(-1, -1, 2, 2),
      I.restore()
  }
  g(0, 0, 0, 123, 105, '#ff8b2099', '#ff65003a')
  let B = 7187,
    Q = () => (B = (1664525 * B + 1013904223) >>> 0) / 4294967296
  for (let s = 0; s < 6; s++) {
    let n = (s * PI) / 3 + Q() * 0.33,
      a = Math.cos(n),
      h = Math.sin(n),
      S = 22 + Q() * 28
    g(a * S * 0.93, h * S * 0.93, n, S * 1.46, 3 + Q() * 14, '#ffcf5bc9', '#ff510029')
    for (let r = 0; r < 7; r++) {
      let D = Q() * S * 1.73
      g(a * D + Q() * 8, h * D + Q() * 8, n + 0.4 * Q(), 4 + Q() * 21, 2.15 + Q() * 6, '#ffbd454e', '#ff650015')
    }
  }
  for (let s = 0; s < 31; s++) {
    let n = Q() * PI * 2,
      a = 40 + Q() * 61
    g(Math.cos(n) * a, Math.sin(n) * a, n, 2 + Q() * 15, 0.38 + Q() * 1.37, '#ffedabf8', '#ff8d23b4')
  }
  g(0, 0, 0, 103, 2, '#ffd978b2', '#ffb44267'), g(0, 0, 0, 44, 40, '#ffffff', '#fffaa3ff')
  let i = new T.CanvasTexture(A)
  i.colorSpace = T.SRGBColorSpace
  let E = new T.Sprite(
    new T.SpriteMaterial({ map: i, transparent: !0, depthWrite: !1, blending: T.AdditiveBlending, toneMapped: !1 }),
  )
  ;(E.name = 'Muzzle / propellant flare'), C.add(E)
  let t = 0,
    o = 0,
    e = 30
  return (s, n, a) => {
    if (
      (s > t + 0.1 && ((o = (n * 8.49) % PI), (e = 30 + 4 * Math.sin(n * 34))),
      (t = s),
      (E.visible = s > 0.008),
      !E.visible)
    )
      return
    let h = (0.74 + 0.49 * (1 - s)) * (1 - 0.42 * a) * e
    E.position.set(0.16, -0.09, -3.2 - (1 - s) * 5.62),
      E.scale.set(h, h * 0.96, 1),
      (E.material.rotation = o + s * 0.094),
      (E.material.opacity = Math.pow(s, 0.54))
  }
}
// Camera and effects remain private to the weapon pass. One cache per match.
const clamp = (x) => Math.min(1, Math.max(0, x))
function mount(role, material) {
  const scene = new T.Scene(),
    root = new T.Group()
  scene.userData.role = root.userData.role = role
  scene.add(root)
  const { rotor, bolt } = buildRifle(root, material, role)
  const mag = magazine(root, material),
    hand = supportHand(root, material)
  if (role === 1 || role === 6) mag.scale.set(0.84, 1.24, 0.65)
  if (role === 2) mag.scale.set(0.96, 0.78, 1.15)
  if (role === 5) mag.scale.set(0.92, 0.95, 0.96)
  if (role === 7) mag.scale.set(0.88, 0.92, 0.88)
  if (role === 8) mag.scale.set(0.76, 0.76, 0.76)
  const chassis = root.getObjectByName('L21 / shroud, chassis & sight')
  const grip = triggerHand(root, material)
  chassis.geometry = mergeGeometries([chassis.geometry, rotor.geometry, bolt.geometry, grip.geometry])
  root.remove(rotor, bolt, grip)
  const left = sleeve(scene, material),
    right = left.clone()
  scene.add(right)
  const tip = new T.Object3D()
  tip.position.set(0, -8.7, parts[role].muzzle)
  root.add(tip)
  const flare = muzzleFlash(tip)
  return { scene, root, mag, hand, left, right, flare }
}

// Angular frequency, damping, impulse, bolt travel (seconds), lateral load.
const actionProfiles = [
  [35, 21, .91, .082, .65], [46, 29, .65, .059, .46],
  [23, 14, 1.28, .246, .41], [31, 20, .99, .093, .97], [20, 11, 1.4, .318, .84],
  [30, 19, 1.06, .098, .82], [52, 33, .54, .048, .39], [39, 25, .72, .072, .34],
  [24, 15, 1.34, .215, .52], [33, 21, .95, .078, .88],
]
export function createGun(renderer) {
  const material = finishShader(),
    camera = new T.PerspectiveCamera(56, 16 / 9, 0.12, 180)
  // The projected reticle reaches the bore at the end of the ADS motion.
  // Keep a fixed screen-space reference until the optic is in position.
  const interim = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: { radius: { value: new T.Vector2() } },
      vertexShader: `uniform vec2 radius; varying vec2 local;
      void main(){ local=position.xy; gl_Position=vec4(local*radius,0.,1.); }`,
      fragmentShader: `varying vec2 local;
      void main(){float d=length(local); vec3 c=mix(vec3(1.,.95,.82),vec3(1.,.04,.02),smoothstep(.22,.42,d));
      gl_FragColor=vec4(c,1.-smoothstep(.6,1.,d));}`,
    }),
  )
  interim.frustumCulled = false
  interim.renderOrder = 6
  const size = new T.Vector2(),
    cache = []
  const a = vec(),
    b = vec(),
    n = vec(),
    m = new T.Matrix4(),
    grip = vec()
  function reach(mesh, local, x, y, z) {
    a.set(x, y, z).sub(local).normalize()
    b.set(-0.36, 0.33, 1)
    n.crossVectors(a, b).normalize()
    b.crossVectors(n, a)
    mesh.position.copy(local)
    mesh.quaternion.setFromRotationMatrix(m.makeBasis(n, a, b))
  }
  let current,
    weapon = -1,
    ads = 0,
    kick = 0, returnSpeed = 0, fireClock = 3, sideways = 0, salvo = 0, shade = 0,
    glow = 0,
    clock = 0,
    phase = 0,
    spin = 0,
    slide = 0,
    air = 0,
    run = 0,
    walk = 0,
    hook = 0,
    change = 0
  function reset() {
    returnSpeed = sideways = salvo = shade = 0
    fireClock = 3
    ads = kick = glow = slide = air = run = walk = hook = change = 0
  }
  function draw(dt, p = {}) {
    const id = Math.max(0, Math.min(9, (p.weapon || 0) | 0))
    if (weapon !== id) {
      current = cache[id] || (cache[id] = mount(id, material))
      weapon = id
      current.scene.add(interim)
      reset()
      change = clock > 0 ? 1 : 0
    }
    const { scene, root, hand, mag, left, right, flare } = current
    dt = Number.isFinite(dt) ? Math.min(0.085, Math.max(dt, 0)) : 0
    clock += dt
    const lerp = (x, y, r) => x + (y - x) * (1 - Math.exp(-dt * r))
    const progress = clamp(p.reload || 0),
      moving = progress > 0 && progress < 1
    ads = lerp(ads, p.ads && !moving ? 1 : 0, 30)
    if (ads > 0.998) ads = 1
    const hip = 1 - ads,
      speed = Math.max(0, p.speed || 0)
    slide = lerp(slide, p.slide ? 1 : 0, 12)
    air = lerp(air, p.air ? 1 : 0, 11)
    run = lerp(run, p.run && !p.ads && !moving && !p.fire ? 1 : 0, 14)
    hook = lerp(hook, p.hook ? 1 : 0, 14)
    walk = lerp(walk, clamp(speed / 6) * (1 - slide) * (1 - air), 12)
    phase += dt * (6 + speed * 0.92)
    // Closed-form spring. This displaces only the weapon, never the camera
    // or the gameplay ray. Critically, neither recoil nor cycling depends on FPS.
    const [frequency, damping, impulse, cycle, drift] = actionProfiles[id]
    const decay = Math.exp(-damping * dt), c = Math.cos(frequency * dt), sn = Math.sin(frequency * dt)
    const velocity = (returnSpeed + damping * kick) / frequency
    const previous = kick
    kick = decay * (previous * c + velocity * sn)
    returnSpeed = decay * frequency * (velocity * c - previous * sn) - damping * kick
    sideways *= Math.exp(-dt * 18)
    fireClock += dt
    shade = lerp(shade, p.tunnel ? 1 : 0, 7)
    glow = Math.max(0, glow - dt / 0.064)
    change *= Math.exp(-dt * 10)
    if (p.fire) {
      if (fireClock > .34) salvo = 0
      fireClock = 0
      kick = Math.min(1.48, kick + impulse * .74)
      returnSpeed = frequency * impulse * .98
      sideways = Math.sin(++salvo * 2.37) * drift
      glow = 1
      run *= 0.45
    }
    renderer.getSize(size)
    const ratio = size.x / Math.max(1, size.y),
      fov = 56 - 12 * ads + Math.max(0, 1 - ratio) * 19
    if (camera.aspect !== ratio || camera.fov !== fov) {
      camera.aspect = ratio
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    // Separate hand arcs and magazine travel provide a contact point through extraction.
    const u = progress,
      raise = ease(0, 0.22, u) - ease(0.78, 1, u),
      reachMag = ease(0.04, 0.23, u) - ease(0.69, 0.97, u)
    const pull = ease(0.236, 0.457, u) - ease(0.494, 0.667, u),
      rack = ease(0.692, 0.772, u) - ease(0.772, 0.812, u)
    const click = ease(0.65, 0.67, u) - ease(0.67, 0.75, u),
      swing = Math.sin(reachMag * PI)
    const boltT = clamp(fireClock / cycle)
    const boltOffset = (ease(0, .32, boltT) - ease(.39, 1, boltT)) * (id === 2 || id === 4 || id === 8 ? 3.52 : 2.43)
    const sway = walk * (1 - raise),
      breathe = Math.sin(phase) * sway,
      bob = Math.cos(phase * 2) * sway
    root.position.set(
      (18.54 * Math.min(1, ratio / 1.55) +
        0.36 * breathe + .34 * sideways -
        1.1 * run -
        1.07 * slide -
        1.4 * raise +
        Math.sin(clock * 1.8) * 0.08) *
        hip,
      (-0.59 +
        0.33 * bob -
        3.66 * run -
        1.14 * slide -
        1.51 * air +
        5.43 * raise +
        0.59 * click -
        15 * change -
        2.3 * hook +
        0.15 * kick +
        0.12 * Math.sin(clock * 2.1)) *
        hip,
      -38 + 4.32 * ads + kick * (1.27 * hip + 0.72) - 3.8 * raise + 0.4 * bob * hip,
    )
    root.rotation.set(
      (0.008 - 0.061 * run - 0.033 * air + 0.11 * raise - 0.29 * change - 0.11 * hook) * hip +
        kick * (0.044 * hip + 0.003),
      (0.016 + 0.213 * run + 0.006 * breathe + 0.139 * raise + .008 * sideways - 0.02 * slide) * hip,
      (-0.014 +
        0.015 * breathe -
        0.106 * run -
        0.204 * slide -
        0.49 * raise +
        0.064 * rack +
        0.016 * kick + .021 * sideways -
        0.05 * hook) *
        hip,
      'YXZ',
    )
    spin += dt * (0.57 + 16 * kick + 3.22 * run + 11 * click)
    const uniforms = material.uniforms
    uniforms.sweep.value.set(Math.cos(spin), Math.sin(spin), -9.27 + 3.72 * rack + boltOffset)
    const capacity = [30, 36, 12, 64, 8, 28, 32, 26, 9, 54][id]
    const fraction = clamp((progress > 0.69 ? capacity : (p.ammo ?? capacity)) / capacity)
    uniforms.charge.value = 24 * fraction
    interim.visible = !!p.ads && ads < 1 && !moving
    interim.material.uniforms.radius.value.set(6.2 / size.x, 6.2 / size.y)
    uniforms.dotAlpha.value = moving || interim.visible ? 0 : id === 2 ? ease(0.28, 0.8, ads) : 1
    uniforms.shift.value = -0.72 * ads + 2.7 * raise + 0.036 * breathe
    uniforms.pulse.value = (fraction === 0 ? 0.02 : 1) + kick
    uniforms.tunnel.value = shade
    uniforms.burst.value = glow * glow
    mag.position.set(-pull * 4.9, -16.3 - 33.2 * pull + 0.39 * click, -8.41 + 2.7 * pull)
    mag.rotation.set(0.06, 0.09 * pull, 0.14 * pull)
    hand.position.set(
      -0.64 * reachMag - 4.8 * pull - 2.41 * swing - 10 * hook,
      -12.82 - 6.82 * reachMag - 33.2 * pull - 1.35 * swing + 0.39 * click - 5 * hook,
      -21.02 + 12.8 * reachMag + 2.7 * pull - 10 * hook,
    )
    hand.rotation.set(0.09 * reachMag, 0.09 * pull, -0.26 * reachMag + 0.14 * pull)
    hand.updateMatrix()
    root.updateMatrix()
    grip.set(-5.9, -1.89, 3.53).applyMatrix4(hand.matrix).applyMatrix4(root.matrix)
    reach(left, grip, -10.4 - 9 * ads - 10 * raise, -37.3, -21.8)
    grip.set(4.4, -18.45, 13.47).applyMatrix4(root.matrix)
    reach(right, grip, 32, -38, -10)
    flare(glow, clock, ads)
    const auto = renderer.autoClear
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(scene, camera)
    renderer.autoClear = auto
  }
  return { draw, reset }
}
