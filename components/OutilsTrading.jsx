"use client";

import { useState } from "react";
import { drawdown, profit, levier, risqueDeRuine } from "../lib/calculs-trading";

const f = (v) => v.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

function Outil({ titre, champs, calcul }) {
  const [v, setV] = useState(() => Object.fromEntries(champs.map((c) => [c[0], c[2] ?? ""])));
  const sortie = calcul(v);
  return (
    <div className="card card-p">
      <h3 style={{ marginTop: 0 }}>{titre}</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        {champs.map(([cle, label]) => (
          <label key={cle} style={{ fontSize: 12 }}>
            {label}
            <input className="input" value={v[cle]} onChange={(e) => setV({ ...v, [cle]: e.target.value.replace(",", ".") })} />
          </label>
        ))}
      </div>
      {sortie.map((l) => <p key={l} style={{ margin: "8px 0 0" }}>{l}</p>)}
    </div>
  );
}

export default function OutilsTrading() {
  return (
    <div style={{ maxWidth: 700, margin: "0 auto", padding: "0 20px 36px", display: "flex", flexDirection: "column", gap: 16 }}>
      <Outil titre="Profit et valeur du pip"
        champs={[["paire", "Paire", "EUR/USD"], ["sens", "Sens (achat / vente)", "achat"], ["entree", "Prix d'entrée"], ["sortie", "Prix de sortie"], ["lots", "Lots", "1"], ["tauxUsd", "Croisées : devise de cotation en USD"]]}
        calcul={(v) => { const r = profit({ ...v, paire: v.paire.toUpperCase() }); return r ? [`Pips : ${f(r.pips)}`, `Valeur du pip : ${f(r.valeurPip)} $`, `Résultat : ${f(r.resultat)} $`] : []; }} />
      <Outil titre="Levier et marge"
        champs={[["lots", "Lots", "1"], ["prixBaseUsd", "Prix de la devise de base en USD"], ["levierBroker", "Levier broker", "100"], ["solde", "Solde ($)"]]}
        calcul={(v) => { const r = levier(v); return r ? [`Notionnel : ${f(r.notionnel)} $`, `Marge requise : ${f(r.marge)} $`, `Levier effectif : ${f(r.levierEffectif)}x`] : []; }} />
      <Outil titre="Drawdown"
        champs={[["sommet", "Capital au sommet"], ["actuel", "Capital actuel"]]}
        calcul={(v) => { const r = v.actuel !== "" && drawdown(v.sommet, v.actuel); return r ? [`Drawdown : ${f(r.drawdown)} %`, `Gain requis pour revenir au sommet : ${f(r.gainRequis)} %`] : []; }} />
      <Outil titre="Risque de ruine (simulation)"
        champs={[["winRate", "Taux de réussite (%)", "50"], ["ratio", "Gain moyen / perte moyenne", "2"], ["risque", "Risque par trade (%)", "1"], ["seuil", "Perte maximale tolérée (%)", "10"], ["trades", "Nombre de trades", "200"]]}
        calcul={(v) => { const r = risqueDeRuine(v); return r ? [`Probabilité d'atteindre la perte maximale : ${f(r.probabilite)} %`] : []; }} />
      <a href="https://showmytrades.com/fr/tools/forex-sentiment" target="_blank" rel="noopener">Sentiment forex (ShowMyTrades, nouvel onglet)</a>
    </div>
  );
}
