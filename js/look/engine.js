// The small engine every 3D picture on the page shares: size, visibility, pointer and speed.
import * as THREE from "../vendor/three.js";
export const still = matchMedia("(prefers-reduced-motion: reduce)");
export const ease = (from, to, dt, rate) => from + (to - from) * (1 - Math.exp(-dt * rate));
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

let env;
/** Something for metal, glass and water to reflect: a bright cloudy sky over green ground. */
export function skyLight(renderer) {
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 32, 16), m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: "varying vec3 v; void main(){ v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying vec3 v; void main(){ vec3 d=normalize(v); float y=d.y; vec3 c=mix(vec3(.95,1.02,1.05),vec3(.45,.68,.95),smoothstep(0.,.9,y)); c=mix(c,vec3(.20,.24,.12),smoothstep(.03,-.12,y)); float w=smoothstep(.93,.985,dot(d,normalize(vec3(.5,.62,.62)))); c+=w*vec3(9.,7.6,5.6); c+=smoothstep(.86,.95,dot(d,normalize(vec3(-.75,.45,.5))))*vec3(1.6,1.8,2.); gl_FragColor=vec4(c,1.); }" });
  s.add(new THREE.Mesh(g, m)); const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .02).texture; p.dispose(); g.dispose(); m.dispose(); return t;
}

/** One canvas, one scene. `frame(dt, time, view)` runs only while the canvas is on screen. */
export function makeView(canvas, { fov = 30, maxRatio = 2, exposure = .8, shadows = false, alpha = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = exposure; renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, 1, .1, 5000); scene.environment = skyLight(renderer);
  const v = { canvas, renderer, scene, camera, w: 1, h: 1, ratio: Math.min(maxRatio, devicePixelRatio || 1), pointer: new THREE.Vector2(0, 0), inside: false, since: 99, time: 0, onSize: null, frame: null, slow: 0, onSlow: null, dirty: true };
  const size = () => { const r = canvas.getBoundingClientRect(); v.w = Math.max(1, r.width); v.h = Math.max(1, r.height); renderer.setPixelRatio(v.ratio); renderer.setSize(v.w, v.h, false); camera.aspect = v.w / v.h; camera.updateProjectionMatrix(); v.onSize?.(v); v.dirty = true; };
  new ResizeObserver(size).observe(canvas);
  const move = e => { const r = canvas.getBoundingClientRect(); v.pointer.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); v.inside = Math.abs(v.pointer.x) <= 1 && Math.abs(v.pointer.y) <= 1; if (v.inside) v.since = 0; v.dirty = true; };
  addEventListener("pointermove", move, { passive: true }); addEventListener("pointerdown", move, { passive: true });
  let seen = false, last = 0, id = 0, good = 0, tried = false; const gaps = [], full = v.ratio;
  // Judge speed by the typical frame, not the average, so a hiccup while something loads doesn't count.
  // Slow: draw fewer pixels, then ask for less detail. Smooth again for a while: go back to sharp, once.
  const judge = () => { const ms = gaps.sort((a, b) => a - b)[gaps.length >> 1]; gaps.length = 0; if (v.time < 2.5) return;
    if (ms > 27) { good = 0; if (v.ratio > .85) { v.ratio = Math.max(.8, v.ratio * .8); size(); } else v.onSlow?.(++v.slow); }
    else if (ms < 19 && v.ratio < full && !tried && ++good > 4) { tried = true; v.ratio = full; size(); } };
  const loop = now => {
    id = requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000 || .016); const gap = now - last; last = now; v.time += dt; v.since += dt;
    v.frame?.(dt, v.time, v); renderer.render(scene, camera);
    if (gap < 250 && gaps.push(gap) === 45) judge();
  };
  const run = on => { if (on === !!id) return; if (on) { last = performance.now(); gaps.length = 0; id = requestAnimationFrame(loop); } else { cancelAnimationFrame(id); id = 0; } };
  new IntersectionObserver(es => { seen = es.at(-1).isIntersecting; run(seen && !document.hidden); }, { rootMargin: "80px" }).observe(canvas);
  document.addEventListener("visibilitychange", () => run(seen && !document.hidden));
  v.size = size; v.stop = () => run(false); v.once = (dt = .016) => { v.time += dt; v.frame?.(dt, v.time, v); renderer.render(scene, camera); };
  size(); return v;
}

/** Where a point in the scene lands on the page, in pixels from the canvas corner. */
const tmp = new THREE.Vector3();
export function toScreen(v, x, y, z) { tmp.set(x, y, z).project(v.camera); return [(tmp.x + 1) / 2 * v.w, (1 - tmp.y) / 2 * v.h, tmp.z]; }
export const texture = (url, { srgb = false, repeat = null, mips = true } = {}) => new Promise((ok, no) => new THREE.TextureLoader().load(url, t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.anisotropy = 4; ok(t); }, undefined, no));
export const NOISE = /* glsl */`
  float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}`;
export const OUT = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`;
