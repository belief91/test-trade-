"use client";

import { useEffect, useState } from "react";

const nombre = (v) => (v === null || v === undefined ? "—" : v.toLocaleString("fr-FR", { maximumFractionDigits: 2 }));

function PibMondial() {
  const [data, setData] = useState(null);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    fetch("/api/or-fondamental/pib")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
        setData(j);
      })
      .catch((e) => setErreur(e.message));
  }, []);

  return (
    <section className="bloc" style={{ overflowX: "auto" }}>
      <div className="bloc__tete"><h2>PIB mondial (annuel)</h2></div>
      {erreur && <p style={{ color: "var(--loss)", fontSize: 13 }}>{erreur}</p>}
      {!data && !erreur && <p style={{ color: "var(--muted)", fontSize: 13 }}>Chargement…</p>}
      {data && (
        <>
          <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
            <thead>
              <tr>{["Année", "Croissance réelle %", "PIB (milliards USD)"].map((c) => <th key={c} style={{ textAlign: "left", padding: "4px 8px 4px 0", color: "var(--muted)" }}>{c}</th>)}</tr>
            </thead>
            <tbody>
              {data.lignes.map((l) => (
                <tr key={l.annee} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: "6px 8px 6px 0" }}>{l.annee}</td>
                  <td className="tabular">{nombre(l.croissanceReellePct)}</td>
                  <td className="tabular">{nombre(l.pibMilliardsUSD)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ fontSize: 12, color: "var(--muted)" }}>Source : Banque mondiale (CC BY 4.0).</p>
        </>
      )}
    </section>
  );
}

export default function LayoutOr({ children }) {
  return (
    <>
      {children}
      <div style={{ padding: "0 24px 24px" }}><PibMondial /></div>
    </>
  );
}
