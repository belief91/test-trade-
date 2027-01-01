// lib/or-donnees.js
// Historiques nécessaires au biais, identiques pour le direct et pour le test.
// Cours de l'or : NBP (banque centrale de Pologne), en PLN/g, converti en USD/once
// avec les taux de référence BCE. C'est une approximation du cours, pas le LBMA.
import { parserCSVFred, calculerDXY, calculerCOTOr } from "./or-fondamental-service.js";

const JOUR = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const FRED = { reel: "DFII10", vix: "VIXCLS", hy: "BAMLH0A0HYM2", cpi: "CPIAUCSL", us2y: "DGS2" };
const BCE = "https://data-api.ecb.europa.eu/service/data/EXR";

async function telecharger(url) {
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export function convertirOr(nbp, csvBce) {
  const lignes = String(csvBce).trim().split(/\r?\n/);
  const entete = lignes.shift().split(",");
  const [iDev, iDate, iVal] = ["CURRENCY", "TIME_PERIOD", "OBS_VALUE"].map((c) => entete.indexOf(c));
  if (iDev < 0 || iDate < 0 || iVal < 0) throw new Error("réponse BCE inattendue");
  const taux = new Map();
  for (const ligne of lignes) {
    const c = ligne.split(",");
    if (!taux.has(c[iDate])) taux.set(c[iDate], {});
    taux.get(c[iDate])[c[iDev]] = Number(c[iVal]);
  }
  return nbp
    .filter((l) => l.cena > 0 && taux.get(l.data)?.USD && taux.get(l.data)?.PLN)
    .map((l) => [l.data, +((l.cena * 31.1034768) / (taux.get(l.data).PLN / taux.get(l.data).USD)).toFixed(2)])
    .sort((a, b) => a[0].localeCompare(b[0]));
}

// Colonne GPR_AER : méthode Caldara-Iacoviello, publiée sous licence CC BY.
export function parserGPR(csv, debut) {
  const lignes = String(csv).trim().split(/\r?\n/);
  const entete = lignes.shift().split(",");
  const [iDate, iVal] = [entete.indexOf("Date"), entete.indexOf("GPR_AER")];
  if (iDate < 0 || iVal < 0) throw new Error("fichier GPR inattendu");
  // 120 jours d'avance pour les moyennes du début de période.
  const depuis = iso(Date.parse(debut) - 120 * JOUR);
  const obs = [];
  for (const ligne of lignes) {
    const c = ligne.split(",");
    if (c[iDate] >= depuis && c[iVal] && Number.isFinite(Number(c[iVal]))) obs.push([c[iDate], Number(c[iVal])]);
  }
  if (!obs.length) throw new Error("aucune observation GPR");
  return obs.sort((a, b) => a[0].localeCompare(b[0]));
}

async function coursOr(debut, fin) {
  // L'API NBP limite chaque requête à 93 jours.
  const fenetres = [];
  for (let t = Date.parse(debut); t <= Date.parse(fin); t += 90 * JOUR) {
    fenetres.push([iso(t), iso(Math.min(t + 89 * JOUR, Date.parse(fin)))]);
  }
  const morceaux = [];
  for (let i = 0; i < fenetres.length; i += 6) {
    morceaux.push(...(await Promise.all(fenetres.slice(i, i + 6).map(async ([a, b]) => {
      const res = await fetch(`https://api.nbp.pl/api/cenyzlota/${a}/${b}/?format=json`, { cache: "no-store", signal: AbortSignal.timeout(25000) });
      if (res.status === 404) return []; // fenêtre sans publication (jours fériés)
      if (!res.ok) throw new Error(`NBP HTTP ${res.status}`);
      return res.json();
    }))));
  }
  const csv = await telecharger(`${BCE}/D.USD+PLN.EUR.SP00.A?startPeriod=${debut}&format=csvdata&detail=dataonly`);
  return convertirOr(morceaux.flat(), csv);
}

/** Chaque source échoue isolément et figure dans `erreurs`. */
export async function chargerDonnees(debut) {
  const fin = iso(Date.now());
  const donnees = { reel: [], vix: [], hy: [], cpi: [], us2y: [], dxy: [], prix: [], cot: [], gpr: [] };
  const erreurs = [];
  const essayer = async (cle, nom, f) => {
    try { donnees[cle] = await f(); } catch (e) { erreurs.push({ source: nom, message: e.message }); }
  };
  // Le CPI a besoin de 15 mois d'avance pour le glissement annuel.
  const debutCPI = iso(Date.parse(debut) - 500 * JOUR);
  await Promise.all([
    ...Object.entries(FRED).map(([cle, id]) =>
      essayer(cle, `FRED ${id}`, async () => parserCSVFred(await telecharger(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${cle === "cpi" ? debutCPI : debut}`), id))),
    essayer("gpr", "GPR (Iacoviello)", async () => parserGPR(await telecharger("https://www.matteoiacoviello.com/ai_gpr_files/ai_gpr_data_daily.csv"), debut)),
    essayer("dxy", "BCE (DXY)", async () => calculerDXY(await telecharger(`${BCE}/D.USD+JPY+GBP+CAD+SEK+CHF.EUR.SP00.A?startPeriod=${debut}&format=csvdata&detail=dataonly`))),
    essayer("prix", "NBP (cours de l'or)", () => coursOr(debut, fin)),
    essayer("cot", "CFTC 088691", async () => {
      const p = new URLSearchParams({ cftc_contract_market_code: "088691", $order: "report_date_as_yyyy_mm_dd DESC", $limit: "450" });
      return calculerCOTOr(JSON.parse(await telecharger(`https://publicreporting.cftc.gov/resource/72hh-3qpy.json?${p}`))).historique;
    }),
  ]);
  return { donnees, erreurs };
}
