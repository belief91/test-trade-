"use client";

import { useState } from "react";
import Link from "next/link";
import SentimentMyfxbook from "./SentimentMyfxbook.jsx";

// Pages officielles ShowMyTrades affichées telles quelles (rien n'est copié ni scrapé).
// Le calendrier a sa propre page, alimentée par leur API publique.
const OUTILS = [
  ["forex-sentiment", "Sentiment"],
  ["myfxbook", "Sentiment Myfxbook (test)"],
  ["position-size-calculator", "Taille de position"],
  ["pip-calculator", "Pips"],
  ["profit-calculator", "Profit"],
  ["leverage-calculator", "Levier"],
  ["drawdown-calculator", "Drawdown"],
  ["risk-of-ruin-calculator", "Risque de ruine"],
];

export default function OutilsShowMyTrades() {
  const [actif, setActif] = useState(OUTILS[0]);
  const url = `https://showmytrades.com/fr/tools/${actif[0]}`;

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "1.5rem 1rem" }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {OUTILS.map((o) => (
          <button key={o[0]} className="btn-primary" style={{ opacity: o === actif ? 1 : 0.55 }} onClick={() => setActif(o)}>{o[1]}</button>
        ))}
        <Link href="/central-bank-calendar">Calendrier économique</Link>
      </div>
      {actif[0] === "myfxbook" ? <SentimentMyfxbook /> : (
        <>
          <p style={{ fontSize: 13 }}>
            <a href={url} target="_blank" rel="noopener">Ouvrir « {actif[1]} » sur ShowMyTrades</a>
          </p>
          <iframe key={url} src={url} title={actif[1]} sandbox="allow-scripts allow-same-origin allow-forms allow-popups" style={{ width: "100%", height: "80vh", border: "1px solid var(--border)" }} />
        </>
      )}
    </div>
  );
}
