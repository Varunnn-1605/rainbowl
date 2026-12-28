// A sempoa, the bead abacus of old Malaysian shops. Its 100 beads are 100 animals with the same listing.
// Those that found homes sit on the left. Those still waiting after 100 days slide to the right, in red.
import * as THREE from "../vendor/three.js";
import { makeAnimal, loadMesh, light, pixels } from "./fur.js";
import { makeView, texture, still, ease, clamp, NOISE, OUT } from "./engine.js";

export const TINTS = ["#e8dc9a", "#b5cc62", "#739b36", "#35602c", "#c7303c"];
const ROWS = 10, COLS = 10, IN = 1.42, PITCH = .100, WIDE = .0835, rnd = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };

export async function makeSempoa(canvas, base, { place }) {
  const phone = Math.min(innerWidth, innerHeight) < 520 || /Android|iPhone|iPad/i.test(navigator.userAgent), SHELLS = phone ? 11 : 18;
  const v = makeView(canvas, { fov: 26, maxRatio: phone ? 1.6 : 1.75, shadows: true, alpha: false }), { scene, camera } = v;
  const [wood, woodH, herd] = await Promise.all([texture(base + "img/deck.webp", { srgb: true, repeat: [4.2, 1.2] }), texture(base + "img/deck-h.webp", { repeat: [4.2, 1.2] }), fetch(base + "animals/herd.json").then(r => r.json())]);

  /* ---------- a kopitiam wall: two coats of old paint, and palm shade moving across it ---------- */
  const wallU = { uTime: { value: 0 } }, wall = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), new THREE.ShaderMaterial({ uniforms: wallU, vertexShader: "varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: `
    precision highp float; varying vec2 vP; uniform float uTime; ${NOISE}
    float frond(vec2 p, float a, float len){ float c=cos(a), s=sin(a); p=mat2(c,-s,s,c)*p; float t=p.x/len; if(t<0.||t>1.) return 0.; float bend=p.y+t*t*.42; float rib=smoothstep(.045,.0,abs(bend)); float w=.40*sin(3.1416*clamp(t*.92+.06,0.,1.)); float leaf=smoothstep(.22,.86,abs(fract((p.x-abs(bend)*.85)*8.5)-.5)*2.); return max(rib*.6,leaf*smoothstep(w,w*.45,abs(bend)))*smoothstep(1.,.72,t); }
    void main(){ vec2 p=vP; float y=p.y+.62; float n=fbm(p*vec2(1.1,1.7)), g=fbm(p*9.); vec3 up=vec3(.80,.74,.55), dn=vec3(.13,.36,.33); vec3 c=mix(dn,up,smoothstep(-.012,.012,y+(g-.5)*.012)); c*=.86+.22*n+.08*g; float line=smoothstep(.030,.022,abs(y-.055)); c=mix(c,vec3(.40,.11,.10)*(.85+.3*n),line*.9);
      float wear=smoothstep(.60,.70,fbm(p*vec2(7.,9.)+7.))*smoothstep(.50,.66,fbm(p*vec2(1.3,2.1)+3.)); c=mix(c,vec3(.62,.64,.57),wear*.38); c*=1.-.16*smoothstep(-.75,-1.35,p.y);
      float sw=sin(uTime*.55)*.035+sin(uTime*1.27)*.014; vec2 q=p-vec2(-3.3,2.15); float sh=0.; sh=max(sh,frond(q,-.40+sw,3.7)); sh=max(sh,frond(q+vec2(.1,.0),-.82+sw*1.3,3.3)); sh=max(sh,frond(q,-.05+sw*.8,3.5)); sh=max(sh,frond(p-vec2(4.9,2.3),3.62-sw,3.2)); sh=max(sh,frond(p-vec2(4.9,2.2),3.98-sw*1.2,2.9));
      float sunny=smoothstep(-2.6,1.4,p.y+p.x*.12); c*=mix(.60,1.16,sunny*(1.-sh*.50)); c*=vec3(1.06,1.,.90); gl_FragColor=vec4(c,1.); ${OUT} }` })); wall.position.set(0, 1.35, -1.55); scene.add(wall);
  const topM = new THREE.MeshStandardMaterial({ map: wood, bumpMap: woodH, bumpScale: 1.5, roughness: .58, envMapIntensity: .5, color: 0xe2c9ae }), slab = new THREE.Mesh(new THREE.PlaneGeometry(12, 3.4), topM); slab.rotation.x = -Math.PI / 2; slab.position.set(0, 0, .15); slab.receiveShadow = true; scene.add(slab);
  const key = new THREE.DirectionalLight(0xfff0d8, 2.7); key.position.set(-2.2, 3.6, 3.0); key.castShadow = true; Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2, bottom: -2, near: .5, far: 9 }); key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -.0012; const hemi = new THREE.HemisphereLight(0xf2f0e2, 0x6a5038, 1.35); scene.add(key, key.target, hemi); scene.environmentIntensity = .55;

  /* ---------- the frame ---------- */
  const frame = new THREE.Group(), T = .072, H = ROWS * PITCH + .05, W = IN + T * 2, teak = new THREE.MeshStandardMaterial({ map: wood, color: 0x9a5f3a, roughness: .42, envMapIntensity: .7 }), brass = new THREE.MeshStandardMaterial({ color: 0xc99a3c, metalness: 1, roughness: .32 }); frame.position.set(.40, 0, -.20); frame.rotation.x = -.10; frame.rotation.y = -.10; scene.add(frame);
  const bar = (w, h, d, x, y, z = 0, mat = teak) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; frame.add(m); return m; }, TOPH = .135, y0 = .05 + T;
  bar(W + .10, T, .17, 0, .05 + T / 2 - .02); bar(W, TOPH, .10, 0, y0 + H + TOPH / 2); for (const s of [-1, 1]) { bar(T, H, .10, s * (IN / 2 + T / 2), y0 + H / 2); bar(.05, .05, .30, s * (IN / 2 - .02), .025, .02); for (const y of [y0 + .035, y0 + H + TOPH - .035]) bar(T + .008, .078, .108, s * (IN / 2 + T / 2), y, 0, brass); }
  const rodG = new THREE.CylinderGeometry(.0065, .0065, IN, 8), rowY = r => y0 + H - .025 - PITCH * (r + .5); for (let r = 0; r < ROWS; r++) { const m = new THREE.Mesh(rodG, brass); m.rotation.z = Math.PI / 2; m.position.y = rowY(r); frame.add(m); }
  const signC = document.createElement("canvas"); signC.width = 1024; signC.height = 96; const signT = new THREE.CanvasTexture(signC); signT.colorSpace = THREE.SRGBColorSpace; signT.anisotropy = 4; const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.24, .116), new THREE.MeshStandardMaterial({ map: signT, roughness: .6, transparent: true })); sign.position.set(0, y0 + H + TOPH / 2, .0515); frame.add(sign);
  const write = text => { const x = signC.getContext("2d"); x.clearRect(0, 0, 1024, 96); x.font = "72px Rakkas, serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "rgba(30,12,4,.55)"; x.fillText(text, 512, 47); x.fillStyle = "#f7dfa6"; x.fillText(text, 512, 44); signT.needsUpdate = true; };

  /* ---------- 100 beads ---------- */
  const V2 = (x, y) => new THREE.Vector2(x, y), beadG = new THREE.LatheGeometry([V2(.0075, -.0405), V2(.024, -.0395), V2(.0365, -.022), V2(.0455, -.004), V2(.0455, .004), V2(.0365, .022), V2(.024, .0395), V2(.0075, .0405)], 22); beadG.rotateZ(Math.PI / 2);
  const beadM = new THREE.InstancedMesh(beadG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .30, envMapIntensity: .85 }), ROWS * COLS); beadM.castShadow = beadM.receiveShadow = true; beadM.frustumCulled = false; frame.add(beadM);
  const tint = TINTS.map(c => new THREE.Color(c)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), left = c => -IN / 2 + WIDE * (c + .5) + .003;
  const list = Array.from({ length: ROWS * COLS }, (_, i) => ({ r: Math.floor(i / COLS), c: i % COLS, x: left(i % COLS), to: left(i % COLS), wait: 0, spin: rnd(i) * 6, col: tint[1].clone(), want: tint[1] })); let moving = true, ready = false;
  function count(n) {                         // n: how many beads belong to each of the five stages
    let i = 0; n.forEach((k, stage) => { for (; k > 0; k--, i++) { const b = list[i], to = stage === 4 ? -left(COLS - 1 - b.c) : left(b.c); b.want = tint[stage]; if (to !== b.to) { b.to = to; b.wait = (ready ? .04 : .5) + b.r * .055 + (to > b.x ? COLS - b.c : b.c) * .035; } } }); moving = true; if (still.matches) list.forEach(b => { b.x = b.to; b.wait = 0; b.col.copy(b.want); });
    ready = true;
  }

  /* ---------- the animal beside it ---------- */
  const spot = new THREE.Group(); spot.position.set(-.86, 0, -.16); spot.rotation.y = .30; scene.add(spot); let pal = null, who = "", joy = 0, lookT = 0; const lt = new THREE.Vector3(0, .8, 4), look = new THREE.Vector3(), meshes = {};
  async function seat(name) { if (who === name) return; who = name; const a = makeAnimal(herd[name], await (meshes[name] ??= loadMesh(base, name))); if (who !== name) return; if (pal) { spot.remove(pal.root); pal.root.traverse(o => o.material?.dispose?.()); } a.setShells(SHELLS); a.cat = herd[name].kind === "cat"; a.root.scale.setScalar(a.cat ? 1 : .94); pal = a; spot.add(a.root); lt.copy(frame.position).setY(.6); lookT = 2.6; }

  const lens = (w, h) => { camera.fov = clamp(2 * Math.atan(Math.tan(23 * Math.PI / 360) * Math.max(1, 1.62 / (w / h))) * 180 / Math.PI, 18, 62); camera.aspect = w / h; };
  const fit = () => { const { x, y, w, h } = place(v.w, v.h); lens(w, h); camera.setViewOffset(w, h, -x, -y, v.w, v.h); }; v.onSize = fit; fit(); v.onSlow = n => pal?.setShells(Math.round(SHELLS * [1, .75, .6, .5][Math.min(3, n)])); let px = 0, py = 0;
  canvas.style.touchAction = "pan-y"; canvas.addEventListener("click", () => { joy = 1.6; });
  v.frame = (dt, t) => {
    const calm = still.matches, live = v.since < 6 && !calm; px = ease(px, live ? v.pointer.x * .26 : 0, dt, 3); py = ease(py, live ? v.pointer.y * .10 : 0, dt, 3); camera.position.set(px - .02, .92 - py, 4.15); camera.lookAt(P.set(px * .25 - .02, .635, -.2)); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    wallU.uTime.value = calm ? 0 : t; pixels.value.set(v.w * v.ratio, v.h * v.ratio); light.sun.value.set(-.42, .70, .58).normalize(); light.sunColor.value.setRGB(2.5, 2.2, 1.75); light.sky.value.setRGB(.92, .95, .92); light.time.value = calm ? 0 : t; light.wind.value = .1;      // the animals' light is shared, so each picture sets its own
    if (moving) { moving = false; list.forEach((b, i) => { if (b.wait > 0) { b.wait -= dt; moving = true; } else { const was = b.x; b.x = calm ? b.to : ease(b.x, b.to, dt, 11); b.spin += (b.x - was) * 9; b.col.lerp(b.want, calm ? 1 : 1 - Math.exp(-dt * 7)); if (Math.abs(b.x - b.to) > .0004 || Math.abs(b.col.r - b.want.r) + Math.abs(b.col.g - b.want.g) > .004) moving = true; else { b.x = b.to; b.col.copy(b.want); } }
      beadM.setMatrixAt(i, M.compose(P.set(b.x, rowY(b.r), 0), Q.setFromEuler(E.set(b.spin, 0, 0)), ONE)); beadM.setColorAt(i, b.col); }); beadM.instanceMatrix.needsUpdate = true; beadM.instanceColor.needsUpdate = true; }
    if (!pal) return; joy = Math.max(0, joy - dt); lookT -= dt; if (lookT < 0) { lookT = 1.8 + Math.random() * 3; const w = Math.random(); w < .5 ? lt.set(px, 1.0, 4) : w < .85 ? lt.set(.3 + Math.random() * .6, .3 + Math.random() * .8, .1) : lt.set(-3, 1.2, 2); }
    look.copy(moving && ready ? P.set(.7, .7, .1) : v.since < 2.2 && !phone ? P.set(v.pointer.x * 1.6, .7 + v.pointer.y * .7, 1.6) : lt); const g = pal.s, h = pal.h.head, dx = look.x - spot.position.x, dy = look.y - h[1], dz = Math.max(.3, look.z - spot.position.z - .1), yaw = Math.atan2(dx, dz) - spot.rotation.y, pitch = -Math.atan2(dy, Math.hypot(dx, dz));
    g.tyaw = clamp(yaw * .8, -.74, .74); g.tpitch = clamp(pitch * .8, -.36, .52); g.ex = clamp(yaw - g.yaw, -.5, .5); g.ey = clamp(-(pitch - g.pitch), -.4, .4); g.troll = (pal.cat ? .05 : .11) * Math.sin(Math.floor(t / 5) * 1.7); g.tear = 0; g.tshut = joy > 0 && pal.cat ? .6 : 0; g.twag = joy > 0 ? 1 : .15; g.tpupil = .3; pal.update(calm ? 0 : dt, calm ? 0 : t);
  };
  await document.fonts.load("72px Rakkas").catch(() => {});
  return { view: v, count, seat, write, settle() { list.forEach(b => { b.x = b.to; b.wait = 0; b.col.copy(b.want); }); moving = true; } };
}
