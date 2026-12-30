"use client";

import { useAnimation } from "./useAnimation";

// Réseau en volume (deux hémisphères) : points reliés à leurs voisins, en rotation.
const POINTS = [];
for (const cote of [-1, 1]) {
  for (let i = 0; i < 70; i++) {
    const y = 1 - (2 * (i + 0.5)) / 70, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    const pli = 1 + 0.09 * Math.sin(7 * a + 9 * y);
    POINTS.push([cote * (7 + Math.abs(Math.cos(a)) * r * 40 * pli), -y * 44 * pli * (y < 0 ? 0.75 : 1), Math.sin(a) * r * 56 * pli]);
  }
}
const LIENS = [];
POINTS.forEach((p, i) => {
  POINTS.map((q, j) => [Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), j])
    .sort((a, b) => a[0] - b[0])
    .slice(1, 5)
    .forEach(([, j]) => { if (j > i) LIENS.push([i, j]); });
});

function dessiner(ctx, taille, t) {
  const a = t * 0.0006, cos = Math.cos(a), sin = Math.sin(a), k = taille / 150;
  const P = POINTS.map(([x, y, z]) => {
    const X = x * cos + z * sin, Z = z * cos - x * sin, f = 230 / (230 - Z);
    return [taille / 2 + X * f * k, taille / 2 + y * f * k];
  });
  ctx.clearRect(0, 0, taille, taille);
  ctx.strokeStyle = "rgba(201,162,75,0.55)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (const [i, j] of LIENS) { ctx.moveTo(...P[i]); ctx.lineTo(...P[j]); }
  ctx.stroke();
  const eclair = Math.floor(t / 200);
  P.forEach(([x, y], i) => {
    const actif = (i * 7 + eclair) % 23 === 0;
    ctx.fillStyle = actif ? "#fff6d0" : "#e6bd5c";
    ctx.beginPath();
    ctx.arc(x, y, actif ? 2.6 : 1.3, 0, Math.PI * 2);
    ctx.fill();
  });
}

export default function Cerveau({ className }) {
  const ref = useAnimation(dessiner);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
