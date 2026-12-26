// The record on a washing line: one slip for each day, pegged in order, each with its seal drawn as a batik flower.
// If a day doesn't fit the one before it, that slip and every later one lets go of the line.
import * as THREE from "../vendor/three.js";
import { makeView, toScreen, texture, still, ease, clamp } from "./engine.js";
import { batik } from "./batik.js";

const CW = 256, CH = 400, COLS = 8, ROWS = 4, GAP = .82, SW = .62, SH = SW * CH / CW, rnd = i => { const x = Math.sin(i * 91.7 + 4.1) * 43758.5; return x - Math.floor(x); };
export async function makeLine(canvas, base, { onPick, onPlace }) {
  const v = makeView(canvas, { fov: 26, exposure: .95, shadows: false, alpha: true }), { scene, camera } = v;
  const key = new THREE.DirectionalLight(0xfff0d8, 1.7); key.position.set(-3, 5, 6); scene.add(key, new THREE.HemisphereLight(0xeaf6ff, 0x9aa26a, 1.05));
  const art = document.createElement("canvas"); art.width = CW * COLS; art.height = CH * ROWS; const x = art.getContext("2d"), tex = new THREE.CanvasTexture(art); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const time = { value: 0 }, wind = { value: .5 };
  /* ---------- line, poles, pegs ---------- */
  const sag = q => -.10 * Math.sin(q * 1.9) - .05, bamboo = new THREE.MeshStandardMaterial({ color: 0xb59a4c, roughness: .55 }), knot = new THREE.MeshStandardMaterial({ color: 0x8b7434, roughness: .6 });
  const pole = at => { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.CylinderGeometry(.052, .064, 4, 14), bamboo); g.add(m); for (let i = 0; i < 9; i++) { const k = new THREE.Mesh(new THREE.TorusGeometry(.059, .008, 6, 18), knot); k.rotation.x = Math.PI / 2; k.position.y = -1.8 + i * .46; g.add(k); } g.position.set(at, -1.2, -.05); g.rotation.z = (rnd(at) - .5) * .05; scene.add(g); return g; };
  const poles = [pole(-1.1), pole(1)], ropeMat = new THREE.MeshStandardMaterial({ color: 0xc7b48a, roughness: .9 }); let rope = null;
  const slipGeo = new THREE.PlaneGeometry(SW, SH, 5, 8); slipGeo.translate(0, -SH / 2, 0); const pegGeo = new THREE.BoxGeometry(.030, .115, .034), pegMats = [0xc98f4e, 0xc7303c, 0x24566a, 0xe9a11c].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .6 }));
  const slips = Array.from({ length: COLS * ROWS }, (_, i) => {
    const g = slipGeo.clone(), uv = g.attributes.uv, c = i % COLS, r = Math.floor(i / COLS); for (let k = 0; k < uv.count; k++) uv.setXY(k, (c + uv.getX(k)) / COLS, 1 - (r + 1 - uv.getY(k)) / ROWS);
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: .95, side: THREE.DoubleSide }), u = { value: i * 1.7 }, loose = { value: 0 };
    m.onBeforeCompile = s => { Object.assign(s.uniforms, { uT: time, uW: wind, uI: u, uL: loose }); s.vertexShader = "uniform float uT,uW,uI,uL;\n" + s.vertexShader.replace("#include <begin_vertex>", "vec3 transformed=position; float dn=-position.y; transformed.z+=(sin(uT*1.7+uI)*.10+sin(uT*2.9+uI*2.+position.x*5.)*.035)*uW*dn*(1.-uL*.6)+sin(position.x*5.)*.012; transformed.x+=sin(uT*1.3+uI)*.02*uW*dn;"); }; m.customProgramCacheKey = () => "slip";
    const mesh = new THREE.Mesh(g, m), pegs = [-.17, .17].map((dx, k) => { const p = new THREE.Mesh(pegGeo, pegMats[(i + k) % 4]); scene.add(p); return p; }); mesh.visible = false; scene.add(mesh); return { mesh, pegs, loose, x: i * GAP, fall: 0, falling: false, vy: 0, y: 0, hop: 0, pick: 0 };
  });
  let days = [], picked = -1, broken = -1, at = 0, goal = 0, checking = -1, clock = 0;
  function draw(i) {
    const d = days[i], X = i % COLS * CW, Y = Math.floor(i / COLS) * CH, bad = broken >= 0 && i >= broken; x.save(); x.beginPath(); x.rect(X, Y, CW, CH); x.clip(); x.fillStyle = bad ? "#dcd6c6" : "#fbf5e2"; x.fillRect(X, Y, CW, CH); x.strokeStyle = bad ? "#a59f90" : "#d9cba4"; x.lineWidth = 5; x.strokeRect(X + 7, Y + 7, CW - 14, CH - 14);
    x.textAlign = "center"; x.fillStyle = "#122a29"; x.font = "46px Rakkas, serif"; x.fillText(d.label, X + CW / 2, Y + 58); batik(x, d.seal, X + CW / 2, Y + 170, 86, bad); x.fillStyle = "#122a29"; x.font = "42px Rakkas, serif"; x.fillText(d.total, X + CW / 2, Y + 314); x.font = "600 26px Hanken, sans-serif"; x.fillStyle = bad ? "#8f1f2c" : "#122a29"; x.fillText(bad ? "Doesn't fit" : d.lines, X + CW / 2, Y + 354); x.restore();
  }
  const max = () => Math.max(0, (days.length - 1) * GAP), span = () => Math.max(0, max() / 2 - half() + .9), half = () => Math.tan(camera.fov * Math.PI / 360) * camera.position.z * camera.aspect;
  const mid = () => max() / 2, keep = q => clamp(q, mid() - span(), mid() + span());
  v.onSize = () => { const phone = v.w < 640; camera.position.z = phone ? 5.4 : 5.6; camera.fov = 26; goal = keep(goal); at = keep(at); };
  /* ---------- drag along the line, or pick a slip ---------- */
  let drag = null, spin = 0; canvas.style.touchAction = "pan-y"; canvas.style.cursor = "grab";
  const ray = new THREE.Raycaster(), under = () => { ray.setFromCamera(v.pointer, camera); const h = ray.intersectObjects(slips.filter(s => s.mesh.visible).map(s => s.mesh))[0]; return h ? slips.findIndex(s => s.mesh === h.object) : -1; };
  canvas.addEventListener("pointerdown", e => { drag = { x: e.clientX, from: goal, moved: false, last: e.clientX }; });
  addEventListener("pointermove", e => { if (!drag) return; const d = e.clientX - drag.x; if (Math.abs(d) > 6) { drag.moved = true; canvas.style.cursor = "grabbing"; } if (drag.moved) { goal = keep(drag.from - d / v.w * half() * 2); spin = (drag.last - e.clientX) / v.w * half() * 2; drag.last = e.clientX; } });
  addEventListener("pointerup", () => { if (!drag) return; if (drag.moved) goal = keep(goal + spin * 8); drag = null; canvas.style.cursor = "grab"; }); addEventListener("pointercancel", () => { drag = null; });
  canvas.addEventListener("click", () => { const i = under(); if (i >= 0 && Math.abs(at - goal) < .3) onPick?.(i); });
  v.frame = (dt, t) => {
    const calm = still.matches; time.value = calm ? 0 : t; at = calm ? goal : ease(at, goal, dt, drag ? 22 : 5); const push = v.inside && v.since < 3 && !calm ? v.pointer.x : 0; camera.position.x = at; camera.position.y = -.38 + (calm ? 0 : Math.sin(t * .4) * .01); camera.rotation.set(0, ease(camera.rotation.y, -push * .02, dt, 3), 0); wind.value = ease(wind.value, .55 + Math.min(1.2, Math.abs(goal - at) * 1.5), dt, 3);
    if (checking >= 0) { clock += dt; const step = calm ? 0 : .055; while (checking < days.length && clock >= step) { clock -= step; slips[checking].hop = 1; checking++; if (!calm && checking * GAP > at + half() * .6) goal = keep(checking * GAP); } if (checking >= days.length) checking = -1; }
    slips.forEach((s, i) => { const on = i < days.length; s.mesh.visible = on; s.pegs.forEach(p => { p.visible = on; }); if (!on) return; const y0 = sag(s.x);
      s.hop = calm ? 0 : Math.max(0, s.hop - dt * 3.2); s.pick = calm ? +(i === picked) : ease(s.pick, +(i === picked), dt, 9);
      if (s.falling) { s.wait -= dt; if (s.wait <= 0) { s.vy += 5.5 * dt; s.fall = calm ? 1 : Math.min(1, s.fall + dt * 1.1); s.y = calm ? 9 : s.y + s.vy * dt * .9; s.loose.value = s.fall; } } else if (s.y) { s.y = calm ? 0 : ease(s.y, 0, dt, 6); s.fall = ease(s.fall, 0, dt, 6); s.loose.value = s.fall; if (s.y < .002) s.y = s.fall = 0; }
      const floor = .66 + rnd(i) * .14, rest = Math.min(s.y, floor); s.mesh.position.set(s.x + Math.sin(rest * 5 + i) * .10 * s.fall, y0 - rest + Math.sin(s.hop * Math.PI) * .09, s.pick * .42 + .03 * s.fall); s.mesh.rotation.set(-s.fall * 1.02 * Math.min(1, rest / floor), Math.sin(rest * 4 + i * 2) * .35 * s.fall, (rnd(i + 3) - .5) * .8 * s.fall); s.mesh.scale.setScalar(1 + s.pick * .06);
      s.pegs.forEach((p, k) => { const dx = (k ? 1 : -1) * .19; p.position.set(s.x + dx, sag(s.x + dx) + .012 + Math.sin(s.hop * Math.PI) * .05, s.pick * .40 + .012); p.rotation.z = (rnd(i + k) - .5) * .12; }); });
    onPlace?.({ at: v.w ? (at - mid()) / Math.max(.001, span()) : 0, more: span() > .01 });
  };
  function string() { if (rope) { scene.remove(rope); rope.geometry.dispose(); } const a = -1.1, b = max() + 1.1, n = Math.max(24, days.length * 6), g = new THREE.CylinderGeometry(.009, .009, 1, 6, n, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = a + (b - a) * (p.getY(i) + .5); p.setXYZ(i, q, sag(q) + .02 + p.getX(i), p.getZ(i)); } g.computeVertexNormals(); rope = new THREE.Mesh(g, ropeMat); rope.frustumCulled = false; scene.add(rope); poles[0].position.x = a; poles[1].position.x = b; }
  await Promise.all([document.fonts.load("46px Rakkas"), document.fonts.load("600 26px Hanken")]).catch(() => {});
  return {
    view: v,
    show(list, { end = true, jump = false } = {}) { const grew = list.length !== days.length; days = list.slice(-COLS * ROWS); days.forEach((_, i) => draw(i)); tex.needsUpdate = true; if (grew) { string(); goal = keep(end ? max() : 0); if (jump) at = goal; } },
    pick(i) { picked = i; if (i >= 0) goal = keep(i * GAP); }, step(n) { goal = keep(goal + n * GAP * 3); }, check() { checking = 0; clock = 0; if (!still.matches) goal = keep(0); },
    /** Days from `i` on no longer fit. -1 puts everything back. */
    snap(i) { broken = i; days.forEach((_, k) => draw(k)); tex.needsUpdate = true; slips.forEach((s, k) => { const off = i >= 0 && k >= i; if (off && !s.falling) { s.wait = (k - i) * .07; s.vy = 0; } s.falling = off; }); if (i >= 0) goal = keep((i + 1) * GAP); },
    settle() { at = goal; },
  };
}
