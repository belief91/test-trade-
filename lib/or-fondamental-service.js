// lib/or-fondamental-service.js
// Données fondamentales de l'or : FRED (export CSV public, sans clé), DXY calculé
// à partir des taux de référence BCE, et COT CFTC "Disaggregated Futures Only" (72hh-3qpy, or COMEX 088691).
// Collecte et calcul déterministes uniquement, aucun appel IA.

const FRED_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv";
const CFTC_URL = "https://publicreporting.cftc.gov/resource/72hh-3qpy.json";
const CODE_OR = "088691";
const BCE_URL = "https://data-api.ecb.europa.eu/service/data/EXR/D.USD+JPY+GBP+CAD+SEK+CHF.EUR.SP00.A";

// Calculé par nous (pondérations ICE, fixing BCE ~14h15 CET) : ce n'est pas la clôture officielle ICE.
export const SERIE_DXY = { id: "DXY_CALC", groupe: "dollar", libelle: "DXY calculé (fixing BCE)", ageMaxJours: 7 };

// ageMaxJours : au-delà, la série est signalée périmée.
export const SERIES_FRED = [
  { id: "DFII5", groupe: "taux_reels", libelle: "Taux réel US 5 ans", ageMaxJours: 7 },
  { id: "DFII10", groupe: "taux_reels", libelle: "Taux réel US 10 ans", ageMaxJours: 7 },
  { id: "VIXCLS", groupe: "volatilite", libelle: "VIX (clôture)", ageMaxJours: 7 },
  { id: "BAMLH0A0HYM2", groupe: "spreads", libelle: "Spread High Yield US (OAS)", ageMaxJours: 7 },
  { id: "BAMLC0A0CM", groupe: "spreads", libelle: "Spread Investment Grade US (OAS)", ageMaxJours: 7 },
  { id: "CPIAUCSL", groupe: "inflation", libelle: "CPI US", mensuelle: true, ageMaxJours: 80 },
  { id: "CPILFESL", groupe: "inflation", libelle: "Core CPI US", mensuelle: true, ageMaxJours: 80 },
  { id: "PCEPI", groupe: "inflation", libelle: "PCE US", mensuelle: true, ageMaxJours: 100 },
  { id: "PCEPILFE", groupe: "inflation", libelle: "Core PCE US", mensuelle: true, ageMaxJours: 100 },
];

export const TOUTES_SERIES = [SERIE_DXY, ...SERIES_FRED];

const arrondi = (v, d = 2) => (v === null || !Number.isFinite(v) ? null : +v.toFixed(d));

export function calculerDXY(csv) {
  const lignes = String(csv).trim().split(/\r?\n/);
  const entete = (lignes.shift() || "").split(",");
  const [iDev, iDate, iVal] = ["CURRENCY", "TIME_PERIOD", "OBS_VALUE"].map((c) => entete.indexOf(c));
  if (iDev < 0 || iDate < 0 || iVal < 0) throw new Error("réponse BCE inattendue");

  const parDate = new Map();
  for (const ligne of lignes) {
    const c = ligne.split(",");
    const v = Number(c[iVal]);
    if (!c[iVal] || !(v > 0)) continue;
    if (!parDate.has(c[iDate])) parDate.set(c[iDate], {});
    parDate.get(c[iDate])[c[iDev]] = v;
  }

  const obs = [];
  for (const [date, t] of parDate) {
    // La BCE cote 1 EUR en devise : les paires du panier sont des taux croisés.
    const { USD, JPY, GBP, CAD, SEK, CHF } = t;
    if (![USD, JPY, GBP, CAD, SEK, CHF].every(Boolean)) continue;
    const dxy =
      50.14348112 *
      USD ** -0.576 *
      (JPY / USD) ** 0.136 *
      (USD / GBP) ** -0.119 *
      (CAD / USD) ** 0.091 *
      (SEK / USD) ** 0.042 *
      (CHF / USD) ** 0.036;
    obs.push([date, +dxy.toFixed(3)]);
  }
  if (!obs.length) throw new Error("aucune date BCE complète");
  return obs.sort((a, b) => a[0].localeCompare(b[0]));
}

export function parserCSVFred(texte, id) {
  const lignes = String(texte).trim().split(/\r?\n/);
  const entete = (lignes.shift() || "").split(",");
  // Une page d'erreur HTML renvoyée en 200 ne doit jamais passer pour des données.
  if (entete[1]?.trim() !== id) throw new Error(`réponse FRED inattendue pour ${id}`);
  const obs = [];
  for (const ligne of lignes) {
    const [date, brut] = ligne.split(",");
    const valeur = Number(brut);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !brut?.trim() || !Number.isFinite(valeur)) continue;
    obs.push([date, valeur]);
  }
  if (!obs.length) throw new Error(`aucune observation exploitable pour ${id}`);
  return obs;
}

// Les nouvelles valeurs (révisions comprises) priment ; les anciennes sorties de
// la fenêtre FRED (spreads ICE : 3 ans) sont conservées.
export function fusionner(ancien = [], nouveau = []) {
  return [...new Map([...ancien, ...nouveau])].sort((a, b) => a[0].localeCompare(b[0]));
}

function decalerMois(date, mois) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + mois);
  return d.toISOString().slice(0, 10);
}

export function resumerSerie(def, obs, maintenant = new Date()) {
  const [date, valeur] = obs[obs.length - 1];
  const ageJours = Math.floor((maintenant - new Date(`${date}T00:00:00Z`)) / 86400000);
  const base = { libelle: def.libelle, groupe: def.groupe, date, valeur: arrondi(valeur, 3), perime: ageJours > def.ageMaxJours };

  if (def.mensuelle) {
    // Comparaison par date et non par position : un mois peut manquer chez FRED.
    const parDate = new Map(obs);
    const variation = (mois) => {
      const ref = parDate.get(decalerMois(date, -mois));
      return ref ? arrondi((valeur / ref - 1) * 100) : null;
    };
    return { ...base, variationMensuellePct: variation(1), glissementAnnuelPct: variation(12) };
  }

  // Variations en points, sur 1, 5 et 20 séances.
  const delta = (n) => (obs.length > n ? arrondi(valeur - obs[obs.length - 1 - n][1], 3) : null);
  return { ...base, variation1j: delta(1), variation5j: delta(5), variation20j: delta(20) };
}

export function calculerCOTOr(lignes, maintenant = new Date()) {
  const champ = (l, nom) => {
    const v = Number(l[nom]);
    if (l[nom] === undefined || !Number.isFinite(v)) throw new Error(`champ CFTC manquant : ${nom}`);
    return v;
  };
  const histo = lignes
    .map((l) => {
      const openInterest = champ(l, "open_interest_all");
      const long = champ(l, "m_money_positions_long_all");
      const short = champ(l, "m_money_positions_short_all");
      return {
        date: String(l.report_date_as_yyyy_mm_dd).slice(0, 10),
        openInterest,
        managedMoney: { long, short, net: long - short, netPctOI: openInterest ? arrondi(((long - short) / openInterest) * 100) : null },
        producteurs: { net: champ(l, "prod_merc_positions_long") - champ(l, "prod_merc_positions_short") },
        // Le double underscore est le nom réel du champ dans le dataset CFTC.
        swapDealers: { net: champ(l, "swap_positions_long_all") - champ(l, "swap__positions_short_all") },
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  return resumerCOT(histo, maintenant);
}

export function resumerCOT(histo, maintenant = new Date()) {
  if (!histo.length) throw new Error("aucune ligne COT or");

  const dernier = histo[histo.length - 1];
  const precedent = histo[histo.length - 2];
  const nets = histo.slice(-156).map((h) => h.managedMoney.net);
  const min = Math.min(...nets);
  const max = Math.max(...nets);
  return {
    ...dernier,
    perime: (maintenant - new Date(`${dernier.date}T00:00:00Z`)) / 86400000 > 14,
    variationNetManagedMoney: precedent ? dernier.managedMoney.net - precedent.managedMoney.net : null,
    variationOpenInterest: precedent ? dernier.openInterest - precedent.openInterest : null,
    // 0 = position nette la plus basse de la fenêtre, 100 = la plus haute.
    indiceCOT: max > min ? arrondi(((dernier.managedMoney.net - min) / (max - min)) * 100, 1) : null,
    semainesIndice: nets.length,
    historique: histo,
  };
}

async function telecharger(url) {
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** Chaque source échoue isolément : les erreurs sont listées, jamais remplacées par des valeurs. */
export async function collecterOrFondamental() {
  const erreurs = [];
  const historiques = {};

  await Promise.all(
    SERIES_FRED.map(async (def) => {
      try {
        const texte = await telecharger(`${FRED_URL}?id=${def.id}&cosd=2018-01-01`);
        historiques[def.id] = parserCSVFred(texte, def.id);
      } catch (e) {
        erreurs.push({ source: `FRED ${def.id}`, message: e.message });
      }
    })
  );

  try {
    historiques[SERIE_DXY.id] = calculerDXY(await telecharger(`${BCE_URL}?startPeriod=2018-01-01&format=csvdata&detail=dataonly`));
  } catch (e) {
    erreurs.push({ source: "BCE (DXY calculé)", message: e.message });
  }

  let cot = null;
  try {
    const params = new URLSearchParams({
      cftc_contract_market_code: CODE_OR,
      $order: "report_date_as_yyyy_mm_dd DESC",
      $limit: "160",
    });
    cot = calculerCOTOr(JSON.parse(await telecharger(`${CFTC_URL}?${params}`)));
  } catch (e) {
    erreurs.push({ source: "CFTC 088691", message: e.message });
  }

  return { historiques, cot, erreurs };
}
