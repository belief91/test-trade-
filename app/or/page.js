"use client";

import { useEffect, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

const GROUPES = [
  ["taux_reels", "Taux réels US"],
  ["dollar", "Dollar"],
  ["volatilite", "Volatilité"],
  ["spreads", "Spreads de crédit"],
  ["inflation", "Inflation US"],
];

const nombre = (v, d = 2) => (v === null || v === undefined ? "—" : v.toLocaleString("fr-FR", { maximumFractionDigits: d }));
const signe = (v, d = 2) => (v > 0 ? `+${nombre(v, d)}` : nombre(v, d));
const jour = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("fr-FR", { timeZone: "UTC" });

function Graphique({ titre, points }) {
  return (
    <section className="bloc">
      <div className="bloc__tete"><h2>{titre}</h2></div>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={points.map(([date, v]) => ({ date, v }))}>
          <XAxis dataKey="date" tickFormatter={jour} minTickGap={40} tick={{ fontSize: 11, fill: "var(--muted)" }} />
          <YAxis domain={["auto", "auto"]} width={60} tick={{ fontSize: 11, fill: "var(--muted)" }} />
          <Tooltip labelFormatter={jour} formatter={(v) => [nombre(v, 3), titre]} contentStyle={{ background: "var(--card)", border: "1px solid var(--border)" }} />
          <Line dataKey="v" stroke="var(--accent)" dot={false} strokeWidth={1.75} />
        </LineChart>
      </ResponsiveContainer>
    </section>
  );
}

function Tableau({ titre, series }) {
  if (!series.length) return null;
  const mensuel = series[0].mensuelle;
  const colonnes = mensuel ? ["Indice", "Sur 1 mois %", "Sur 1 an %"] : ["Valeur", "Δ 1 j", "Δ 5 j", "Δ 20 j"];
  return (
    <section className="bloc" style={{ overflowX: "auto" }}>
      <div className="bloc__tete"><h2>{titre}</h2></div>
      <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
        <thead>
          <tr>{["Série", ...colonnes, "Date"].map((c) => <th key={c} style={{ textAlign: "left", padding: "4px 8px 4px 0", color: "var(--muted)" }}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {series.map((s) => {
            const cellules = mensuel
              ? [nombre(s.valeur, 3), signe(s.variationMensuellePct), signe(s.glissementAnnuelPct)]
              : [nombre(s.valeur, 3), signe(s.variation1j, 3), signe(s.variation5j, 3), signe(s.variation20j, 3)];
            return (
              <tr key={s.id} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: "6px 8px 6px 0" }}>{s.libelle}</td>
                {cellules.map((c, i) => <td key={i} className="tabular" style={{ padding: "6px 8px 6px 0" }}>{c}</td>)}
                <td style={{ whiteSpace: "nowrap", color: s.perime ? "var(--loss)" : "var(--muted)" }}>{jour(s.date)}{s.perime ? " (périmé)" : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function BanquesCentrales({ lignes }) {
  if (!lignes?.length) return null;
  return (
    <section className="bloc" style={{ overflowX: "auto" }}>
      <div className="bloc__tete"><h2>Or des banques centrales (tonnes)</h2></div>
      <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
        <thead>
          <tr>{["Pays", "Stock", "Δ 1 mois", "Δ 3 mois", "Δ 12 mois", "Mois"].map((c) => <th key={c} style={{ textAlign: "left", padding: "4px 8px 4px 0", color: "var(--muted)" }}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.code} style={{ borderTop: "1px solid var(--border)" }}>
              <td style={{ padding: "6px 8px 6px 0" }}>{l.pays}</td>
              {[nombre(l.tonnes, 1), signe(l.variation1m, 1), signe(l.variation3m, 1), signe(l.variation12m, 1)].map((c, i) => <td key={i} className="tabular" style={{ padding: "6px 8px 6px 0" }}>{c}</td>)}
              <td style={{ whiteSpace: "nowrap", color: l.perime ? "var(--loss)" : "var(--muted)" }}>{l.mois}{l.perime ? " (périmé)" : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ fontSize: 12, color: "var(--muted)" }}>Source : FMI, International Liquidity. Tonnes calculées à partir des onces publiées.</p>
    </section>
  );
}

export default function PageOr() {
  const [data, setData] = useState(null);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    fetch("/api/or-fondamental/donnees", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
        setData(j);
      })
      .catch((e) => setErreur(e.message));
  }, []);

  if (erreur) return <div style={{ padding: 24, color: "var(--loss)" }}>{erreur}</div>;
  if (!data) return <div style={{ padding: 24, color: "var(--muted)" }}>Chargement…</div>;

  const serie = (id) => data.series.find((s) => s.id === id);
  const { cot } = data;

  return (
    <div style={{ padding: 24, display: "grid", gap: 16, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <p style={{ color: "var(--muted)", fontSize: 13 }}>
        Mise à jour : {data.majLe ? new Date(data.majLe).toLocaleString("fr-FR", { timeZone: "Indian/Antananarivo" }) : "—"} (GMT+3)
      </p>
      {data.erreurs.length > 0 && (
        <p style={{ color: "var(--loss)", fontSize: 13 }}>Sources en échec : {data.erreurs.map((e) => e.source).join(", ")}</p>
      )}

      {cot && (
        <section className="bloc">
          <div className="bloc__tete"><h2>COT or (COMEX) au {jour(cot.date)}</h2>{cot.perime && <span style={{ color: "var(--loss)" }}>périmé</span>}</div>
          <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
            {[
              ["Net Managed Money", nombre(cot.managedMoney.net, 0)],
              ["Variation hebdo", signe(cot.variationNetManagedMoney, 0)],
              ["Net en % de l'OI", `${nombre(cot.managedMoney.netPctOI)} %`],
              [`Indice COT (${cot.semainesIndice} sem.)`, `${nombre(cot.indiceCOT, 1)} / 100`],
              ["Open interest", nombre(cot.openInterest, 0)],
              ["Variation OI", signe(cot.variationOpenInterest, 0)],
              ["Net producteurs", nombre(cot.producteurs.net, 0)],
              ["Net swap dealers", nombre(cot.swapDealers.net, 0)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt style={{ fontSize: 12, color: "var(--muted)" }}>{k}</dt>
                <dd className="tabular" style={{ fontSize: 18 }}>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <BanquesCentrales lignes={data.banquesCentrales} />

      {GROUPES.map(([g, titre]) => <Tableau key={g} titre={titre} series={data.series.filter((s) => s.groupe === g)} />)}

      {serie("DFII10") && <Graphique titre="Taux réel US 10 ans (%)" points={serie("DFII10").points} />}
      {serie("DXY_CALC") && <Graphique titre="DXY calculé" points={serie("DXY_CALC").points} />}
      {cot && <Graphique titre="COT or : net Managed Money" points={cot.points} />}
    </div>
  );
}
