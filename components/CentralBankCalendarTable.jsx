"use client";

import { useState, useEffect, useCallback } from "react";

const DEVISES = ["Toutes", "USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD"];
const cell = { padding: "0.55rem 0.7rem", fontSize: "0.85rem", textAlign: "left" };

export default function CentralBankCalendarTable() {
  const [evenements, setEvenements] = useState([]);
  const [trous, setTrous] = useState([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState(null);
  const [devise, setDevise] = useState("Toutes");
  const [fortSeul, setFortSeul] = useState(true);

  const charger = useCallback(async () => {
    setChargement(true);
    setErreur(null);
    try {
      const json = await (await fetch("/api/central-bank-calendar?lecture=1")).json();
      if (!json.success) throw new Error(json.error);
      setEvenements(json.data);
      setTrous(json.trous || []);
    } catch (e) {
      setErreur(e.message);
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => { charger(); }, [charger]);

  const visibles = evenements.filter((e) => (devise === "Toutes" || e.devise === devise) && (!fortSeul || e.impact.startsWith("Fort")));

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "1.5rem 1rem" }}>
      <h2 style={{ marginTop: 0 }}>Calendrier économique</h2>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
        <select className="input" style={{ width: "auto" }} value={devise} onChange={(e) => setDevise(e.target.value)}>
          {DEVISES.map((d) => <option key={d}>{d}</option>)}
        </select>
        <label><input type="checkbox" checked={fortSeul} onChange={(e) => setFortSeul(e.target.checked)} /> Impact fort seulement</label>
        <button className="btn-primary" onClick={charger} disabled={chargement}>{chargement ? "Chargement..." : "Recharger"}</button>
      </div>
      {erreur && <p style={{ color: "var(--loss)" }}>Erreur : {erreur}</p>}
      {trous.length > 0 && (
        <div style={{ color: "var(--loss)", marginBottom: 12, fontSize: 13 }}>
          {trous.length} résultat(s) manquant(s) sur 7 jours, à rattraper avec l'import ci-dessous :
          <ul>{trous.slice(0, 10).map((e, i) => <li key={i}>{e.date} {e.heureGmt3} {e.devise} {e.evenement}</li>)}</ul>
        </div>
      )}
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>{["Date", "GMT+3", "Devise", "Événement", "Réel", "Consensus", "Précédent", "Impact"].map((t) => <th key={t} style={cell}>{t}</th>)}</tr>
          </thead>
          <tbody>
            {visibles.map((e, i) => (
              <tr key={i} style={{ borderTop: "1px solid var(--border)" }}>
                {[e.date, e.heureGmt3, e.devise, e.evenement, e.reel || "—", e.consensus || "—", e.precedent || "—", e.impact].map((v, j) => <td key={j} style={cell}>{v}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!chargement && !erreur && visibles.length === 0 && <p>Aucun événement pour ce filtre sur 14 jours.</p>}
      <p style={{ fontSize: 12, color: "var(--muted)" }}>
        <a href="https://showmytrades.com/tools/economic-calendar" target="_blank" rel="noopener">Economic calendar by ShowMyTrades</a>
      </p>
    </div>
  );
}
