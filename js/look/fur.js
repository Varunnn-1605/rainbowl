// Fur, eyes and whiskers. An animal is one sculpted mesh drawn many times, each copy a little
// further out, and each copy keeps only the pixels that belong to a hair.
import * as THREE from "../vendor/three.js";

export const light = {                      // shared by every animal: the weather changes these
  sun: { value: new THREE.Vector3(.5, .7, .55).normalize() }, sunColor: { value: new THREE.Color(3, 2.6, 2.1) },
  sky: { value: new THREE.Color(.75, .9, 1.05) }, ground: { value: new THREE.Color(.34, .3, .22) },
  time: { value: 0 }, wind: { value: .3 }, wet: { value: 0 },
};

const POSE = /* glsl */`
  uniform vec3 uLo; uniform float uExt; uniform vec3 uPivot; uniform mat3 uHead; uniform vec3 uTail0; uniform vec2 uTail; uniform vec3 uEarL; uniform vec3 uEarR; uniform float uEar; uniform float uBreath;
  attribute float aLen, aAo, aHead, aTail, aTu, aEl, aEr, aWet; attribute vec3 aN, aComb, aCol;
  mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);} mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
  void pose(inout vec3 p, inout vec3 n, inout vec3 c){
    float chest=smoothstep(.12,.4,p.y)*(1.-aHead); p+=n*uBreath*chest*.006;
    mat3 T=ry(uTail.x*aTail*aTu); p=mix(p,uTail0+T*(p-uTail0),step(.001,aTail)); p.y+=uTail.y*aTail*aTu*aTu; n=T*n; c=T*c;
    mat3 E=rx(uEar); float w=aEl+aEr; vec3 b=aEl>aEr?uEarL:uEarR; p=mix(p,b+E*(p-b),w); n=mix(n,E*n,w); c=mix(c,E*c,w);
    p=uPivot+mix(p-uPivot,uHead*(p-uPivot),aHead); n=normalize(mix(n,uHead*n,aHead)); c=mix(c,uHead*c,aHead);
  }`;

const VERT = /* glsl */`
  ${POSE}
  attribute float aShell; uniform float uFur, uTime, uWind; uniform float uWetCoat;
  varying vec3 vP, vN, vC, vCol, vW; varying float vH, vAo, vL, vWet;
  void main(){
    vec3 p=position*uExt+uLo, n=normalize(aN), c=aComb; vP=p; vH=aShell; pose(p,n,c);
    float l=aLen*.12*uFur, h=aShell; float gust=sin(uTime*1.7+p.x*5.+p.y*4.)*.5+sin(uTime*2.9+p.x*11.)*.25;
    vec3 lean=c*(.75+.35*uWetCoat)+vec3(gust*uWind*.35,-.22-.5*uWetCoat,0.);
    p+=l*(n*h*(1.-.32*h)*(1.-.35*uWetCoat)+lean*h*h*.8);
    vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; mat3 M=mat3(modelMatrix); vN=normalize(M*n); vC=normalize(M*(c+n*.35)); vCol=aCol*aCol*(.7+.3*aCol); vAo=aAo; vL=aLen; vWet=aWet;
    gl_Position=projectionMatrix*viewMatrix*w;
  }`;

const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSun, uSunColor, uSky, uGround; uniform float uCell, uWetCoat, uGlow;
  varying vec3 vP, vN, vC, vCol, vW; varying float vH, vAo, vL, vWet;
  vec3 hash3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
  float vnoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    #define H(a,b,c) hash3(i+vec3(a,b,c)).x
    return mix(mix(mix(H(0,0,0),H(1,0,0),f.x),mix(H(0,1,0),H(1,1,0),f.x),f.y),mix(mix(H(0,0,1),H(1,0,1),f.x),mix(H(0,1,1),H(1,1,1),f.x),f.y),f.z);}
  const mat3 TURN=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);
  void main(){
    vec3 N=normalize(vN), V=normalize(cameraPosition-vW), L=uSun; vec3 col=vCol; float alpha=1., rnd=.5, tip=1.;
    // locks: hairs near each other lean together towards the tip
    vec3 cq=TURN*vP*(vL>.3?34.:52.); vec3 ci=floor(cq); vec3 cj=hash3(ci)-.5; vec3 to=(ci+.5+cj*.5-cq)*TURN/(vL>.3?34.:52.);
    float lock=dot(to,to), locky=smoothstep(.12,.26,vL);
    #ifdef SHELL
      if(vL<.012) discard;
      vec3 q=TURN*(vP-to*vH*(.35*locky+.4*uWetCoat))*uCell; vec3 i=floor(q), r=hash3(i+7.); vec3 d=fract(q)-.5-(r-.5)*.5; vec3 n0=normalize(cross(dFdx(q),dFdy(q))); d-=n0*dot(d,n0);
      rnd=r.x; float len=mix(.45,1.,r.y); float rad=mix(.62,.06,clamp(vH/len,0.,1.)); float fw=length(fwidth(q))*.7; 
      float hair=smoothstep(rad+fw*.5,rad-fw*.5-.12,length(d))*step(vH,len+.02);
      float soft=pow(1.-vH,1.35)*.78; alpha=mix(hair,soft,smoothstep(.75,1.9,fw)); if(alpha<.03) discard; tip=vH;
    #endif
    float broad=vnoise(vP*26.), fine=vnoise(vP*90.);
    col*=.80+.26*broad+.18*(rnd-.5)+.16*(fine-.5);
    float bare=smoothstep(.10,.0,vL); float root=mix(mix(.34,1.,pow(tip,.8)),1.,bare); root*=1.-lock*260.*locky*.35;
    float ndl=dot(N,L); float wrap=clamp((ndl+.42)/1.42,0.,1.); wrap*=wrap;
    vec3 T=normalize(vC); float tl=dot(T,L), tv=dot(T,V); float kd=sqrt(max(0.,1.-tl*tl));
    vec3 H=normalize(L+V); float s1=pow(sqrt(max(0.,1.-pow(dot(normalize(T+N*(.12+.2*(rnd-.5))),H),2.))),70.), s2=pow(sqrt(max(0.,1.-pow(dot(normalize(T-N*.18),H),2.))),16.);
    float lit=wrap*mix(1.,.55+.45*kd,1.-bare); float ao=mix(vAo*vAo,vAo,.45);
    vec3 amb=mix(uGround,uSky,smoothstep(-.9,.9,N.y))*ao;
    vec3 c=col*(uSunColor*lit*mix(.45,1.,ao)+amb*.95)*root;
    float dark=1.-dot(vCol,vec3(.33));
    c+=(uSunColor*wrap*(s1*.10*(1.+uWetCoat)+s2*.10*(.25+col))+uSky*.018*dark*s2)*tip*(1.-bare)*ao;
    float rim=pow(1.-max(0.,dot(N,V)),2.6); float back=pow(max(0.,dot(-V,L)*.5+.5),3.); c+=(uSunColor*.55*back+uSky*.38)*rim*(col*.85+.03)*tip*ao;
    // the nose and lids are wet skin, so they shine
    if(vWet>.02){ vec3 b=N+(vec3(vnoise(vP*420.),vnoise(vP*420.+9.),vnoise(vP*420.+19.))-.5)*.30; b=normalize(b); float sp=pow(max(0.,dot(b,H)),26.)*.6; vec3 R=reflect(-V,b); float f=.05+.55*pow(1.-max(0.,dot(b,V)),4.); c+=vWet*(uSunColor*sp*.55+uSky*smoothstep(.0,.7,R.y)*f*1.1); }
    c+=col*uGlow;
    gl_FragColor=vec4(c,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const EYE_V = /* glsl */`varying vec3 vO, vW, vN; void main(){ vO=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
const EYE_F = /* glsl */`
  precision highp float; varying vec3 vO, vW, vN; uniform vec3 uIn, uOut, uSun, uSunColor, uSky; uniform float uPupil, uCat; uniform mat3 uToEye; uniform vec3 uUp;
  float h1(float x){return fract(sin(x*91.17)*43758.5);} float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
  void main(){
    vec3 o=normalize(vO), V=normalize(cameraPosition-vW), N=normalize(vN); vec3 v=normalize(uToEye*V);
    // the iris sits a little behind the clear front of the eye, so it shifts as you move
    vec2 e=o.xy-v.xy/max(.35,v.z)*.16*smoothstep(.75,.0,length(o.xy)); float R=uCat>.5?.92:.95; float r=length(e)/R, a=atan(e.y,e.x);
    vec3 inner=uIn*uIn, outer=uOut*uOut;
    float fib=n1(a*26.+8.)*.5+n1(a*63.+3.)*.35+n1(a*11.)*.4; vec3 iris=mix(inner,outer,smoothstep(.25,1.,r+(fib-.6)*.22))*(.7+.65*fib);
    iris=mix(iris,outer*.55,smoothstep(.42,.30,r)*.35*uCat); iris*=mix(1.,.12,smoothstep(.80,.99,r));
    float p; if(uCat>.5){ float w=mix(.055,.62,uPupil), hgt=mix(.80,.70,uPupil); vec2 k=vec2(e.x/w,e.y/hgt); float yy=clamp(1.-k.y*k.y,0.,1.); p=smoothstep(1.06,.94,abs(e.x)/(w*pow(yy,.62)+.0001))*step(abs(k.y),1.);} else p=smoothstep(1.05,.92,length(e)/mix(.30,.50,uPupil));
    vec3 white=uCat>.5?vec3(.10,.08,.06):vec3(.42,.36,.31); vec3 c=mix(iris,white,smoothstep(.97,1.05,r)); c=mix(c,vec3(.004),p);
    float up=dot(o,uUp); float shade=mix(1.,.30,smoothstep(.10,.62,o.y)); 
    float ndl=max(0.,dot(N,uSun)*.6+.4); vec3 amb=uSky*.62; c*=(uSunColor*ndl*.42+amb)*shade*1.25;
    // a caustic glow opposite the light makes the iris look deep
    c+=iris*(1.-p)*uSunColor*.22*pow(max(0.,dot(normalize(vec3(-e.x,-e.y,.35)),normalize(uToEye*uSun))),2.)*step(r,1.);
    vec3 Rr=reflect(-V,N); float fr=.035+.5*pow(1.-max(0.,dot(N,V)),5.); float sky=smoothstep(.02,.35,Rr.y)*(1.-.5*smoothstep(.75,1.,Rr.y)); c+=uSky*fr*sky*2.3*mix(.6,1.,shade);
    float sun=pow(max(0.,dot(Rr,normalize(uSun+vec3(0.,.25,.35)))),260.); c+=(uSunColor*.55+uSky*1.1)*sun*2.2; c+=uSky*.35*pow(max(0.,dot(Rr,normalize(vec3(-.5,.35,.75)))),70.);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const WH_V = /* glsl */`attribute vec3 aDir; attribute float aSide, aT; uniform vec2 uPx; varying float vT; varying float vA;
  void main(){ vec4 a=projectionMatrix*modelViewMatrix*vec4(position,1.), b=projectionMatrix*modelViewMatrix*vec4(position+aDir*.01,1.); vec2 d=normalize((b.xy/b.w-a.xy/a.w)*uPx+1e-6), n=vec2(-d.y,d.x);
    float want=.0011*(1.-aT*.8)*projectionMatrix[1][1]/a.w*uPx.y*.5; float w=max(want,.75); vA=clamp(want/w*1.6,.12,1.); vT=aT; a.xy+=n*aSide*w/uPx*2.*a.w; gl_Position=a; }`;
const WH_F = /* glsl */`uniform vec3 uCol, uSunColor, uSky; varying float vT, vA; void main(){ gl_FragColor=vec4(uCol*(uSunColor*.3+uSky*.5),vA*(1.-vT*.55)); 
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const LID_F = /* glsl */`varying vec3 vO, vW, vN; uniform vec3 uCol, uSun, uSunColor, uSky; void main(){ vec3 N=normalize(vN); float e=smoothstep(.16,.02,vO.y/length(vO)); vec3 c=mix(uCol*uCol,vec3(.012,.008,.007),e*.92); c*=uSunColor*clamp((dot(N,uSun)+.4)/1.4,0.,1.)*.8+uSky*.75; gl_FragColor=vec4(c,1.); 
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** The sculpted mesh, stored as text so any web host will serve it. */
export const loadMesh = async (base, name) => Uint8Array.from(atob((await (await fetch(`${base}animals/${name}.json`)).json()).mesh), c => c.charCodeAt(0)).buffer;
export const pixels = { value: new THREE.Vector2(1280, 720) };
let quality = 22;
export const setShells = n => { quality = n; };

function geometry(h, buffer) {
  const rec = new THREE.InterleavedBuffer(new Uint8Array(buffer, 0, h.verts * h.stride), h.stride), g = new THREE.BufferGeometry();
  const u16 = new Uint16Array(buffer.slice(0, h.verts * h.stride)), pos = new Uint16Array(h.verts * 3), i8 = new Int8Array(buffer, 0, h.verts * h.stride), nor = new Int8Array(h.verts * 4), comb = new Int8Array(h.verts * 4);
  for (let i = 0; i < h.verts; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] = u16[i * h.stride / 2 + k]; nor[i * 4 + k] = i8[i * h.stride + 8 + k]; comb[i * 4 + k] = i8[i * h.stride + 12 + k]; }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3, true)); g.setAttribute("aN", new THREE.BufferAttribute(nor, 4, true)); g.setAttribute("aComb", new THREE.BufferAttribute(comb, 4, true));
  for (const [name, size, at] of [["aLen", 1, 6], ["aAo", 1, 7], ["aHead", 1, 11], ["aTail", 1, 15], ["aCol", 3, 16], ["aTu", 1, 19], ["aEl", 1, 20], ["aEr", 1, 21], ["aWet", 1, 22]]) g.setAttribute(name, new THREE.InterleavedBufferAttribute(rec, size, at, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buffer.slice(h.verts * h.stride)), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .6, 0), 1.1); g.boundingBox = new THREE.Box3(new THREE.Vector3(-.6, 0, -.7), new THREE.Vector3(.6, 1.35, .6)); return g;
}
const shells = (g, n) => {
  const s = new THREE.InstancedBufferGeometry(); s.index = g.index; for (const k in g.attributes) s.setAttribute(k, g.attributes[k]);
  s.setAttribute("aShell", new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => (i + 1) / n), 1)); s.instanceCount = n; s.boundingSphere = g.boundingSphere; return s;
};

export function makeAnimal(h, buffer) {
  const geo = geometry(h, buffer), root = new THREE.Group(), head = new THREE.Group(), v = a => new THREE.Vector3(...a);
  const u = { uLo: { value: v(h.lo) }, uExt: { value: h.ext }, uPivot: { value: v(h.pivot) }, uHead: { value: new THREE.Matrix3() }, uTail0: { value: v(h.tail0) }, uTail: { value: new THREE.Vector2() }, uEarL: { value: v(h.ears[0]) }, uEarR: { value: v(h.ears[1]) }, uEar: { value: 0 }, uBreath: { value: 0 },
    uFur: { value: 1 }, uCell: { value: 235 }, uGlow: { value: 0 }, uTime: light.time, uWind: light.wind, uWetCoat: light.wet, uSun: light.sun, uSunColor: light.sunColor, uSky: light.sky, uGround: light.ground };
  const skin = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT.replace("attribute float aShell;", "const float aShell=0.;").replace("vH=aShell", "vH=0."), fragmentShader: FRAG, uniforms: u }));
  const coat = new THREE.Mesh(shells(geo, quality), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, defines: { SHELL: 1 }, transparent: true, depthWrite: false }));
  coat.renderOrder = 2; root.add(skin, coat, head); skin.castShadow = false;
  // a plain copy that only casts the shadow
  const shade = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); shade.castShadow = true;
  shade.customDepthMaterial = new THREE.ShaderMaterial({ uniforms: u, vertexShader: `${POSE} varying vec2 vZ; void main(){ vec3 p=position*uExt+uLo,n=normalize(aN),c=aComb; pose(p,n,c); p+=n*aLen*.12*.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); vZ=gl_Position.zw; }`, fragmentShader: `#include <packing>\n varying vec2 vZ; void main(){ gl_FragColor=packDepthToRGBA(.5*vZ.x/vZ.y+.5); }` }); root.add(shade);
  // eyes
  const re = h.re, eyeGeo = new THREE.SphereGeometry(re, 40, 28), up = { value: new THREE.Vector3(0, 1, 0) }, pupil = { value: .4 }, eyes = [], lids = [];
  const lidGeo = new THREE.SphereGeometry(re * 1.075, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  for (const e of h.eyes) {
    const m = new THREE.Mesh(eyeGeo, new THREE.ShaderMaterial({ vertexShader: EYE_V, fragmentShader: EYE_F, uniforms: { uIn: { value: new THREE.Color().setStyle(h.iris[0], "") }, uOut: { value: new THREE.Color().setStyle(h.iris[1], "") }, uSun: light.sun, uSunColor: light.sunColor, uSky: light.sky, uPupil: pupil, uCat: { value: h.kind === "cat" ? 1 : 0 }, uToEye: { value: new THREE.Matrix3() }, uUp: up } }));
    m.position.set(...e).sub(u.uPivot.value); head.add(m); eyes.push(m);
    const lid = new THREE.Mesh(lidGeo, new THREE.ShaderMaterial({ vertexShader: EYE_V, fragmentShader: LID_F, side: THREE.DoubleSide, uniforms: { uCol: { value: new THREE.Color().setStyle(h.lid || "#888888", "") }, uSun: light.sun, uSunColor: light.sunColor, uSky: light.sky } })); lid.position.copy(m.position); head.add(lid); lids.push(lid);
  }
  head.position.copy(u.uPivot.value);
  // whiskers
  const P = [], D = [], S = [], T = [], X = []; let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, f = h.f, H = v(h.head).sub(u.uPivot.value), cat = h.kind === "cat";
  const hair = (a, dir, len, sag) => { const n = 9, base = P.length / 3; for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().addScaledVector(dir, len * t).add(new THREE.Vector3(0, -sag * t * t * len, -.25 * t * t * len)); for (const s of [-1, 1]) { P.push(p.x, p.y, p.z); D.push(dir.x, dir.y - 2 * sag * t, dir.z - .5 * t); S.push(s); T.push(t); } if (i < n) { const k = base + i * 2; X.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } };
  for (const x of [-1, 1]) {
    const rows = cat ? 3 : 2; for (let r = 0; r < rows; r++) for (let k = 0; k < 4; k++) hair(H.clone().add(new THREE.Vector3(x * (.026 + k * .0075), (cat ? -.046 : -.045) - r * .0085, (cat ? .142 : h.nz - .045) - k * .008).multiplyScalar(f)), new THREE.Vector3(x * (.9 + rnd() * .2), .16 - r * .15 + (rnd() - .5) * .16, .22 + rnd() * .1).normalize(), (cat ? .15 + rnd() * .06 : .055 + rnd() * .03) * f, .28 + rnd() * .25);
    if (cat) for (let k = 0; k < 3; k++) hair(H.clone().add(new THREE.Vector3(x * (.05 + k * .005), .052, .098).multiplyScalar(f)), new THREE.Vector3(x * (.35 + k * .15), .85, .35).normalize(), .07 * f, .5);
  }
  const wg = new THREE.BufferGeometry(); for (const [n, a, s] of [["position", P, 3], ["aDir", D, 3], ["aSide", S, 1], ["aT", T, 1]]) wg.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); wg.setIndex(X);
  const wh = new THREE.Mesh(wg, new THREE.ShaderMaterial({ vertexShader: WH_V, fragmentShader: WH_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uCol: { value: new THREE.Color(h.whisk) }, uSunColor: light.sunColor, uSky: light.sky, uPx: pixels } })); wh.renderOrder = 3; wh.frustumCulled = false; head.add(wh);

  // life: everything eases towards a target, so nothing snaps
  const s = { yaw: 0, pitch: 0, roll: 0, tyaw: 0, tpitch: 0, troll: 0, shut: 0, tshut: 0, ear: 0, tear: 0, wag: 0, twag: 0, pupil: .4, tpupil: .4, blink: 0, next: 1 + Math.random() * 4, phase: Math.random() * 9, ex: 0, ey: 0 };
  const q = new THREE.Quaternion(), qe = new THREE.Euler(0, 0, 0, "YXZ"), m4 = new THREE.Matrix4(), mm = new THREE.Matrix4();
  function update(dt, t) {
    const k = r => 1 - Math.exp(-dt * r); s.yaw += (s.tyaw - s.yaw) * k(4.5); s.pitch += (s.tpitch - s.pitch) * k(4.5); s.roll += (s.troll - s.roll) * k(3); s.shut += (s.tshut - s.shut) * k(9); s.ear += (s.tear - s.ear) * k(6); s.wag += (s.twag - s.wag) * k(3); s.pupil += (s.tpupil - s.pupil) * k(3);
    if ((s.next -= dt) < 0) { s.blink = 1; s.next = 2.2 + Math.random() * 5; } s.blink = Math.max(0, s.blink - dt * 5.5); const bl = Math.sin(Math.min(1, s.blink) * Math.PI), shut = Math.max(s.shut, bl);
    const idle = Math.sin(t * .7 + s.phase) * .02; qe.set(s.pitch + idle, s.yaw + Math.sin(t * .43 + s.phase) * .03, s.roll); q.setFromEuler(qe); m4.makeRotationFromQuaternion(q); u.uHead.value.setFromMatrix4(m4); head.quaternion.copy(q);
    u.uBreath.value = Math.sin(t * 2.1 + s.phase); u.uEar.value = s.ear + Math.max(0, Math.sin(t * .9 + s.phase * 3) - .97) * 6; pupil.value = s.pupil;
    u.uTail.value.set(cat ? Math.sin(t * 1.3 + s.phase) * .10 * (1 + s.wag) : Math.sin(t * 13 + s.phase) * .42 * s.wag, cat ? Math.max(0, Math.sin(t * .8 + s.phase)) * .04 : .03 * s.wag);
    eyes.forEach((e, i) => { const x = i ? 1 : -1; e.rotation.set(-s.ey * .35, x * (cat ? .13 : .16) + s.ex * .35, 0, "YXZ"); e.updateMatrixWorld(); mm.copy(e.matrixWorld).invert(); e.material.uniforms.uToEye.value.setFromMatrix4(mm); const M = e.material.uniforms.uToEye.value.elements, n = Math.hypot(M[0], M[1], M[2]); for (let j = 0; j < 9; j++) M[j] /= n; lids[i].rotation.set(-1.15 + 2.2 * shut, x * .2, 0, "YXZ"); lids[i].visible = shut > .02; });
  }
  return { h, root, head, u, s, update, coat, setShells(n) { coat.geometry.instanceCount = n; const a = coat.geometry.attributes.aShell; for (let i = 0; i < a.count; i++) a.array[i] = Math.min(1, (i + 1) / n); a.needsUpdate = true; } };
}
