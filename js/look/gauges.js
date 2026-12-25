// The month as a rack of glass rain gauges, one for each day. Water is rain, a small sun is a hot day.
import * as THREE from "../vendor/three.js";
import { makeView, toScreen, texture, still, ease, clamp, OUT } from "./engine.js";

export const glassMaterial = (tint = [.80, .93, .95], edge = .85) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTint: { value: new THREE.Color(...tint) }, uEdge: { value: edge } },
  vertexShader: `varying vec3 vN, vP; void main(){ mat4 m=modelMatrix;\n#ifdef USE_INSTANCING\n m=m*instanceMatrix;\n#endif\n vec4 w=m*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(m)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `varying vec3 vN, vP; uniform vec3 uTint; uniform float uEdge; void main(){ vec3 V=normalize(cameraPosition-vP), N=normalize(vN); float f=pow(1.-abs(dot(N,V)),2.2); vec3 R=reflect(-V,N); float s=smoothstep(.90,.97,dot(normalize(R*vec3(1.,.25,1.)),normalize(vec3(.62,.0,.78))))*.75+smoothstep(.95,.99,dot(normalize(R*vec3(1.,.25,1.)),normalize(vec3(-.70,.0,.70))))*.35; if(!gl_FrontFacing) s*=.25; gl_FragColor=vec4(uTint*(.55+.5*f)+s,clamp(.05+f*uEdge+s*.6,0.,1.)); ${OUT} }` });

const COL = { S: new THREE.Color(0x1f6f9e), R: new THREE.Color(0x3fa0c4), H: new THREE.Color(0x8fc3cf), "-": new THREE.Color(0x7fb9c9) };

export async function makeGauges(canvas, base, { onDay, onHover, onPlace }) {
  const v = makeView(canvas, { exposure: .95 }), { scene, camera } = v, MAX = 32, H = 2.5, o = new THREE.Object3D();
  const wood = await texture(base + "img/deck.webp", { srgb: true, repeat: [.12, 9] }); wood.rotation = Math.PI / 2;
  const plank = (w, h, d, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ map: wood, color: c, roughness: .7 })); m.position.set(0, y, z); scene.add(m); return m; };
  const rails = [plank(1, .22, 1.3, -.11, 0, 0xc9ab8d), plank(1, .16, .12, 1.72, -.44, 0xb59475)];
  const mk = (geo, mat, order) => { const m = new THREE.InstancedMesh(geo, mat, MAX); m.frustumCulled = false; m.renderOrder = order; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3); scene.add(m); return m; };
  const cyl = new THREE.CylinderGeometry(.305, .305, 1, 22, 1); cyl.translate(0, .5, 0); const tube = new THREE.CylinderGeometry(.345, .345, H, 26, 1, true); tube.translate(0, H / 2, 0); const lip = new THREE.TorusGeometry(.35, .035, 8, 26); lip.rotateX(Math.PI / 2); const foot = new THREE.CylinderGeometry(.36, .40, .10, 26); foot.translate(0, .05, 0);
  const water = mk(cyl, new THREE.MeshStandardMaterial({ transparent: true, opacity: .93, roughness: .08, envMapIntensity: 1.25 }), 1), ghost = mk(cyl, new THREE.MeshStandardMaterial({ transparent: true, opacity: .22, roughness: .3, depthWrite: false }), 1);
  const glass = mk(tube, glassMaterial(), 3), rim = mk(lip, new THREE.MeshStandardMaterial({ color: 0xdfeef0, roughness: .1, transparent: true, opacity: .55 }), 2), feet = mk(foot, new THREE.MeshStandardMaterial({ color: 0xb98d3f, roughness: .35, metalness: .75 }), 0);
  const suns = mk(new THREE.IcosahedronGeometry(.27, 3), new THREE.MeshBasicMaterial({ color: 0xffb52e }), 2), halo = mk(new THREE.PlaneGeometry(1.9, 1.9), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: "varying vec2 q; void main(){ q=uv*2.-1.; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }", fragmentShader: `varying vec2 q; void main(){ float d=length(q); gl_FragColor=vec4(1.6,.72,.14,pow(max(0.,1.-d),2.2)*.62); ${OUT} }` }), 4);
  const key = new THREE.DirectionalLight(0xfff1dc, 2.4); key.position.set(4, 7, 8); scene.add(key, new THREE.HemisphereLight(0xcfe6ee, 0x5a4634, 1.3));
  let days = [], extra = 0, at = 0, n = 31, hover = -1, held = false; const lv = new Float32Array(MAX), up = new Float32Array(MAX), sunS = new Float32Array(MAX);
  const X = i => i - (n - 1) / 2, level = w => w ? Math.max(.03, Math.min(1, Math.sqrt(w.rain / 90))) : 0;
  v.onSize = () => { if (!n) return; };
  const day = e => { const r = canvas.getBoundingClientRect(), f = (e.clientX - r.left) / r.width; let best = 0, d = 1e9; for (let i = 0; i < n; i++) { const x = toScreen(v, X(i), .8, 0)[0] / v.w, q = Math.abs(x - f); if (q < d) { d = q; best = i; } } return best; };
  canvas.addEventListener("pointerdown", e => { held = true; canvas.setPointerCapture(e.pointerId); onDay(day(e) + 1); }); canvas.addEventListener("pointermove", e => { const d = day(e); if (held) onDay(d + 1); if (d !== hover) { hover = d; } onHover?.(d, days[d], toScreen(v, X(d), H * tall + .5, 0)); });
  for (const k of ["pointerup", "pointercancel"]) canvas.addEventListener(k, () => { held = false; }); canvas.addEventListener("pointerleave", () => { hover = -1; onHover?.(-1); }); canvas.style.touchAction = "pan-y"; canvas.style.cursor = "ew-resize";
  let tilt = 0, tall = 1;
  v.frame = (dt, t) => {
    const calm = still.matches; tilt = ease(tilt, !calm && v.since < 4 ? clamp(v.pointer.x, -1, 1) : 0, dt, 3); const A = v.w / v.h, hw = (n / 2 + .35), z = 30, half = hw / z;
    tall = clamp((n + .7) / A * .62 / H, 1, 3.6); camera.position.set(tilt * 4.5, 8.2, z); camera.near = 1; camera.far = 80; const hh = half / A, cy = -8.2 / z + Math.max(hh - .012, .055), l = -half - tilt * 4.5 / z, b = cy - hh; camera.projectionMatrix.makePerspective(l, half * 2 + l, b + 2 * hh, b, 1, 80, camera.coordinateSystem); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); camera.updateMatrixWorld();
    rails[1].position.y = H * tall * .70; for (let i = 0; i < MAX; i++) {
      const w = days[i], on = i < n, played = i + 1 <= at; lv[i] = calm ? (played ? level(w) : 0) : ease(lv[i], played ? level(w) : 0, dt, 6.5); up[i] = calm ? (i + 1 === at ? 1 : 0) : ease(up[i], i + 1 === at ? 1 : i === hover ? .35 : 0, dt, 9); sunS[i] = calm ? (played && w?.verdict === "H" ? 1 : 0) : ease(sunS[i], played && w?.verdict === "H" ? 1 : 0, dt, 7);
      const x = X(i), y = up[i] * .42 * tall, k = on ? 1 : 0, wob = calm ? 0 : Math.sin(t * 9 + i) * .012 * Math.min(1, Math.abs((played ? level(w) : 0) - lv[i]) * 20);
      const put = (m, py, sx, sy = sx, sz = sx, rz = 0) => { o.position.set(x, py, 0); o.scale.set(sx * k, sy * k, sz * k); o.rotation.set(0, 0, rz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
      put(feet, y, 1); put(glass, y, 1, tall); put(rim, y + H * tall, 1); put(water, y + .10, lv[i] > .004 ? 1 : 0, Math.max(.001, lv[i] * (H * tall - .22)), lv[i] > .004 ? 1 : 0, wob); put(ghost, y + .10, w && !played ? 1 : 0, Math.max(.001, level(w) * (H * tall - .22)), w && !played ? 1 : 0);
      const s = sunS[i] * (1 + (calm ? 0 : Math.sin(t * 2.2 + i) * .05)); put(suns, y + H * tall + .40, s); o.position.set(x, y + H * tall + .40, .3); o.scale.setScalar(s * k); o.rotation.set(0, 0, 0); o.updateMatrix(); halo.setMatrixAt(i, o.matrix);
    }
    for (const m of [water, ghost, glass, rim, feet, suns, halo]) m.instanceMatrix.needsUpdate = true;
    onPlace?.(Array.from({ length: n }, (_, i) => toScreen(v, X(i), 0, .7)));
  };
  return { view: v, month(list, count, end) { days = list; extra = end ? 1 : 0; n = count; rails.forEach(r => { r.scale.x = n + 40; }); list.forEach((w, i) => { water.setColorAt(i, COL[w?.verdict || "-"]); ghost.setColorAt(i, COL[w?.verdict || "-"]); }); water.instanceColor.needsUpdate = ghost.instanceColor.needsUpdate = true; }, day(d) { at = d; } };
}
