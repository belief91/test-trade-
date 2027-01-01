// lib/or-biais.js
// Biais directionnel de l'or : calcul DÉTERMINISTE. Règles fixées avant tout test
// (signes des moteurs du World Gold Council, seuils de neutralité, poids égaux
// par groupe). Ne pas les ajuster sur les résultats du backtest.

const JOUR = 86400000;
const age = (date, t) => (Date.parse(t) - Date.parse(date)) / JOUR;

// Dernier index dont la date est <= limite (séries triées).
export function indexAvant(serie, limite, cle = (o) => o[0]) {
  let bas = 0, haut = serie.length - 1, res = -1;
  while (bas <= haut) {
    const m = (bas + haut) >> 1;
    if (cle(serie[m]) <= limite) { res = m; bas = m + 1; } else haut = m - 1;
  }
  return res;
}

const reculer = (t, jours) => new Date(Date.parse(t) - jours * JOUR).toISOString().slice(0, 10);

// Variation sur n observations, avec les seules données connues à la date t.
function variation(serie = [], t, { n = 20, delai = 1, pct = false } = {}) {
  const i = indexAvant(serie, reculer(t, delai));
  if (i < n || age(serie[i][0], t) > 10) return null;
  const a = serie[i - n][1], b = serie[i][1];
  return pct ? (b / a - 1) * 100 : b - a;
}

// CPI : le mois M n'est connu que vers le milieu de M+1 (délai de 45 jours).
function accelerationCPI(cpi = [], t) {
  const i = indexAvant(cpi, reculer(t, 45));
  if (i < 0 || age(cpi[i][0], t) > 110) return null;
  const parDate = new Map(cpi);
  const decaler = (d, mois) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCMonth(x.getUTCMonth() - mois); return x.toISOString().slice(0, 10); };
  const glissement = (d) => (parDate.has(d) && parDate.has(decaler(d, 12)) ? (parDate.get(d) / parDate.get(decaler(d, 12)) - 1) * 100 : null);
  const a = glissement(cpi[i][0]), b = glissement(decaler(cpi[i][0], 3));
  return a === null || b === null ? null : a - b;
}

// COT : position du mardi, publiée le vendredi (délai de 4 jours).
function variationCOT(cot = [], t) {
  const i = indexAvant(cot, reculer(t, 4), (o) => o.date);
  if (i < 4 || age(cot[i].date, t) > 20) return null;
  return cot[i].managedMoney.net - cot[i - 4].managedMoney.net;
}

// sens : +1 si la hausse du facteur soutient l'or, -1 si elle le pénalise.
export const FACTEURS = [
  { id: "taux_reel", groupe: "Coût d'opportunité", libelle: "Taux réel US 10 ans (20 séances, points)", sens: -1, seuil: 0.05, f: (d, t) => variation(d.reel, t) },
  { id: "dxy", groupe: "Coût d'opportunité", libelle: "DXY calculé (20 séances, %)", sens: -1, seuil: 0.5, f: (d, t) => variation(d.dxy, t, { pct: true }) },
  { id: "vix", groupe: "Risque et incertitude", libelle: "VIX (20 séances, points)", sens: 1, seuil: 2, f: (d, t) => variation(d.vix, t) },
  { id: "spread", groupe: "Risque et incertitude", libelle: "Spread High Yield (20 séances, points)", sens: 1, seuil: 0.15, f: (d, t) => variation(d.hy, t) },
  { id: "inflation", groupe: "Risque et incertitude", libelle: "Accélération du CPI annuel (3 mois, points)", sens: 1, seuil: 0.2, f: (d, t) => accelerationCPI(d.cpi, t) },
  { id: "prix", groupe: "Momentum", libelle: "Cours de l'or (20 séances, %)", sens: 1, seuil: 1, f: (d, t) => variation(d.prix, t, { pct: true, delai: 0 }) },
  { id: "cot", groupe: "Momentum", libelle: "COT net Managed Money (4 semaines, contrats)", sens: 1, seuil: 10000, f: (d, t) => variationCOT(d.cot, t) },
];

const moyenne = (l) => l.reduce((a, b) => a + b, 0) / l.length;
export const SEUIL_BIAIS = 0.25;

export function calculerBiais(donnees, t) {
  const facteurs = FACTEURS.map(({ f, ...def }) => {
    const v = f(donnees, t);
    const score = v === null ? null : Math.abs(v) < def.seuil ? 0 : Math.sign(v) * def.sens;
    return { ...def, variation: v === null ? null : +v.toFixed(3), score };
  });
  const groupes = {};
  for (const x of facteurs) if (x.score !== null) (groupes[x.groupe] ||= []).push(x.score);
  const notes = Object.fromEntries(Object.entries(groupes).map(([g, l]) => [g, +moyenne(l).toFixed(2)]));
  if (Object.keys(notes).length < 2) return { date: t, biais: "INDETERMINE", score: null, groupes: notes, facteurs };
  const score = +moyenne(Object.values(notes)).toFixed(2);
  const biais = score >= SEUIL_BIAIS ? "HAUSSIER" : score <= -SEUIL_BIAIS ? "BAISSIER" : "NEUTRE";
  return { date: t, biais, score, groupes: notes, facteurs };
}

// Test hebdomadaire (vendredis). Entrée au cours SUIVANT la date du signal.
export function backtester(donnees, debut, fin, horizons = [5, 20]) {
  const { prix } = donnees;
  const vide = () => ({ signaux: 0, reussis: 0, haussiers: 0, haussiersReussis: 0, baissiers: 0, baissiersReussis: 0, neutres: 0, toujoursHaussier: 0, momentumSeul: 0, momentumSignaux: 0 });
  const resultats = Object.fromEntries(horizons.map((h) => [h, {}]));
  let t = Date.parse(debut);
  while (new Date(t).getUTCDay() !== 5) t += JOUR;

  for (; t <= Date.parse(fin); t += 7 * JOUR) {
    const date = new Date(t).toISOString().slice(0, 10);
    const r = calculerBiais(donnees, date);
    if (r.biais === "INDETERMINE") continue;
    const entree = indexAvant(prix, date) + 1;
    const momentum = r.facteurs.find((x) => x.id === "prix").score;
    for (const h of horizons) {
      if (entree <= 0 || entree + h >= prix.length) continue;
      const sens = Math.sign(prix[entree + h][1] - prix[entree][1]);
      for (const cle of [date.slice(0, 4), "total"]) {
        const s = (resultats[h][cle] ||= vide());
        if (momentum) { s.momentumSignaux++; if (momentum === sens) s.momentumSeul++; }
        if (r.biais === "NEUTRE") { s.neutres++; continue; }
        const attendu = r.biais === "HAUSSIER" ? 1 : -1;
        s.signaux++;
        if (sens === 1) s.toujoursHaussier++;
        const ok = sens === attendu;
        if (ok) s.reussis++;
        if (attendu === 1) { s.haussiers++; if (ok) s.haussiersReussis++; } else { s.baissiers++; if (ok) s.baissiersReussis++; }
      }
    }
  }
  const pct = (a, b) => (b ? +((a / b) * 100).toFixed(1) : null);
  for (const parPeriode of Object.values(resultats)) {
    for (const [cle, s] of Object.entries(parPeriode)) {
      parPeriode[cle] = {
        signaux: s.signaux,
        neutres: s.neutres,
        reussitePct: pct(s.reussis, s.signaux),
        haussier: { n: s.haussiers, reussitePct: pct(s.haussiersReussis, s.haussiers) },
        baissier: { n: s.baissiers, reussitePct: pct(s.baissiersReussis, s.baissiers) },
        referenceToujoursHaussierPct: pct(s.toujoursHaussier, s.signaux),
        referenceMomentumSeulPct: pct(s.momentumSeul, s.momentumSignaux),
      };
    }
  }
  return resultats;
}
