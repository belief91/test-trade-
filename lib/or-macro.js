// lib/or-macro.js
// Contexte macro américain de l'or (FRED) et chiffres publiés face aux prévisions
// (calendrier de BELIEFX). CONTEXTE SEULEMENT : n'entre pas dans le score.
import { parserCSVFred } from "./or-fondamental-service.js";
import { lireArchiveCalendrier } from "./calendrier-archive-r2.js";

// mode "niveau" : valeur et écart avec la publication précédente.
// mode "pct" : variation sur la période et sur un an, en %.
export const SERIES_MACRO = [
  { id: "PAYEMS", libelle: "NFP : emplois créés sur le mois (milliers)", mode: "creation", ageMax: 80 },
  { id: "UNRATE", libelle: "Taux de chômage (%)", mode: "niveau", ageMax: 80 },
  { id: "ICSA", libelle: "Inscriptions hebdo au chômage", mode: "niveau", ageMax: 21 },
  { id: "JTSJOL", libelle: "Offres d'emploi JOLTS (milliers)", mode: "niveau", ageMax: 100 },
  { id: "CES0500000003", libelle: "Salaire horaire moyen", mode: "pct", ageMax: 80 },
  { id: "RSAFS", libelle: "Ventes au détail", mode: "pct", ageMax: 80 },
  { id: "INDPRO", libelle: "Production industrielle", mode: "pct", ageMax: 80 },
  { id: "A191RL1Q225SBEA", libelle: "PIB réel US (% annualisé, trimestre)", mode: "niveau", ageMax: 220 },
  { id: "DFEDTARU", libelle: "Taux directeur Fed, borne haute (%)", mode: "niveau", ageMax: 10 },
  { id: "T10Y2Y", libelle: "Écart de taux US 10 ans moins 2 ans (points)", mode: "niveau", ageMax: 10 },
];

const arrondi = (v) => (v === null || !Number.isFinite(v) ? null : +v.toFixed(2));

export function resumerMacro(def, obs, maintenant = new Date()) {
  const [date, valeur] = obs.at(-1);
  const avant = obs.at(-2)?.[1];
  const base = { id: def.id, libelle: def.libelle, date, perime: (maintenant - new Date(`${date}T00:00:00Z`)) / 86400000 > def.ageMax };
  if (def.mode === "creation") {
    // Le NFP est la VARIATION de l'emploi total, pas son niveau.
    const precedente = obs.length > 2 ? obs.at(-2)[1] - obs.at(-3)[1] : null;
    return { ...base, valeur: avant === undefined ? null : arrondi(valeur - avant), precedent: arrondi(precedente) };
  }
  if (def.mode === "pct") {
    const an = new Map(obs).get(`${Number(date.slice(0, 4)) - 1}${date.slice(4)}`);
    return {
      ...base,
      libelle: `${def.libelle} (% sur 1 mois)`,
      valeur: avant ? arrondi((valeur / avant - 1) * 100) : null,
      surUnAn: an ? arrondi((valeur / an - 1) * 100) : null,
    };
  }
  return { ...base, valeur: arrondi(valeur), precedent: avant === undefined ? null : arrondi(avant) };
}

export async function collecterMacro() {
  const depuis = new Date(Date.now() - 800 * 86400000).toISOString().slice(0, 10);
  const erreurs = [];
  const lignes = await Promise.all(
    SERIES_MACRO.map(async (def) => {
      try {
        const res = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${def.id}&cosd=${depuis}`, { cache: "no-store", signal: AbortSignal.timeout(20000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return resumerMacro(def, parserCSVFred(await res.text(), def.id));
      } catch (e) {
        erreurs.push({ source: `FRED ${def.id}`, message: e.message });
        return null;
      }
    })
  );
  return { macro: lignes.filter(Boolean), erreurs };
}

// Publications USD des 45 derniers jours ayant un chiffre réel.
export function filtrerPublications(evenements, maintenant = new Date(), jours = 45) {
  return evenements
    .map((e) => ({ ...e, t: Date.parse(String(e.date).replace(/^[A-Za-z]+ /, "") + " UTC") }))
    .filter((e) => e.devise === "USD" && e.reel && e.t <= maintenant && maintenant - e.t <= jours * 86400000)
    .sort((a, b) => b.t - a.t)
    .slice(0, 20)
    .map((e) => ({
      date: new Date(e.t).toISOString().slice(0, 10),
      evenement: e.evenement,
      reel: e.reel,
      prevision: e.consensus || e.prevision || "",
      precedent: e.precedent || "",
    }));
}

export async function publicationsRecentes() {
  return filtrerPublications(await lireArchiveCalendrier());
}
