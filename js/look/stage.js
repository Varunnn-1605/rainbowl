// The first picture: six animals on a timber verandah, the padi fields behind them, and the weather.
import * as THREE from "../vendor/three.js";
import { makeAnimal, loadMesh, light, pixels, setShells } from "./fur.js";
import { makeView, toScreen, texture, still, ease, clamp, NOISE, OUT } from "./engine.js";

const C = (r, g, b) => new THREE.Color(r, g, b);
// sun: strength and colour of sunlight. air: colour of the haze. haze: how thick it is. cover: cloud.
export const WEATHER = {
  calm:  { sun: C(.86, .82, .74), sky: C(.60, .64, .68), top: C(.11, .33, .62), low: C(.70, .85, .92), air: C(.62, .77, .84), haze: .55, cover: .46, glow: .25, wind: .30, key: C(2.7, 2.45, 2.1), fill: C(.78, .92, 1.05), pupil: .34 },
  hot:   { sun: C(1.34, 1.18, .92), sky: C(.62, .63, .60), top: C(.075, .31, .70), low: C(.74, .86, .88), air: C(.80, .84, .78), haze: .85, cover: .16, glow: 1, wind: .10, key: C(3.9, 3.3, 2.45), fill: C(.86, .92, .95), pupil: .06 },
  rain:  { sun: C(.05, .05, .05), sky: C(.45, .52, .55), top: C(.30, .38, .43), low: C(.56, .65, .68), air: C(.50, .59, .62), haze: 2.6, cover: .92, glow: 0, wind: .55, key: C(1.15, 1.22, 1.25), fill: C(.80, .94, 1.02), pupil: .72 },
  storm: { sun: C(0, 0, 0), sky: C(.20, .265, .30), top: C(.060, .095, .125), low: C(.21, .275, .30), air: C(.17, .235, .26), haze: 4.2, cover: 1, glow: 0, wind: 1.25, key: C(.80, .78, .72), fill: C(.46, .58, .68), pupil: .95 },
  end:   { sun: C(1.30, .74, .36), sky: C(.44, .42, .52), top: C(.20, .28, .50), low: C(1.02, .62, .34), air: C(.92, .58, .38), haze: 1.0, cover: .38, glow: .9, wind: .22, key: C(3.5, 2.25, 1.25), fill: C(.68, .66, .84), pupil: .55 },
};
const TX = .78, TB = -.30, TH = .72;      // the slice of the world the plates cover, as slopes from the camera

const SKY = /* glsl */`
  precision highp float; varying vec2 vT; uniform vec3 uTop, uLow, uSunC; uniform float uCover, uGlow, uTime, uFlash; ${NOISE}
  void main(){
    float y=max(vT.y+.03,.0); vec3 c=mix(uLow,uTop,pow(smoothstep(0.,.40,y),.70));
    vec2 s=vT-vec2(.40,.42); float d=length(s*vec2(1.,1.1)); c+=uSunC*uGlow*(exp(-d*7.)*.75+exp(-d*2.2)*.28+smoothstep(.034,.026,d)*3.);
    vec2 p=vec2(vT.x,1.)/(y+.16)*.62; p.x+=uTime*.012; float a=fbm(p*vec2(1.5,2.6)), b=fbm(p*vec2(3.4,5.)+a*1.6+uTime*.004); float m=a*.62+b*.45;
    float k=smoothstep(.72-uCover*.42,1.02-uCover*.42,m+.06); float under=smoothstep(.35,.95,fbm(p*vec2(2.2,3.4)+vec2(.35,.6)));
    vec3 lit=mix(uLow*1.25+uSunC*.30,uTop*.8+uLow*.18,mix(.15,.95,under)*mix(.55,1.,uCover)); c=mix(c,lit,k*smoothstep(.0,.10,y)*mix(.85,.96,uCover)); c+=uFlash*vec3(.75,.85,1.)*(.3+k*.7);
    gl_FragColor=vec4(c,1.); ${OUT}
  }`;
const PLATE = /* glsl */`
  precision highp float; varying vec2 vUv; uniform sampler2D tSun, tSky, tA, tM, tW; uniform vec3 uSunL, uSkyL, uAir; uniform float uHaze, uTime, uSway, uShimmer, uFlash, uFade, uRainy;
  void main(){
    float hz=texture2D(tM,vUv).r; vec2 uv=vUv; float w=texture2D(tW,vUv).r*uSway; uv.x+=w*(sin(uTime*1.3+uv.x*31.+uv.y*17.)*.6+sin(uTime*2.7+uv.x*83.)*.4)*.0011; uv.y+=w*sin(uTime*1.9+uv.x*47.)*.0004;
    uv.x+=uShimmer*sin(uv.y*620.-uTime*7.)*.00022*smoothstep(.62,.40,uv.y);
    float a=texture2D(tA,uv).r; if(a<.004) discard; vec3 s=texture2D(tSun,uv).rgb, k=texture2D(tSky,uv).rgb; s*=s*2.6; k*=k*2.6;
    vec3 c=s*uSunL+k*uSkyL; c=mix(c,c*vec3(.80,.86,.88),uRainy*.5); float T=pow(max(.0001,1.-hz),uHaze); c=mix(uAir,c,T)+uFlash*k*1.3; gl_FragColor=vec4(c,a*uFade); ${OUT}
  }`;

export async function makeStage(canvas, base, { onPick, onPlace, onReady } = {}) {
  const phone = Math.min(innerWidth, innerHeight) < 520 || /Android|iPhone|iPad/i.test(navigator.userAgent);
  const COAT = phone ? 9 : 14, CLOSE = phone ? 13 : 22; setShells(CLOSE);
  const v = makeView(canvas, { maxRatio: phone ? 1.6 : 1.75, shadows: true, alpha: false }), { scene, camera } = v;
  const now = structuredClone({ haze: .5, cover: .4, glow: .2, wind: .3, pupil: .3 }); for (const k of ["sun", "sky", "top", "low", "air", "key", "fill"]) now[k] = WEATHER.calm[k].clone();
  let want = WEATHER.calm, rainNow = 0, rainWant = 0, flash = 0, state = "calm";

  /* ---------- sky ---------- */
  const skyU = { uTop: { value: now.top }, uLow: { value: now.low }, uSunC: { value: now.sun }, uCover: { value: .4 }, uGlow: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 }, uTan: { value: new THREE.Vector4() } };
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: skyU, depthTest: false, depthWrite: false, vertexShader: "uniform vec4 uTan; varying vec2 vT; void main(){ vT=mix(uTan.xz,uTan.yw,position.xy*.5+.5); gl_Position=vec4(position.xy,1.,1.); }", fragmentShader: SKY }));
  skyMesh.frustumCulled = false; skyMesh.renderOrder = -10; scene.add(skyMesh);

  /* ---------- landscape plates, laid over simple shapes so they shift as you look around ---------- */
  const plates = new THREE.Group(); scene.add(plates);
  const flat = v => { const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1); t.needsUpdate = true; return t; }, none = flat(0);
  const surface = depth => { const g = new THREE.PlaneGeometry(1, 1, 24, 60), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const tx = (uv.getX(i) * 2 - 1) * TX, ty = TB + uv.getY(i) * TH, z = depth(ty); p.setXYZ(i, tx * z, ty * z, -z); } return g; };
  const plate = (order, depth) => { const u = { tSun: { value: null }, tSky: { value: null }, tA: { value: null }, tM: { value: none }, tW: { value: none }, uSunL: { value: now.sun }, uSkyL: { value: now.sky }, uAir: { value: now.air }, uHaze: { value: 1 }, uTime: skyU.uTime, uSway: { value: 1 }, uShimmer: { value: 0 }, uFlash: skyU.uFlash, uFade: { value: 1 }, uRainy: { value: 0 } };
    const m = new THREE.Mesh(surface(depth), new THREE.ShaderMaterial({ uniforms: u, transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, depthTest: false, vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: PLATE })); m.renderOrder = order; m.frustumCulled = false; m.visible = false; plates.add(m); return { m, u }; };
  const far = plate(-9, () => 1600), farNext = plate(-8.5, () => 1600), mid = plate(-8, ty => ty < 0 ? Math.min(88, 6 / -ty) : 88), near = plate(-5, () => 15);
  const load = async (p, name) => { const [a, b, c, d] = await Promise.all(["sun", "sky", "a", "m"].map(k => texture(`${base}img/${name}-${k}.webp`))); p.u.tSun.value = a; p.u.tSky.value = b; p.u.tA.value = c; p.u.tM.value = d; p.m.visible = true; };
  near.u.tW.value = flat(200);
  let cityNow = "", front = far, back = farNext, fading = 0;
  async function setCity(slug) { if (slug === cityNow) return; cityNow = slug; await load(back, slug); if (cityNow !== slug) return; const old = front.u; back.m.renderOrder = -8.5; front.m.renderOrder = -9; [front, back] = [back, front]; front.u.uFade.value = old.tSun.value ? 0 : 1; fading = 1; }

  /* ---------- verandah ---------- */
  const [wood, woodH] = await Promise.all([texture(base + "img/deck.webp", { srgb: true, repeat: [7.5, 2.2] }), texture(base + "img/deck-h.webp", { repeat: [7.5, 2.2] })]);
  const deckMat = new THREE.MeshStandardMaterial({ map: wood, bumpMap: woodH, bumpScale: 2.2, roughnessMap: null, roughness: .74, envMapIntensity: .55 });
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(24, 9.2), deckMat); deck.rotation.x = -Math.PI / 2; deck.position.set(0, 0, 2.95); deck.receiveShadow = true; scene.add(deck);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(24, .16, .10), new THREE.MeshStandardMaterial({ color: 0x4d3423, roughness: .8 })); lip.position.set(0, -.05, -1.68); scene.add(lip);
  const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(3.2, 4.6, 4.4); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -4.6, right: 4.6, top: 3.6, bottom: -3.6, near: .5, far: 14 }); sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 1024); sun.shadow.radius = 5; sun.shadow.bias = -.0012; scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x4a4632, 1); scene.add(hemi); light.sun.value.set(.50, .66, .60).normalize();

  /* ---------- bowls ---------- */
  const nameTag = (name, cat) => { const c = document.createElement("canvas"); c.width = 1024; c.height = 128; const x = c.getContext("2d"); x.fillStyle = "#f3efe4"; x.fillRect(0, 0, 1024, 128); x.fillStyle = cat ? "#b8323c" : "#1f5a78"; x.font = "74px Rakkas, serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(name, 512, 56);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { x.save(); x.translate(512 + s * (150 + k * 70), 52); for (let p = 0; p < 5; p++) { x.rotate(Math.PI * .4); x.beginPath(); x.ellipse(0, -13, 8, 13, 0, 0, 7); x.fill(); } x.restore(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const enamel = new THREE.MeshStandardMaterial({ color: 0xf1ede2, roughness: .22, envMapIntensity: .8 }), rimBlue = c => new THREE.MeshStandardMaterial({ color: c, roughness: .25 }), V2 = (x, y) => new THREE.Vector2(x, y);
  const outer = new THREE.LatheGeometry([V2(.165, 0), V2(.193, .016), V2(.214, .050), V2(.239, .100), V2(.262, .15)], 48, Math.PI), inner = new THREE.LatheGeometry([V2(.262, .15), V2(.245, .148), V2(.222, .09), V2(.19, .035), V2(.0, .026)], 48), rim = new THREE.TorusGeometry(.256, .0095, 10, 56);
  const inR = y => .19 + (y - .035) / .113 * .052;

  /* ---------- animals ---------- */
  const herd = await (await fetch(base + "animals/herd.json")).json(), names = ["kopi", "santan", "roti", "kaya", "kicap", "onde"], SHOW = { kopi: "Kopi", santan: "Santan", roti: "Roti", kaya: "Kaya", kicap: "Kicap", onde: "Onde" };
  const bins = await Promise.all(names.map(n => loadMesh(base, n)));
  const pals = names.map((n, i) => {
    const a = makeAnimal(herd[n], bins[i]), cat = herd[n].kind === "cat"; a.setShells(COAT); scene.add(a.root); a.cat = cat; a.level = 0; a.want = 0; a.joy = 0; a.look = 0; a.lt = new THREE.Vector3(0, 1, 4);
    const b = new THREE.Group(); const o = new THREE.Mesh(outer, new THREE.MeshStandardMaterial({ map: nameTag(SHOW[n], cat), roughness: .24, envMapIntensity: .8 })), k = new THREE.Mesh(inner, enamel), r = new THREE.Mesh(rim, rimBlue(cat ? 0x9e2430 : 0x1d4f6e)); r.rotation.x = Math.PI / 2; r.position.y = .149; o.castShadow = r.castShadow = true; b.add(o, k, r); b.scale.setScalar(cat ? .88 : 1); scene.add(b); a.bowl = b; return a;
  });
  // kibble: 80 pieces heaped in each bowl, plus a pool that falls in when money arrives
  const kibGeo = new THREE.SphereGeometry(.0235, 8, 6); kibGeo.scale(1, .58, 1); const kibMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85, envMapIntensity: .35 }), HEAP = 84, POOL = 260;
  const heap = new THREE.InstancedMesh(kibGeo, kibMat, HEAP * 6), pool = new THREE.InstancedMesh(kibGeo, kibMat, POOL); heap.frustumCulled = pool.frustumCulled = false; pool.castShadow = true; scene.add(heap, pool);
  const under = pals.map(a => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshStandardMaterial({ color: 0x5f3a1d, roughness: 1 })); m.rotation.x = -Math.PI / 2; a.bowl.add(m); return m; });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3(), E = new THREE.Euler(); const tint = [0x8d5a2c, 0x7a4a24, 0xa06a35, 0x6b4020].map(c => new THREE.Color(c));
  for (let i = 0; i < HEAP * 6; i++) heap.setColorAt(i, tint[(i * 7) % 4]); for (let i = 0; i < POOL; i++) { pool.setColorAt(i, tint[i % 4]); pool.setMatrixAt(i, M.makeScale(0, 0, 0)); }
  const rnd = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
  function fillHeap(a, i) {
    const L = a.level, y = .035 + L * .098, r = inR(y) - .012, sc = a.bowl.scale.x; under[i].visible = L > .004; under[i].position.y = y - .012; under[i].scale.setScalar(Math.max(.001, r * (L < .08 ? .35 + L * 8 : 1)));
    for (let k = 0; k < HEAP; k++) { const n = i * HEAP + k, f = (k + .5) / HEAP, rr = Math.sqrt(f) * r * .94 * (L < .08 ? .35 + L * 8 : 1), an = k * 2.39996 + rnd(n), on = L > .004 && (L > .06 || f < L * 16); P.set(Math.cos(an) * rr, y + (1 - f) * .052 * Math.min(1, L * 3) + rnd(n + 9) * .012, Math.sin(an) * rr).multiplyScalar(sc).add(a.bowl.position); E.set(rnd(n + 1) * .9 - .45, rnd(n + 2) * 6, rnd(n + 3) * .9 - .45); heap.setMatrixAt(n, on ? M.compose(P, Q.setFromEuler(E), S.setScalar(sc * (.9 + rnd(n + 5) * .35))) : M.makeScale(0, 0, 0)); }
    heap.instanceMatrix.needsUpdate = true;
  }
  const drops = Array.from({ length: POOL }, () => ({ on: false, wait: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), a: 0 })); let nextDrop = 0;

  /* ---------- rain, drips from the eave, splashes ---------- */
  const quad = n => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.setAttribute("aS", new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n; return g; };
  const wet = { uTime: skyU.uTime, uAmt: { value: 0 }, uWind: light.wind, uCol: { value: now.low } }, fx = (geo, vs, fs, order) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: wet, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false })); m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };
  const RAINS = phone ? 700 : 1500, rain = fx(quad(RAINS), `attribute vec4 aS; uniform float uTime,uWind; varying float vA; void main(){ float z=-2.1-aS.z*aS.z*34.; float H=14.; float sp=15.+aS.w*6.; float y=H-mod(aS.y*H+uTime*sp,H)-4.5; float x=(aS.x-.5)*(12.-z*1.25); vec2 lean=vec2(uWind*.16+.02,1.); float len=.55+aS.w*.5; vec4 p=viewMatrix*vec4(x-y*lean.x,y,z,1.); p.xy+=vec2(position.x*(.0045-z*.00042),0.)+lean*position.y*len*vec2(-1.,1.); vA=(1.-abs(position.y-.5)*1.7)*(.55+.45*aS.w); gl_Position=projectionMatrix*p; }`,
    `uniform vec3 uCol; uniform float uAmt; varying float vA; void main(){ gl_FragColor=vec4(uCol*1.35+.16,vA*.62*min(1.,uAmt*1.6)); ${OUT} }`, -4);
  const drip = fx(quad(150), `attribute vec4 aS; uniform float uTime; varying float vA; void main(){ float x=(aS.x-.5)*15.; float per=.55+aS.w*.9; float t=fract(uTime/per+aS.y); float y=4.6-t*t*4.75; vec4 p=viewMatrix*vec4(x,y,-1.78-aS.z*.05,1.); p.xy+=vec2(position.x*.0085,position.y*(.05+.30*t)); vA=.75*(1.-abs(position.y-.4)); gl_Position=projectionMatrix*p; }`,
    `uniform vec3 uCol; uniform float uAmt; varying float vA; void main(){ gl_FragColor=vec4(uCol*1.5+.25,vA*smoothstep(.0,.6,uAmt)); ${OUT} }`, 1);
  const splash = fx(quad(110), `attribute vec4 aS; uniform float uTime; varying vec2 vQ; varying float vT; void main(){ float per=.4+aS.w*.5; float n=floor(uTime/per+aS.y); vT=fract(uTime/per+aS.y); float x=(fract(aS.x+n*.618)-.5)*15.; vQ=vec2(position.x,position.y*2.-1.); float r=.03+.085*vT; gl_Position=projectionMatrix*viewMatrix*vec4(x+vQ.x*r,.012,-1.45+aS.z*.32-vQ.y*r,1.); }`,
    `uniform vec3 uCol; uniform float uAmt; varying vec2 vQ; varying float vT; void main(){ float d=length(vQ); float a=smoothstep(.30,.0,abs(d-.8))*(1.-vT); gl_FragColor=vec4(uCol*1.6+.2,a*.7*smoothstep(.0,.6,uAmt)); ${OUT} }`, 1);
  // soft contact shadows, so nobody floats
  const blobT = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, "rgba(10,6,3,.85)"); g.addColorStop(.55, "rgba(10,6,3,.42)"); g.addColorStop(1, "rgba(10,6,3,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const blob = (w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: blobT, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .006; m.renderOrder = .5; return m; };
  for (const a of pals) { const b = blob(.98, .95); b.position.z = -.04; a.root.add(b); const c = blob(.66, .66); a.bowl.add(c); }

  let slowBy = 0; const dress = () => pals.forEach((a, i) => a.setShells(Math.round((i === focus ? CLOSE : COAT) * [1, .75, .6, .5][slowBy])));

  /* ---------- framing: one row on a wide screen, two staggered rows on a narrow one ---------- */
  const cam = { x: 0, y: 1.5, z: 6.6, hw: .5, b: -.31 }, goal = { ...cam }; let focus = -1, spread = 1;
  function arrange() {
    const A = v.w / v.h; spread = clamp((A - .55) / (1.55 - .55)); const step = .45 + .53 * spread, back = .95 - .72 * spread;
    pals.forEach((a, i) => { const x = (i - 2.5) * step, behind = !a.cat && i !== 5 || i === 4 ? 1 : 0; const alt = i % 2; const z = alt ? .32 : .32 - back; a.root.position.set(x, 0, z); a.root.rotation.y = -x * .085 + (alt ? .10 : -.08); a.bowl.position.set(x + Math.sin(a.root.rotation.y) * .5, 0, z + .54); fillHeap(a, i); });
    reframe(true);
  }
  function reframe(snap) {
    const A = v.w / v.h;
    if (focus < 0) { const W = 5 * (.45 + .53 * spread) + .80 + .35 * spread; goal.x = 0; goal.y = 1.5; goal.z = 6.6; goal.hw = W / 2 / 6.05; if (2 * goal.hw / A < .50) goal.hw = .25 * A; goal.b = -1.5 / 5.40 - 2 * goal.hw / v.w * (A > 1 ? 36 : 46); }
    else { const a = pals[focus], p = a.root.position; goal.z = p.z + 3.4; goal.y = a.cat ? 1.02 : 1.16; const h = Math.max(.47, .40 / Math.min(1, A * 1.05)); goal.hw = h * A / 2; goal.b = -goal.y / 2.60 - 2 * goal.hw / v.w * 40; goal.x = p.x + (A > 1.1 ? goal.hw * .42 * 3.4 : 0); if (A <= 1.1) goal.b -= .0; }
    if (snap) Object.assign(cam, goal);
  }
  function lens(px, py) {   // the window stays put while the eye moves, which is what gives the depth
    const n = .1, dz = cam.z, l = -cam.hw - px / dz, r = cam.hw - px / dz, h = 2 * cam.hw * v.h / v.w, b = cam.b - py / dz, t = b + h;
    camera.position.set(cam.x + px, cam.y + py, cam.z); camera.near = n; camera.far = 5000; camera.projectionMatrix.makePerspective(l * n, r * n, t * n, b * n, n, 5000, camera.coordinateSystem); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); camera.updateMatrixWorld();
    skyU.uTan.value.set(l, r, b, t); plates.position.set(cam.x * .35, cam.y, cam.z);
  }
  v.onSize = () => { pixels.value.set(v.w * v.ratio, v.h * v.ratio); arrange(); };
  v.onSlow = n => { slowBy = Math.min(3, n); dress(); if (n > 1) v.renderer.shadowMap.autoUpdate = n < 3; };

  /* ---------- pointer ---------- */
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -2.6), hit = new THREE.Vector3(), ball = new THREE.Sphere();
  const under_ = () => { ray.ray.origin.copy(camera.position); P.set(v.pointer.x, v.pointer.y, .5).applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(camera.matrixWorld); ray.ray.direction.copy(P).sub(camera.position).normalize(); let best = -1, d = 1e9; pals.forEach((a, i) => { for (const [y, r] of [[a.cat ? .78 : .92, .24], [.35, .34]]) { ball.center.copy(a.root.position).add(P.set(0, y, .04)); ball.radius = r; if (ray.ray.intersectSphere(ball, P)) { const q = P.distanceTo(camera.position); if (q < d) { d = q; best = i; } } } }); return best; };
  let hover = -1; canvas.addEventListener("click", () => { const i = under_(); if (i >= 0) { pals[i].joy = 1.6; } onPick?.(i); }); canvas.style.touchAction = "pan-y";
  const eyeOn = new THREE.Vector3();

  /* ---------- every frame ---------- */
  let px = 0, py = 0;
  v.frame = (dt, t) => {
    const calm = still.matches; for (const k of ["sun", "sky", "top", "low", "air", "key", "fill"]) now[k].lerp(want[k], 1 - Math.exp(-dt * 2.4)); for (const k of ["haze", "cover", "glow", "wind", "pupil"]) now[k] = ease(now[k], want[k], dt, 2.4); rainNow = ease(rainNow, rainWant, dt, 2.2); flash = Math.max(0, flash - dt * 1.7);
    skyU.uTime.value = calm ? 0 : t; skyU.uCover.value = now.cover; skyU.uGlow.value = now.glow; skyU.uFlash.value = flash * flash * .55; const rainy = clamp(rainNow * 1.4);
    for (const p of [far, farNext, mid, near]) { p.u.uHaze.value = p === far || p === farNext ? .12 + now.haze * .38 : now.haze * (p === near ? .5 : p === mid ? .85 : 1); p.u.uSway.value = calm ? 0 : (.35 + now.wind) * (p === near ? 5 : 1); p.u.uShimmer.value = calm ? 0 : now.glow > .95 ? 1 : 0; p.u.uRainy.value = rainy; }
    if (fading) { fading = Math.max(0, fading - dt * 1.4); front.u.uFade.value = 1 - fading; if (!fading && back.m.visible) back.m.visible = false; }
    pixels.value.set(v.w * v.ratio, v.h * v.ratio); light.sun.value.set(.50, .66, .60).normalize(); light.sunColor.value.copy(now.key); light.sky.value.copy(now.fill); light.time.value = calm ? 0 : t; light.wind.value = now.wind; sun.color.copy(now.key).multiplyScalar(1 / 3); sun.intensity = 3.1; hemi.color.copy(now.fill); hemi.intensity = 1.05; scene.environmentIntensity = .35 + .35 * clamp(now.key.r / 3); deckMat.roughness = .74 - .40 * rainy; deckMat.envMapIntensity = .5 + .5 * rainy;
    wet.uAmt.value = rainNow; rain.visible = drip.visible = splash.visible = rainNow > .01; rain.geometry.instanceCount = Math.round(RAINS * clamp(.18 + rainNow * .9));
    for (const k of ["x", "y", "z", "hw", "b"]) cam[k] = calm ? goal[k] : ease(cam[k], goal[k], dt, 3.6);
    const live = v.since < 6 && !calm; px = ease(px, live ? v.pointer.x * .30 : 0, dt, 3); py = ease(py, live ? v.pointer.y * .10 : 0, dt, 3); lens(px, py);
    // what they look at: you, the food falling, each other, or the weather
    const attentive = v.since < 2.8 && !phone; if (attentive) { P.set(v.pointer.x, v.pointer.y, .5).applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(camera.matrixWorld); ray.ray.origin.copy(camera.position); ray.ray.direction.copy(P).sub(camera.position).normalize(); if (!ray.ray.intersectPlane(plane, hit)) hit.set(0, 1, 4); if (v.inside && focus < 0) { const h = under_(); if (h !== hover) { hover = h; canvas.style.cursor = h >= 0 ? "pointer" : ""; } } }
    pals.forEach((a, i) => {
      const s = a.s, h = a.h.head, hungry = clamp((.55 - a.level) * 2.4), full = a.level > .985; a.joy = Math.max(0, a.joy - dt); a.look -= dt;
      if (attentive) eyeOn.copy(hit); else { if (a.look < 0) { a.look = 1.6 + Math.random() * 3.6; const w = Math.random(); if (w < .34) a.lt.set(camera.position.x + (Math.random() - .5), 1.3, 5); else if (w < .58 && !full) a.lt.copy(a.bowl.position).add(P.set(0, .1, .1)); else if (w < .8) a.lt.copy(pals[(i + (Math.random() < .5 ? 1 : 5)) % 6].root.position).add(P.set(0, .8, .9)); else a.lt.set((Math.random() - .5) * 8, 1.6, 2.5); } eyeOn.copy(a.lt); }
      if (a.eat > 0) { a.eat -= dt; eyeOn.copy(a.bowl.position).add(P.set(0, a.eat > 1.1 ? .9 : .15, .1)); }
      const dx = eyeOn.x - a.root.position.x, dy = eyeOn.y - h[1], dz = Math.max(.35, eyeOn.z - a.root.position.z - .1), yaw = Math.atan2(dx, dz) - a.root.rotation.y, pitch = -Math.atan2(dy, Math.hypot(dx, dz));
      s.tyaw = clamp(yaw * .8, -.72, .72); s.tpitch = clamp(pitch * .8 + hungry * .10, -.38, .52); s.ex = clamp(yaw - s.yaw, -.5, .5); s.ey = clamp(-(pitch - s.pitch), -.4, .4); s.troll = (a.cat ? .05 : .10) * Math.sin(i * 2.1 + Math.floor(t / 5 + i * .37) * 1.7) * (attentive ? 1.3 : .6);
      s.tear = hungry * .28 + (state === "storm" ? .22 : 0) - (attentive ? .06 : 0); s.tshut = a.joy > 0 && a.cat ? .60 : full ? .34 : state === "hot" ? .26 : 0; s.twag = a.joy > 0 || a.eat > 0 ? 1 : full ? .35 : 0; s.tpupil = now.pupil; a.update(calm ? 0 : dt, calm ? 0 : t);
      if (Math.abs(a.level - a.want) > .0004) { a.level = calm ? a.want : ease(a.level, a.want, dt, 3.2); if (Math.abs(a.level - a.want) < .001) a.level = a.want; fillHeap(a, i); }
    });
    let any = false; drops.forEach((d, i) => { if (!d.on) return; any = true; if ((d.wait -= dt) > 0) return; d.v.y -= 9 * dt; d.p.addScaledVector(d.v, dt); d.a += dt * 9; if (d.p.y < d.floor) { d.on = false; pool.setMatrixAt(i, M.makeScale(0, 0, 0)); return; } E.set(d.a + d.r.x, d.a * .7 + d.r.y, d.r.z); pool.setMatrixAt(i, M.compose(d.p, Q.setFromEuler(E), S.setScalar(1.1))); }); if (any) pool.instanceMatrix.needsUpdate = true;
    onPlace?.(pals.map(a => { const [x, y] = toScreen(v, a.bowl.position.x, 0, a.bowl.position.z + .27), [x2] = toScreen(v, a.bowl.position.x + .5, 0, a.bowl.position.z + .27); return { x, y, s: x2 - x }; }));
  };

  await Promise.all([load(mid, "mid"), load(near, "near"), texture(base + "img/mid-w.webp").then(t => { mid.u.tW.value = t; })]); arrange(); onReady?.();
  return {
    view: v, setCity, pals,
    weather(name, mm = 0) { if (name === "storm" && state !== "storm" && !still.matches) flash = 1; state = name; want = WEATHER[name]; rainWant = name === "rain" || name === "storm" ? clamp(.25 + mm / 46) : 0; },
    levels(list, jump) { list.forEach((x, i) => { const a = pals[i], up = x - a.want; a.want = x; if (jump) { a.level = x; fillHeap(a, i); return; } if (up > .004 && !still.matches) { a.eat = 2.1; const n = clamp(Math.round(up * 60), 5, 26); for (let k = 0; k < n; k++) { const d = drops[nextDrop = (nextDrop + 1) % POOL], b = a.bowl.position; d.on = true; d.wait = Math.random() * .55; d.p.set(b.x + (Math.random() - .5) * .16, 2.3 + Math.random() * .5, b.z + (Math.random() - .5) * .16); d.v.set(0, -1.2, 0); d.floor = .05 + a.level * .1; d.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); } } }); },
    focus(i) { focus = i; reframe(false); dress(); if (i >= 0) pals[i].joy = 1.2; }, get focused() { return focus; }, settle() { Object.assign(cam, goal); for (const k of ["sun", "sky", "top", "low", "air", "key", "fill"]) now[k].copy(want[k]); for (const k of ["haze", "cover", "glow", "wind", "pupil"]) now[k] = want[k]; rainNow = rainWant; fading = 0; front.u.uFade.value = 1; pals.forEach((a, i) => { a.level = a.want; fillHeap(a, i); }); },
  };
}
