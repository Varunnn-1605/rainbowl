// Draws the street, the animals and the rain. It knows nothing about pledges: it is told what to show.

const HOUSES = [["#f6c6c9", "#d98a90"], ["#ffe08a", "#d9a93d"], ["#8fd3c1", "#4f9c8a"], ["#f7f1e3", "#c9b88f"], ["#f59b7c", "#c4623f"], ["#a5cdf0", "#5f92bf"], ["#f3d1a5", "#c58f4e"], ["#9adbd9", "#4c9f9c"]];

function house([wall, trim], i) {
  const x = i * 150, y = 168 + [0, 14, 4, 20, 8, 0, 16, 6][i], w = 150, mid = y + 98;
  const shutter = wx => `<path d="M${wx} ${mid - 16}V${y + 48}a15 15 0 0 1 30 0V${mid - 16}Z" fill="${trim}"/><path d="M${wx + 15} ${y + 34}V${mid - 16}M${wx + 3} ${y + 56}h24M${wx + 3} ${y + 64}h24M${wx + 3} ${y + 72}h24" stroke="${wall}" stroke-width="2" fill="none"/>`;
  const gable = i % 3 === 0 ? `<path d="M${x + 45} ${y}q30 -34 60 0Z" fill="${wall}"/><circle cx="${x + 75}" cy="${y - 7}" r="5" fill="${trim}"/>` : `<path d="M${x} ${y}l12 -30H${x + 138}l12 30Z" fill="#c65b3c"/><path d="M${x + 75} ${y}l0 -30H${x + 138}l12 30Z" fill="#a8472d"/>`;
  return `<g>${gable}<rect x="${x}" y="${y}" width="${w}" height="${392 - y}" fill="${wall}"/><rect x="${x}" y="${y}" width="${w}" height="9" fill="${trim}"/>
    ${shutter(x + 16)}${shutter(x + 60)}${shutter(x + 104)}
    <rect x="${x}" y="${mid - 4}" width="${w}" height="12" fill="${trim}"/>
    <path d="M${x + 12} 392V${mid + 40}a22 22 0 0 1 22 -22h82a22 22 0 0 1 22 22V392Z" fill="#23363d"/>
    <rect x="${x + 28}" y="${mid + 48}" width="34" height="${344 - mid}" fill="${trim}"/><rect x="${x + 76}" y="${mid + 48}" width="48" height="46" fill="#ffe9a8"/><path d="M${x + 100} ${mid + 48}v46" stroke="#23363d" stroke-width="3"/>
    <rect x="${x + w - 12}" y="${y}" width="12" height="${392 - y}" fill="#10222b" opacity=".12"/></g>`;
}

const palm = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke-linecap="round"><path d="M0 0Q-10 -70 6 -130" stroke="#5d6b4a" stroke-width="9"/><path d="M6 -130Q-30 -160 -62 -128M6 -130Q-14 -176 -44 -178M6 -130Q22 -178 54 -174M6 -130Q48 -156 72 -118M6 -130Q-20 -128 -36 -98M6 -130Q34 -124 44 -92" stroke="#2f8f5b" stroke-width="11"/></g>`;

export function drawStreet(svg) {
  svg.innerHTML = `<path d="M0 300Q160 190 330 270T700 236T1200 280V460H0Z" fill="#fff" opacity=".22"/>
    ${palm(452, 236, .72)}${palm(742, 240, .95)}${palm(1048, 226, .75)}${HOUSES.map(house).join("")}
    <rect x="-600" y="388" width="2400" height="400" fill="#e9ddc6"/><rect y="388" width="1200" height="7" fill="#c9b593"/>
    ${Array.from({ length: 13 }, (_, i) => `<path d="M${i * 100 - 40 + (i * 100 - 600) * .1} 560l${(600 - i * 100) * .16} -165" stroke="#d6c6a6" stroke-width="3"/>`).join("")}
    <rect class="dim" x="-600" y="-2000" width="2400" height="3000" fill="#0c2a35"/>`;
}

const COATS = [["#8a5a36", "#e9cfae"], ["#f2efe8", "#ffffff"], ["#c98a4b", "#f6dfc0"], ["#e39a4f", "#fff0dc"], ["#3b3f45", "#d9dde0"], ["#efe0c4", "#ffffff"]];

function cat(coat, light) {
  return `<path d="M70 100Q96 96 90 70Q88 58 80 62" fill="none" stroke="${coat}" stroke-width="8" stroke-linecap="round"/>
    <path d="M28 108C24 74 34 60 50 60S76 74 72 108Z" fill="${coat}"/><path d="M50 60C66 60 76 74 72 108H56Z" fill="#10222b" opacity=".13"/><path d="M41 66q9 26 18 0q-9 6 -18 0Z" fill="${light}"/>
    <path d="M29 42L30 18L46 30ZM71 42L70 18L54 30Z" fill="${coat}"/><path d="M33 34L34 24L41 30ZM67 34L66 24L59 30Z" fill="#f2a7a5"/>
    <ellipse cx="50" cy="46" rx="23" ry="19" fill="${coat}"/><ellipse cx="50" cy="54" rx="10" ry="7" fill="${light}"/>
    <path d="M47 50h6l-3 4Z" fill="#c9484f"/><path d="M50 54v3M30 52l-12 -3M30 56l-12 2M70 52l12 -3M70 56l12 2" stroke="#10222b" stroke-width="1.3" fill="none" opacity=".6"/>`;
}
function dog(coat, light) {
  return `<path d="M72 98Q92 92 88 74" fill="none" stroke="${coat}" stroke-width="9" stroke-linecap="round"/>
    <path d="M25 108C22 76 32 60 50 60S78 76 75 108Z" fill="${coat}"/><path d="M50 60C68 60 78 76 75 108H57Z" fill="#10222b" opacity=".13"/><path d="M38 70q12 34 24 0Z" fill="${light}"/>
    <ellipse cx="50" cy="44" rx="23" ry="22" fill="${coat}"/><path d="M32 28C14 26 14 54 22 62C32 58 33 44 36 34ZM68 28C86 26 86 54 78 62C68 58 67 44 64 34Z" fill="${coat}"/><path d="M32 28C14 26 14 54 22 62C32 58 33 44 36 34ZM68 28C86 26 86 54 78 62C68 58 67 44 64 34Z" fill="#10222b" opacity=".22"/>
    <ellipse cx="50" cy="54" rx="13" ry="10" fill="${light}"/><path class="tongue" d="M46 60h8v9a4 4 0 0 1 -8 0Z" fill="#ef6f7a"/><ellipse cx="50" cy="49" rx="5" ry="3.6" fill="#10222b"/><path d="M50 52v5M50 57q-5 5 -9 1M50 57q5 5 9 1" stroke="#10222b" stroke-width="1.6" fill="none"/>`;
}

/** One list item per animal. The food rises as `level` goes from 0 to 1. */
export function drawBowls(list, animals) {
  list.replaceChildren(...animals.map((a, i) => {
    const li = document.createElement("li"), [coat, light] = COATS[i % COATS.length];
    li.innerHTML = `<svg viewBox="0 0 100 138" aria-hidden="true"><path class="leaf" d="M8 20Q50 -22 94 14Q52 6 8 20Z" fill="#2f8f5b"/><path class="leaf" d="M8 20Q50 -6 94 14" stroke="#1f6b42" stroke-width="2" fill="none"/>
      ${a.kind === "cat" ? cat(coat, light) : dog(coat, light)}
      <g class="eyes" fill="${coat === "#3b3f45" ? "#ffd24a" : "#10222b"}"><ellipse cx="41" cy="43" rx="3" ry="4"/><ellipse cx="59" cy="43" rx="3" ry="4"/></g>
      <path class="eyes-full" d="M36 44q5 -6 10 0M54 44q5 -6 10 0" fill="none" stroke="${coat === "#3b3f45" ? "#ffd24a" : "#10222b"}" stroke-width="2.4" stroke-linecap="round"/>
      <clipPath id="bowl${i}"><path d="M14 96H86L78 130Q77 134 72 134H28Q23 134 22 130Z"/></clipPath>
      <path d="M14 96H86L78 130Q77 134 72 134H28Q23 134 22 130Z" fill="#f4f8f9"/>
      <g clip-path="url(#bowl${i})"><g class="food"><rect x="8" y="96" width="84" height="44" fill="#b8692c"/><path d="M8 97q7 -6 14 0t14 0t14 0t14 0t14 0t14 0v4H8Z" fill="#d98b46"/></g><path d="M62 90H92V140H56Z" fill="#10222b" opacity=".1"/></g>
      <path d="M14 96H86L78 130Q77 134 72 134H28Q23 134 22 130Z" fill="none" stroke="#5f7780" stroke-width="2.5"/><path d="M10 96H90" stroke="#8ea4ac" stroke-width="6" stroke-linecap="round"/></svg><b></b><span></span>`;
    li.querySelector("b").textContent = a.name;
    return li;
  }));
}

export function fillBowls(list, levels) {
  [...list.children].forEach((li, i) => {
    li.querySelector(".food").style.transform = `translateY(${(1 - levels[i]) * 38}px)`;
    li.querySelector("span").textContent = `${Math.floor(levels[i] * 100 + 1e-6)}% full`;
    li.classList.toggle("full", levels[i] >= .9999);
  });
}

/** Falling rain. It only runs while it is raining and the street is on screen. */
export function makeRain(canvas) {
  const still = matchMedia("(prefers-reduced-motion:reduce)"), pen = canvas.getContext("2d");
  let drops = [], heavy = false, seen = true, frame = 0, last = 0, W = 0, H = 0;
  const size = () => { const r = Math.min(devicePixelRatio || 1, 2); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * r; canvas.height = H * r; pen.setTransform(r, 0, 0, r, 0, 0); if (still.matches) paint(0); };
  const paint = dt => {
    pen.clearRect(0, 0, W, H); if (!drops.length) return;
    pen.strokeStyle = heavy ? "rgba(255,255,255,.62)" : "rgba(255,255,255,.5)"; pen.lineWidth = heavy ? 2 : 1.5; pen.beginPath();
    for (const d of drops) { d.y += d.v * dt; d.x -= d.v * dt * .12; if (d.y > 1.05) { d.y = -.08; d.x = Math.random() * 1.15; } const x = d.x * W, y = d.y * H; pen.moveTo(x, y); pen.lineTo(x - d.l * .16, y + d.l); }
    pen.stroke();
  };
  const loop = t => { frame = 0; paint(Math.min(.05, (t - last) / 1000)); last = t; run(); };
  const run = () => { if (!frame && drops.length && seen && !document.hidden && !still.matches) frame = requestAnimationFrame(loop); };
  new ResizeObserver(size).observe(canvas);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; run(); }).observe(canvas);
  document.addEventListener("visibilitychange", run);
  return mm => {
    heavy = mm >= 20;
    const n = mm < 10 ? 0 : Math.min(260, Math.round(50 + mm * 3.2));
    drops = Array.from({ length: n }, (_, i) => drops[i] || { x: Math.random() * 1.15, y: Math.random(), v: 1.1 + Math.random() * .7, l: 14 + Math.random() * 16 });
    last = performance.now(); paint(0); run();
  };
}
