// A seal drawn as a batik flower. Every petal comes from the fingerprint, so two different seals never look the same,
// and changing one sen on a day gives that day, and every day after it, a new flower.
const DYES = ["#24566a", "#c7303c", "#e08a1c", "#4c7320", "#7a3b6b", "#1d7f86", "#b3541e", "#2c4a9a"];
export function batik(x, seal, cx, cy, r, dull = false) {
  const b = Array.from({ length: 32 }, (_, i) => parseInt(seal.slice(i * 2, i * 2 + 2), 16) || 0), dye = i => dull ? ["#8b938c", "#a4aaa2", "#767e77"][b[i] % 3] : DYES[b[i] % 8];
  x.save(); x.translate(cx, cy); x.scale(r / 100, r / 100); x.lineJoin = "round";
  const ring = (n, inner, outer, width, turn, fill, vein) => { for (let i = 0; i < n; i++) { x.save(); x.rotate((i + turn) / n * Math.PI * 2); x.beginPath(); x.moveTo(0, -inner); x.bezierCurveTo(width, -inner - (outer - inner) * .25, width * .9, -outer * .86, 0, -outer); x.bezierCurveTo(-width * .9, -outer * .86, -width, -inner - (outer - inner) * .25, 0, -inner); x.fillStyle = fill; x.fill(); x.lineWidth = 3; x.strokeStyle = "#fbf6e6"; x.stroke();
    if (vein) { x.beginPath(); x.moveTo(0, -inner - 6); x.lineTo(0, -outer + 14); x.lineWidth = 2; x.stroke(); } x.restore(); } };
  const dots = (n, at, size, fill) => { x.fillStyle = fill; for (let i = 0; i < n; i++) { const a = (i + .5) / n * Math.PI * 2; x.beginPath(); x.arc(Math.sin(a) * at, -Math.cos(a) * at, size, 0, 7); x.fill(); } };
  const n = 5 + b[0] % 4;
  ring(n + (b[1] % 2 ? n : 0), 30 + b[2] % 14, 88 + b[3] % 12, (b[1] % 2 ? 13 : 24) + b[4] % 10, .5, dye(5), true);
  dots(n * 2, 70 + b[6] % 22, 3 + b[7] % 4, dye(8));
  ring(n, 14, 56 + b[9] % 18, 16 + b[10] % 12, 0, dye(11), b[12] % 2); if (b[13] % 2) ring(n, 8, 34 + b[14] % 10, 9 + b[15] % 6, .5, dye(16), false);
  x.beginPath(); x.arc(0, 0, 11 + b[17] % 9, 0, 7); x.fillStyle = dye(18); x.fill(); x.lineWidth = 3; x.strokeStyle = "#fbf6e6"; x.stroke(); dots(5 + b[19] % 4, 5 + b[20] % 3, 2, "#fbf6e6"); x.restore();
}
