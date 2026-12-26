// The shop counter: a donor's page in the book, a pen that writes it, coins, a rubber stamp, and two animals keeping watch.
// It is told what to write. It never works out money.
import * as THREE from "../vendor/three.js";
import { makeAnimal, loadMesh, light, pixels, setShells } from "./fur.js";
import { makeView, toScreen, texture, still, ease, clamp, NOISE, OUT } from "./engine.js";
import { WEATHER } from "./stage.js";

const W = .64, H = .92, PW = 760, PH = 1092, TOP = 112, ROW = 55; export const ROWS = 16;     // a page, on the counter and in pixels
const INK = "#22408f", RED = "#c2313b", rnd = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };

export async function makeLedger(canvas, base, { place, city }) {
  const phone = Math.min(innerWidth, innerHeight) < 520 || /Android|iPhone|iPad/i.test(navigator.userAgent), SHELLS = phone ? 11 : 17; setShells(SHELLS);
  const v = makeView(canvas, { fov: 27, maxRatio: phone ? 1.6 : 1.75, shadows: true, alpha: false }), { scene, camera } = v;
  const now = { haze: .5, cover: .4, glow: .2, wind: .3, pupil: .3 }; for (const k of ["sun", "sky", "top", "low", "air", "key", "fill"]) now[k] = WEATHER.calm[k].clone();
  let want = WEATHER.calm, rainNow = 0, rainWant = 0, flash = 0;

  /* ---------- outside: the city's landscape, out of focus ---------- */
  // ask for everything at once, so nothing waits in line
  const lands = Promise.all(["mid-sun", "mid-sky", "mid-a"].map(n => texture(`${base}img/${n}.webp`))), woods = Promise.all([texture(base + "img/deck.webp", { srgb: true, repeat: [4.6, 1.5] }), texture(base + "img/deck-h.webp", { repeat: [4.6, 1.5] })]), herds = fetch(base + "animals/herd.json").then(r => r.json()), meshes = { kaya: loadMesh(base, "kaya"), kopi: loadMesh(base, "kopi") }, cities = {}, cityOf = slug => cities[slug] ??= Promise.all(["sun", "sky", "a"].map(k => texture(`${base}img/${slug}-${k}.webp`)));
  if (city) cityOf(city).catch(() => {});
  const [near, nearSky, nearA] = await lands;
  const U = { tS: { value: null }, tK: { value: null }, tA: { value: null }, nS: { value: near }, nK: { value: nearSky }, nA: { value: nearA }, uSun: { value: now.sun }, uSky: { value: now.sky }, uTop: { value: now.top }, uLow: { value: now.low }, uAir: { value: now.air }, uHaze: { value: .5 }, uCover: { value: .4 }, uGlow: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 }, uRain: { value: 0 }, uIn: { value: 0 } };
  const out = new THREE.Mesh(new THREE.PlaneGeometry(22.4, 6.45), new THREE.ShaderMaterial({ uniforms: U, depthWrite: false, vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: `
    precision highp float; varying vec2 vUv; uniform sampler2D tS,tK,tA,nS,nK,nA; uniform vec3 uSun,uSky,uTop,uLow,uAir; uniform float uHaze,uCover,uGlow,uFlash,uTime,uRain,uIn; const float uLod=2.6; ${NOISE}
    vec4 land(sampler2D s, sampler2D k, sampler2D a, vec2 uv, float hz, float lod){ float al=texture2D(a,uv,lod).r; vec3 S=texture2D(s,uv,lod).rgb,K=texture2D(k,uv,lod).rgb; vec3 c=S*S*2.6*uSun+K*K*2.6*uSky; return vec4(mix(c,uAir,clamp(hz,0.,.93)),al); }
    vec4 soft(sampler2D s, sampler2D k, sampler2D a, vec2 uv, float hz, float r){ vec4 t=vec4(0.); for(int i=-1;i<2;i++) for(int j=-1;j<2;j++){ vec2 o=vec2(float(i),float(j)*2.17)*r; float w=(2.-abs(float(i)))*(2.-abs(float(j)))/16.; vec4 l=land(s,k,a,uv+o,hz,uLod); t+=vec4(l.rgb*l.a,l.a)*w; } return vec4(t.rgb/max(t.a,.001),t.a); }
    void main(){ vec2 q=vUv; float y=smoothstep(.42,.80,q.y); vec3 c=mix(uLow,uTop,pow(y,.8)); float m=fbm(vec2(q.x*7.+uTime*.02,q.y*11.)); c=mix(c,mix(uLow*1.2+uSun*.25,uTop*.8+uLow*.2,.5),smoothstep(.75-uCover*.45,1.05-uCover*.45,m+.12)*.9);
      float d=length((q-vec2(.66,.62))*vec2(1.6,1.)); c+=uSun*uGlow*(exp(-d*9.)*.8+exp(-d*3.)*.3); c+=uFlash*vec3(.75,.85,1.)*(.4+m*.6);
      vec2 p=vec2(q.x*1.6-.3,q.y); p.x=1.-abs(1.-abs(p.x)); p.x+=uRain*sin(q.y*60.+uTime*5.)*.0009; vec4 f=soft(tS,tK,tA,p,uHaze*.30+.06,.0029); c=mix(c,f.rgb,f.a*uIn); vec4 n=soft(nS,nK,nA,p,uHaze*.10,.0022); c=mix(c,n.rgb,n.a); gl_FragColor=vec4(c,1.); ${OUT} }` })); out.position.set(.5, -1.5, -7.4); out.renderOrder = -10; scene.add(out);
  let cityNow = ""; async function setCity(slug) { if (slug === cityNow) return; cityNow = slug; const t = await cityOf(slug); if (cityNow !== slug) return; [U.tS.value, U.tK.value, U.tA.value] = t; if (cityNow !== slug) return; U.uIn.value = 0; }

  /* ---------- the counter ---------- */
  const [wood, woodH] = await woods;
  const top = new THREE.MeshStandardMaterial({ map: wood, bumpMap: woodH, bumpScale: 1.6, roughness: .62, envMapIntensity: .5, color: 0xe8d3bd }), dark = new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: .75 });
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(11, 3.4), top); slab.rotation.x = -Math.PI / 2; slab.position.set(0, 0, .55); slab.receiveShadow = true; const edge = new THREE.Mesh(new THREE.BoxGeometry(11, .09, .05), dark); edge.position.set(0, -.045, -1.15); scene.add(slab, edge);
  for (const x of [-3.3, 3.3]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.17, 5, .17), dark); p.position.set(x, 1.6, -1.42); scene.add(p); }
  const key = new THREE.DirectionalLight(0xffffff, 3); key.position.set(-2.4, 4.2, 1.9); key.castShadow = true; Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.2, bottom: -2.2, near: .5, far: 9 }); key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -.0012; const hemi = new THREE.HemisphereLight(0xffffff, 0x6a5038, 1.2); scene.add(key, key.target, hemi); light.sun.value.set(-.46, .74, .50).normalize();

  /* ---------- the book ---------- */
  const book = new THREE.Group(); book.position.set(0, 0, .30); book.rotation.y = .055; scene.add(book);
  const cover = new THREE.MeshStandardMaterial({ color: 0x8f1f2c, roughness: .48 }), edges = new THREE.MeshStandardMaterial({ color: 0xe9dfc4, roughness: .95 });
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(W + .035, .012, H + .05), cover); c.position.set(s * (W + .035) / 2, .006, 0); const b = new THREE.Mesh(new THREE.BoxGeometry(W - .012, .030, H - .008), edges); b.position.set(s * (W - .012) / 2, .026, 0); c.castShadow = b.castShadow = c.receiveShadow = true; book.add(c, b); }
  const lift = x => .043 + .040 * (1 - Math.exp(-x / .018)) * Math.pow(1 - x / W, 1.7);
  const sheets = [0, 1, 2, 3].map(() => { const c = document.createElement("canvas"); c.width = PW; c.height = PH; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, x: c.getContext("2d"), t }; });
  const N = 30, leafGeo = () => { const g = new THREE.PlaneGeometry(1, 1, N, 1); return g; };
  /** Bend a page. turn 0 lies on the right, 1 lies on the left. */
  function bend(g, turn, flip) { const p = g.attributes.position, uv = g.attributes.uv, th = turn * Math.PI, curl = Math.sin(th) * 1.15; let x = 0, y = 0; const dx = W / N; for (let i = 0; i <= N; i++) { const s = i * dx, flat = lift(s) * Math.abs(Math.cos(th)) + .047 * Math.sin(th); if (i) { const a = th + curl * (.5 - s / W) * -1; x += Math.cos(a) * dx; y += Math.sin(a) * dx; }
      for (const j of [0, 1]) { const k = j * (N + 1) + i; p.setXYZ(k, x, flat + Math.max(0, y), (j - .5) * H); uv.setXY(k, flip ? 1 - i / N : i / N, 1 - j); } } p.needsUpdate = uv.needsUpdate = true; g.computeVertexNormals(); }
  const paperMat = t => new THREE.MeshStandardMaterial({ map: t, roughness: .93, envMapIntensity: .35 });
  const leftG = leafGeo(), rightG = leafGeo(); bend(leftG, 1, true); bend(rightG, 0, false); const mats = sheets.map(s => paperMat(s.t)); mats.forEach((m, i) => { m.side = THREE.DoubleSide; });
  const left = new THREE.Mesh(leftG, mats[0]), right = new THREE.Mesh(rightG, mats[1]); left.receiveShadow = right.receiveShadow = true; book.add(left, right);
  const leafG = leafGeo(), leafF = new THREE.Mesh(leafG, new THREE.MeshStandardMaterial({ map: sheets[1].t, roughness: .93 })), leafBg = leafGeo(), leafB = new THREE.Mesh(leafBg, new THREE.MeshStandardMaterial({ map: sheets[2].t, roughness: .93, side: THREE.BackSide })); leafF.castShadow = true; leafF.visible = leafB.visible = false; book.add(leafF, leafB);
  let turn = 0, turnTo = 0;
  function spread() { const mid = turn > .001 && turn < .999; leafF.visible = leafB.visible = mid; left.material = turn >= .999 ? mats[2] : mats[0]; right.material = turn > .001 ? mats[3] : mats[1]; if (mid) { bend(leafG, turn, false); bend(leafBg, turn, true); } }

  /* ---------- writing on it ---------- */
  const blank = (() => { const c = document.createElement("canvas"); c.width = PW; c.height = PH; const x = c.getContext("2d"); x.fillStyle = "#efe0b6"; x.fillRect(0, 0, PW, PH); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${rnd(i) > .5 ? "120,90,40" : "255,255,255"},${.015 + rnd(i + 5) * .02})`; x.beginPath(); x.arc(rnd(i * 3) * PW, rnd(i * 5) * PH, rnd(i * 7) * 34, 0, 7); x.fill(); }
    x.strokeStyle = "rgba(60,110,150,.50)"; x.lineWidth = 1.5; for (let y = TOP; y < PH - 30; y += ROW) { x.beginPath(); x.moveTo(0, y); x.lineTo(PW, y); x.stroke(); } x.strokeStyle = "rgba(196,60,70,.55)"; x.lineWidth = 2; for (const q of [104]) { x.beginPath(); x.moveTo(q, 0); x.lineTo(q, PH); x.stroke(); } return c; })();
  const hand = (x, text, px, py, size, color = INK, align = "left") => { x.font = `${size}px Kalam, "Comic Sans MS", cursive`; x.fillStyle = color; x.textAlign = align; x.save(); x.translate(px, py); x.rotate((rnd(py + px + text.length) - .5) * .012); x.fillText(text, 0, 0); x.restore(); };
  const pages = [null, null, null, null], shade = (x, i) => { const g = i % 2 ? x.createLinearGradient(0, 0, 90, 0) : x.createLinearGradient(PW, 0, PW - 90, 0); g.addColorStop(0, "rgba(70,45,20,.34)"); g.addColorStop(1, "rgba(70,45,20,0)"); x.fillStyle = g; x.fillRect(0, 0, PW, PH); };
  let wet = null;                                                                 // the row being written now
  function draw(i) {
    const { x, t } = sheets[i], p = pages[i]; x.drawImage(blank, 0, 0); shade(x, i); if (p) {
      if (p.title) { hand(x, p.title, 122, 82, 60); x.strokeStyle = INK; x.lineWidth = 3.5; x.beginPath(); x.moveTo(122, 97); const w = x.measureText(p.title).width; x.quadraticCurveTo(122 + w / 2, 90, 122 + w, 96); x.stroke(); }
      (p.rows || []).forEach((r, k) => { const y = TOP + (k + 1) * ROW - 11, live = wet && wet.page === i && wet.row === k; x.save(); if (live) { x.beginPath(); x.rect(0, y - ROW, PW * wet.done, ROW * 1.5); x.clip(); }
        if (r.day) hand(x, r.day, 92, y, 47, INK, "right"); hand(x, r.what, 122, y, r.size || 47, r.color); if (r.sen) hand(x, r.sen, PW - (r.twice ? 102 : 30), y, 48, r.color, "right"); if (r.twice) hand(x, "×2", PW - 28, y, 46, RED, "right"); x.restore(); });
      if (p.sum) { const y = PH - 36; x.strokeStyle = INK; x.lineWidth = 3; for (const o of [0, 8]) { x.beginPath(); x.moveTo(380, y - 50 + o); x.lineTo(PW - 28, y - 52 + o); x.stroke(); } hand(x, p.sum, PW - 30, y + 8, 56, INK, "right"); }
      if (p.stamp) stamped(x, p.stamp);
    } t.needsUpdate = true;
  }
  const pads = {}; function stamped(x, { word, small, good }) { const id = word + small; if (!pads[id]) { const c = document.createElement("canvas"); c.width = 560; c.height = 210; const q = c.getContext("2d"); q.strokeStyle = q.fillStyle = good ? "#b3202c" : "#3a3f66"; q.lineWidth = 11; q.beginPath(); q.roundRect(10, 10, 540, 190, 20); q.stroke(); q.lineWidth = 3; q.beginPath(); q.roundRect(25, 25, 510, 160, 12); q.stroke(); q.textAlign = "center"; q.font = `700 ${word.length > 9 ? 58 : 84}px Hanken, sans-serif`; q.fillText(word, 280, 104); q.font = "600 38px Hanken, sans-serif"; q.fillText(small, 280, 158); q.globalCompositeOperation = "destination-out"; for (let i = 0; i < 1300; i++) { q.globalAlpha = .25 + rnd(i) * .6; q.fillRect(rnd(i * 2 + 1) * 560, rnd(i * 3 + 2) * 210, 1 + rnd(i + 9) * 4, 1 + rnd(i + 4) * 3); } pads[id] = c; }
    x.save(); x.translate(PW / 2 + 40, PH - 205); x.rotate(-.085); x.globalAlpha = .88; x.globalCompositeOperation = "multiply"; x.drawImage(pads[id], -280, -105); x.restore(); }

  /* ---------- pen ---------- */
  const pen = new THREE.Group(); { const m = (c, r) => new THREE.MeshStandardMaterial({ color: c, roughness: r }), add = (g, mat, y) => { const q = new THREE.Mesh(g, mat); q.position.y = y; q.castShadow = true; pen.add(q); }; add(new THREE.CylinderGeometry(.0145, .0145, .36, 14), m(0xf3f0e6, .3), .24); add(new THREE.CylinderGeometry(.0150, .0045, .055, 14), m(0x1d3f94, .35), .033); add(new THREE.CylinderGeometry(.0150, .0150, .045, 14), m(0x1d3f94, .35), .44); add(new THREE.CylinderGeometry(.003, .001, .012, 8), m(0xb9a26a, .3), .004); }
  scene.add(pen); const restP = new THREE.Vector3(-.20, .016, .91), restQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, .12, -Math.PI / 2 + .02)), writeQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(.62, 0, -.52)), tip = new THREE.Vector3(); pen.position.copy(restP); pen.quaternion.copy(restQ); let penUp = 0;
  const onPage = (i, px, py, to) => { const rightSide = i % 2, s = clamp(rightSide ? px / PW : 1 - px / PW) * W; to.set(rightSide ? s : -s, lift(s) + .004, (py / PH - .5) * H); return book.localToWorld(to); };

  /* ---------- the rubber stamp ---------- */
  const chop = new THREE.Group(); { const g = new THREE.Mesh(new THREE.LatheGeometry([[0, .30], [.035, .295], [.052, .26], [.040, .215], [.022, .16], [.028, .09], [.075, .05], [.08, .045]].map(p => new THREE.Vector2(...p)), 28), new THREE.MeshStandardMaterial({ color: 0x9a6232, roughness: .38 })), b = new THREE.Mesh(new THREE.BoxGeometry(.46, .035, .17), new THREE.MeshStandardMaterial({ color: 0x7a4824, roughness: .5 })), r = new THREE.Mesh(new THREE.BoxGeometry(.45, .014, .16), new THREE.MeshStandardMaterial({ color: 0x8c2430, roughness: .8 })); b.position.y = .032; r.position.y = .008; for (const q of [g, b, r]) { q.castShadow = true; chop.add(q); } } scene.add(chop);
  const chopRest = new THREE.Vector3(.90, 0, .06); chop.position.copy(chopRest); chop.rotation.y = .5; let hit = null, shake = 0;

  /* ---------- coins: one for each ringgit ---------- */
  const MAX = 200, coinGeo = new THREE.CylinderGeometry(.044, .044, .0125, 26), rim = new THREE.MeshStandardMaterial({ metalness: .55, roughness: .34 }), piles = [[0xf0a21e, 0], [0xa9c0d2, 1]].map(([c, s]) => { const m = new THREE.InstancedMesh(coinGeo, rim.clone(), MAX); m.material.color.set(c); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return { m, s, n: 0, to: 0 }; }), O = new THREE.Object3D();
  function stack(p, k, fall) { const col = Math.floor(k / 10), h = k % 10, across = col % 4, deep = Math.floor(col / 4), x = p.s ? .80 + (col % 3) * .1 : .80 + across * .1, z = p.s ? .36 + Math.floor(col / 3) * .1 : .54 + deep * .098; O.position.set(x + (rnd(k + p.s * 50) - .5) * .008, .0063 + h * .0128 + fall, z + (rnd(k + 9) - .5) * .008); O.rotation.set(fall * 3, k, fall * 2); O.scale.setScalar(1); }
  function pile(p) { for (let k = 0; k < MAX; k++) { const s = clamp(p.n - k); if (s <= 0) O.scale.setScalar(0); else stack(p, k, (1 - s) * (1 - s) * .5); O.updateMatrix(); p.m.setMatrixAt(k, O.matrix); } p.m.instanceMatrix.needsUpdate = true; }
  piles.forEach(pile);

  /* ---------- two readers ---------- */
  const herd = await herds, blobT = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, "rgba(10,6,3,.8)"); g.addColorStop(.55, "rgba(10,6,3,.38)"); g.addColorStop(1, "rgba(10,6,3,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const pals = await Promise.all([["kaya", .46, -.62, .80, -.16], ["kopi", -.46, -.70, .76, .18]].map(async ([n, x, z, k, turnY], i) => { const a = makeAnimal(herd[n], await meshes[n]); a.setShells(SHELLS); a.cat = herd[n].kind === "cat"; a.root.position.set(x, 0, z); a.root.scale.setScalar(k); a.root.rotation.y = turnY; a.k = k; a.joy = 0; a.look = i; a.lt = new THREE.Vector3(0, .4, 2); const b = new THREE.Mesh(new THREE.PlaneGeometry(1, .95), new THREE.MeshBasicMaterial({ map: blobT, transparent: true, depthWrite: false })); b.rotation.x = -Math.PI / 2; b.position.set(0, .004, -.03); a.root.add(b); scene.add(a.root); return a; }));

  /* ---------- rain beyond the counter ---------- */
  const quad = n => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.setAttribute("aS", new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n; return g; }, DROPS = phone ? 420 : 900;
  const rain = new THREE.Mesh(quad(DROPS), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uAmt: U.uRain, uWind: light.wind, uCol: U.uLow }, vertexShader: "attribute vec4 aS; uniform float uTime,uWind; varying float vA; void main(){ float z=-1.75-aS.z*4.6; float y=5.-mod(aS.y*7.+uTime*(9.+aS.w*4.),7.); float x=(aS.x-.5)*(8.-z*1.3); vec4 p=viewMatrix*vec4(x-y*(uWind*.16+.02),y-1.6,z,1.); float len=.30+aS.w*.34; p.xy+=vec2(position.x*(.0030-z*.0007),0.)+vec2(uWind*.16+.02,1.)*len*position.y; vA=.5+.5*aS.w; gl_Position=projectionMatrix*p; }", fragmentShader: `uniform vec3 uCol; uniform float uAmt; varying float vA; void main(){ gl_FragColor=vec4(uCol*1.35+.16,vA*.55*min(1.,uAmt*1.6)); ${OUT} }` })); rain.frustumCulled = false; rain.renderOrder = -4; scene.add(rain);

  /* ---------- framing: the book sits in the part of the picture the form doesn't cover ---------- */
  const eye = new THREE.Vector3(0, 1.93, 2.98), aim = new THREE.Vector3(.08, .285, .0); let px = 0, py = 0;
  function frame() { const { x, y, w, h } = place(v.w, v.h), wide = w / h, need = 1.22; camera.fov = clamp(2 * Math.atan(Math.tan(29 * Math.PI / 360) * Math.max(1, need / wide)) * 180 / Math.PI, 20, 62); camera.aspect = w / h; camera.setViewOffset(w, h, -x, -y, v.w, v.h); }
  v.onSize = () => { pixels.value.set(v.w * v.ratio, v.h * v.ratio); frame(); }; frame();
  v.onSlow = n => { pals.forEach(a => a.setShells(Math.round(SHELLS * [1, .75, .6, .5][Math.min(3, n)]))); };

  const ray = new THREE.Raycaster(), P = new THREE.Vector3(), E = new THREE.Vector3(), hitP = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -1.2), penAt = new THREE.Vector3().copy(restP);
  canvas.addEventListener("click", () => pals.forEach(a => { a.joy = 1.4; })); canvas.style.touchAction = "pan-y";
  v.frame = (dt, t) => {
    const calm = still.matches; for (const k of ["sun", "sky", "top", "low", "air", "key", "fill"]) now[k].lerp(want[k], 1 - Math.exp(-dt * 2.4)); for (const k of ["haze", "cover", "glow", "wind", "pupil"]) now[k] = ease(now[k], want[k], dt, 2.4); rainNow = ease(rainNow, rainWant, dt, 2.4); flash = Math.max(0, flash - dt * 1.7);
    U.uTime.value = calm ? 0 : t; U.uHaze.value = now.haze; U.uCover.value = now.cover; U.uGlow.value = now.glow; U.uFlash.value = flash * flash * .5; U.uRain.value = calm ? Math.min(rainNow, .5) : rainNow; rain.visible = rainNow > .01; rain.geometry.instanceCount = Math.round(DROPS * clamp(.2 + rainNow * .8)); if (U.tS.value) U.uIn.value = calm ? 1 : ease(U.uIn.value, 1, dt, 2.2);
    light.sunColor.value.copy(now.key).multiplyScalar(.92); light.sky.value.copy(now.fill).multiplyScalar(1.02 + rainNow * .35); light.time.value = calm ? 0 : t; light.wind.value = now.wind * .4; key.color.copy(now.key).multiplyScalar(1 / 3); key.intensity = 3.0; hemi.color.copy(now.fill); hemi.intensity = 1.35; scene.environmentIntensity = .4 + .3 * clamp(now.key.r / 3);
    if (Math.abs(turn - turnTo) > .0005) { turn = calm ? turnTo : turn + clamp(turnTo - turn, -dt * 1.15, dt * 1.15); if (Math.abs(turn - turnTo) < .0006) turn = turnTo; spread(); }
    // the pen follows the row it is writing
    if (wet && turn === turnTo) { wet.done = calm ? 1 : wet.done + dt / wet.time; const y = TOP + (wet.row + 1) * ROW - 11; onPage(wet.page, 60 + (PW - 110) * clamp(wet.done), y - 6 - Math.abs(Math.sin(t * 34)) * 14, tip); penUp = 1; draw(wet.page); if (wet.done >= 1) { wet = null; draw(0); for (const i of [1, 2, 3]) draw(i); } } else penUp = Math.max(0, penUp - dt * 1.6);
    if (wet || penUp > .35) { penAt.lerp(tip, 1 - Math.exp(-dt * 26)); pen.quaternion.slerp(writeQ, 1 - Math.exp(-dt * 14)); } else { P.copy(restP); P.y += Math.min(.16, penAt.distanceTo(restP) * .25); penAt.lerp(P, 1 - Math.exp(-dt * 7)); pen.quaternion.slerp(restQ, 1 - Math.exp(-dt * 6)); } pen.position.copy(penAt);
    for (const p of piles) if (Math.abs(p.n - p.to) > .001) { const d = p.to - p.n; p.n = calm ? p.to : p.n + clamp(d, -dt * (14 + Math.abs(d) * 3), dt * (3 + Math.abs(d) * 2.2)); if (Math.abs(p.n - p.to) < .002) p.n = p.to; pile(p); }
    if (hit) { hit.t += dt / (calm ? .001 : 1.15); const q = hit.t; onPage(3, PW / 2 + 40, PH - 205, P); if (q < .45) { const k = q / .45; chop.position.lerpVectors(chopRest, P, k); chop.position.y += Math.sin(k * Math.PI * .5) * .42; chop.rotation.y = .5 + (.139 - .5) * k; } else if (q < .58) { const k = (q - .45) / .13; chop.position.copy(P); chop.position.y += .42 * (1 - k * k); } else { if (!hit.down) { hit.down = true; shake = calm ? 0 : 1; pages[3].stamp = hit.stamp; draw(3); pals.forEach(a => { a.joy = hit.stamp.good ? 2.2 : 0; }); } const k = clamp((q - .70) / .3); chop.position.lerpVectors(P, chopRest, k * k * (3 - 2 * k)); chop.position.y += Math.sin(k * Math.PI) * .3; chop.rotation.y = .139 + (.5 - .139) * k; } if (q >= 1) { chop.position.copy(chopRest); chop.rotation.y = .5; hit = null; } }
    shake = Math.max(0, shake - dt * 5); const live = v.since < 6 && !calm; px = ease(px, live ? v.pointer.x * .20 : 0, dt, 3); py = ease(py, live ? v.pointer.y * .08 : 0, dt, 3); camera.position.set(eye.x + px, eye.y - py + shake * .008, eye.z); camera.lookAt(P.copy(aim).setX(aim.x + px * .25)); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const attentive = v.since < 2.6 && !phone && !wet; if (attentive) { ray.ray.origin.copy(camera.position); P.set(v.pointer.x, v.pointer.y, .5).unproject(camera); ray.ray.direction.copy(P).sub(camera.position).normalize(); if (!ray.ray.intersectPlane(plane, hitP)) hitP.set(0, .4, 2); }
    pals.forEach((a, i) => { const s = a.s, h = a.h.head; a.joy = Math.max(0, a.joy - dt); a.look -= dt; if (a.look < 0) { a.look = 1.8 + Math.random() * 3.4; const w = Math.random(); w < .45 ? a.lt.set(px, 1.35, 3) : w < .8 ? a.lt.set((Math.random() - .5) * .5, .06, .35) : a.lt.copy(pals[1 - i].root.position).setY(.7); }
      E.copy(wet || penUp > .3 ? penAt : hit ? chop.position : attentive ? hitP : a.lt); const hy = h[1] * a.k, dx = E.x - a.root.position.x, dy = E.y - hy, dz = Math.max(.3, E.z - a.root.position.z - .1), yaw = Math.atan2(dx, dz) - a.root.rotation.y, pitch = -Math.atan2(dy, Math.hypot(dx, dz));
      s.tyaw = clamp(yaw * .8, -.72, .72); s.tpitch = clamp(pitch * .82, -.38, .56); s.ex = clamp(yaw - s.yaw, -.5, .5); s.ey = clamp(-(pitch - s.pitch), -.4, .4); s.troll = (a.cat ? .05 : .11) * Math.sin(i * 2.1 + Math.floor(t / 5 + i * .37) * 1.7); s.tear = flash > .1 ? .4 : want === WEATHER.storm ? .2 : 0; s.tshut = a.joy > 0 && a.cat ? .6 : 0; s.twag = a.joy > 0 ? 1 : .15; s.tpupil = now.pupil; a.update(calm ? 0 : dt, calm ? 0 : t); });
  };
  await Promise.all([document.fonts.load("36px Kalam"), document.fonts.load("700 84px Hanken")]).catch(() => {}); for (let i = 0; i < 4; i++) draw(i);
  return {
    view: v, setCity,
    weather(name, mm = 0) { if (name === "storm" && want !== WEATHER.storm && !still.matches) flash = 1; want = WEATHER[name]; rainWant = name === "rain" || name === "storm" ? clamp(.25 + mm / 46) : 0; },
    /** All four pages at once. `fresh` names the row to write in by hand. */
    write(next, { open = 0, fresh = null, time = .55 } = {}) { next.forEach((p, i) => { pages[i] = p; }); wet = fresh && !still.matches ? { ...fresh, done: 0, time } : null; turnTo = open; if (!v.time) { turn = open; } spread(); for (let i = 0; i < 4; i++) draw(i); },
    coins(gold, silver, jump) { [gold, silver].forEach((n, i) => { piles[i].to = Math.min(MAX, Math.max(0, n)); if (jump) { piles[i].n = piles[i].to; pile(piles[i]); } }); },
    stamp(stamp) { if (still.matches) { pages[3].stamp = stamp; draw(3); } else hit = { t: turn === turnTo ? 0 : -.8, stamp }; }, cheer() { pals.forEach(a => { a.joy = 1.6; }); },
    settle() { for (const k of ["sun", "sky", "top", "low", "air", "key", "fill"]) now[k].copy(want[k]); for (const k of ["haze", "cover", "glow", "wind", "pupil"]) now[k] = want[k]; rainNow = rainWant; turn = turnTo; spread(); U.uIn.value = 1; piles.forEach(p => { p.n = p.to; pile(p); }); wet = null; for (let i = 0; i < 4; i++) draw(i); },
  };
}
