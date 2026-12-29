"use client";

import { useState, useEffect } from "react";

const cell = { padding: "0.5rem 0.7rem", textAlign: "left", borderTop: "1px solid var(--border)" };

// [drapeau, signe monétaire] par code ISO
const DEVISES = {
  EUR: ["🇪🇺", "€"], USD: ["🇺🇸", "$"], GBP: ["🇬🇧", "£"], JPY: ["🇯🇵", "¥"], CHF: ["🇨🇭", "Fr"],
  CAD: ["🇨🇦", "C$"], AUD: ["🇦🇺", "A$"], NZD: ["🇳🇿", "NZ$"], XAU: ["🥇", "Au"], XAG: ["🥈", "Ag"],
};

export function symboles(paire) {
  const base = DEVISES[paire.slice(0, 3)];
  const cotation = DEVISES[paire.slice(3, 6)];
  return paire.length === 6 && base && cotation ? `${base[0]}${cotation[0]} ${base[1]}/${cotation[1]}` : "";
}

export default function SentimentMyfxbook() {
  const [etat, setEtat] = useState(null);

  useEffect(() => {
    fetch("/api/sentiment").then((r) => r.json()).then(setEtat).catch((e) => setEtat({ success: false, error: e.message }));
  }, []);

  if (!etat) return <p>Chargement...</p>;
  if (!etat.success) return <p style={{ color: "var(--loss)" }}>Erreur : {etat.error}</p>;

  return (
    <>
      <p style={{ fontSize: 13, color: "var(--muted)" }}>Traders de la communauté Myfxbook (pas l'ensemble du marché). Relevé : {new Date(etat.majA).toLocaleString("fr-FR")}.</p>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr>{["Paire", "Acheteurs", "Vendeurs"].map((t) => <th key={t} style={cell}>{t}</th>)}</tr></thead>
        <tbody>
          {etat.data.map((s) => (
            <tr key={s.paire}><td style={cell}><strong>{s.paire}</strong><br /><span style={{ fontSize: 12, color: "var(--muted)" }}>{symboles(s.paire)}</span></td><td style={cell}>{s.acheteurs} %</td><td style={cell}>{s.vendeurs} %</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
