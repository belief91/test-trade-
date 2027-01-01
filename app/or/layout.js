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

function Biais() {
  const [data, setData] = useState(null);
  const [erreur, setErreur] = useState("");
  const [copie, setCopie] = useState(false);

  useEffect(() => {
    fetch("/api/or-fondamental/biais", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
        setData(j);
      })
      .catch((e) => setErreur(e.message));
  }, []);

  const effet = { 1: "Soutien", 0: "Neutre", [-1]: "Pression" };
  return (
    <section className="bloc" style={{ overflowX: "auto" }}>
      <div className="bloc__tete">
        <h2>Biais fondamental de l’or : {data ? data.biais : "…"}{data && data.score !== null ? ` (${nombre(data.score)})` : ""}</h2>
        {data && <button onClick={() => navigator.clipboard.writeText(data.prompt).then(() => setCopie(true))}>{copie ? "Copié" : "Copier le prompt"}</button>}
      </div>
      {erreur && <p style={{ color: "var(--loss)", fontSize: 13 }}>{erreur}</p>}
      {data && (
        <>
          <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
            <tbody>
              {data.facteurs.map((f) => (
                <tr key={f.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: "6px 8px 6px 0" }}>{f.libelle}</td>
                  <td className="tabular">{nombre(f.variation)}</td>
                  <td>{f.score === null ? "Non disponible" : effet[f.score]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ fontSize: 12, color: "var(--loss)" }}>Test 2020-2026 : pas meilleur qu’un « toujours haussier ». Contexte seulement.</p>
          {data.journal?.length > 0 && (
            <>
              <h3 style={{ fontSize: 13 }}>Suivi des biais publiés (résultat après 4 semaines environ)</h3>
              <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
                <tbody>
                  {data.journal.map((l) => (
                    <tr key={l.date} style={{ borderTop: "1px solid var(--border)" }}>
                      <td style={{ padding: "4px 8px 4px 0" }}>{l.date}</td>
                      <td>{l.biais}</td>
                      <td>{l.resultat}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}
    </section>
  );
}

export default function LayoutOr({ children }) {
  return (
    <>
      <div style={{ padding: "24px 24px 0" }}><Biais /></div>
      {children}
      <div style={{ padding: "0 24px 24px" }}><PibMondial /></div>
    </>
  );
}
