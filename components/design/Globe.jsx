"use client";

import { useAnimation } from "./useAnimation";
import { feature } from "topojson-client";
import monde from "world-atlas/land-110m.json";

// Contours des continents à plat : [lon, lat, lon, lat, …]
const TERRE = feature(monde, monde.objects.land).features
  .flatMap(({ geometry: g }) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates).flat())
  .filter((anneau) => anneau.length >= 8)
  .map((anneau) => anneau.flat());

const RAD = Math.PI / 180;
const INCLINAISON = 18 * RAD;
const CT = Math.cos(INCLINAISON), ST = Math.sin(INCLINAISON);

function dessiner(ctx, taille, t) {
  const c = taille / 2, r = c * 0.94, angle = t * 0.006; // un tour par minute
  ctx.clearRect(0, 0, taille, taille);

  const ocean = ctx.createRadialGradient(c - r * 0.35, c - r * 0.4, r * 0.05, c, c, r);
  ocean.addColorStop(0, "#2a2410");
  ocean.addColorStop(1, "#080602");
  ctx.fillStyle = ocean;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  for (const anneau of TERRE) {
    let visible = false;
    const points = [];
    for (let i = 0; i < anneau.length; i += 2) {
      const lon = (anneau[i] + angle) * RAD, lat = anneau[i + 1] * RAD;
      let x = Math.cos(lat) * Math.sin(lon);
      const y0 = Math.sin(lat), z0 = Math.cos(lat) * Math.cos(lon);
      let y = y0 * CT - z0 * ST;
      const z = y0 * ST + z0 * CT;
      if (z < 0) { const m = Math.hypot(x, y) || 1; x /= m; y /= m; } else visible = true;
      points.push(c + x * r, c - y * r);
    }
    if (!visible) continue;
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
  }
  const terre = ctx.createRadialGradient(c - r * 0.3, c - r * 0.35, r * 0.1, c, c, r);
  terre.addColorStop(0, "#fff6c8");
  terre.addColorStop(0.55, "#ffd45a");
  terre.addColorStop(1, "#e8a81c");
  ctx.fillStyle = terre;
  ctx.strokeStyle = "#fff4c2";
  ctx.lineWidth = 0.9;
  ctx.fill();
  ctx.stroke();

  const ombre = ctx.createRadialGradient(c - r * 0.35, c - r * 0.4, r * 0.3, c, c, r);
  ombre.addColorStop(0, "rgba(0,0,0,0)");
  ombre.addColorStop(1, "rgba(0,0,0,0.42)");
  ctx.fillStyle = ombre;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fill();
}

export default function Globe({ className }) {
  const ref = useAnimation(dessiner);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
