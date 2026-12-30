"use client";

import { useEffect, useRef } from "react";

// Canvas net (écrans haute densité), ~30 images/s, en pause si l'onglet est caché,
// image fixe si l'utilisateur a réduit les animations.
export function useAnimation(dessiner) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    const fixe = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let image, dernier = 0, taille = 0;
    function ajuster() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      taille = canvas.clientWidth;
      canvas.width = canvas.height = Math.max(1, Math.round(taille * ratio));
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      dessiner(ctx, taille, dernier);
    }
    function boucle(t) {
      image = requestAnimationFrame(boucle);
      if (t - dernier < 33 || !taille) return;
      dernier = t;
      dessiner(ctx, taille, t);
    }
    const observateur = new ResizeObserver(ajuster);
    observateur.observe(canvas);
    ajuster();
    if (!fixe) image = requestAnimationFrame(boucle);
    return () => { cancelAnimationFrame(image); observateur.disconnect(); };
  }, [dessiner]);
  return ref;
}
