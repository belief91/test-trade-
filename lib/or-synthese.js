// lib/or-synthese.js
// Bloc XAUUSD de la synthèse : le biais est calculé par le code, l'IA le rédige.
import { calculerBiais } from "./or-biais.js";
import { chargerDonnees } from "./or-donnees.js";
import { resumerBanquesCentrales } from "./or-banques-centrales.js";
import { lireJSONDepuisR2 } from "./r2-client";

// Résultat du test 2020-2026 (route /api/or-fondamental/backtest, lancé le 01/01/2027).
export const FIABILITE = "Fiabilité mesurée 2020-2026 : 55,8 % à 4 semaines (231 signaux) et 49,1 % à 1 semaine (232), contre 58,4 % et 54,7 % pour un biais toujours haussier. Aucun avantage démontré : indicateur de contexte, pas un signal de trade.";

const PROMPT = `Tu es analyste fondamental de l'or (XAUUSD). Rédige le bloc d'analyse du {{DATE}}.

RÈGLES ABSOLUES
1. Le BIAIS et le SCORE ci-dessous sont calculés par un système déterministe. Recopie-les sans les modifier ni les discuter.
2. N'utilise QUE les données de ce message. Aucune connaissance externe, aucun chiffre, événement ou niveau de prix absent du dossier.
3. Une donnée "NON_DISPONIBLE" est signalée comme telle, jamais estimée.
4. Aucun objectif de prix, aucun conseil d'entrée, aucune probabilité inventée.
5. Le contexte qualitatif sert à expliquer. S'il contredit le biais, écris-le dans CONTRADICTIONS.

BIAIS CALCULÉ : {{BIAIS}} (score {{SCORE}}, de -1 à +1 ; neutre entre -0,25 et +0,25)

FACTEURS (variation, effet sur l'or : +1 soutien, -1 pression, 0 neutre)
{{FACTEURS}}

DERNIERS NIVEAUX
{{NIVEAUX}}

BANQUES CENTRALES (tonnes, FMI, publication avec retard)
{{BANQUES}}

CONTEXTE QUALITATIF : banque centrale américaine
{{BC_USD}}

CONTEXTE QUALITATIF : géopolitique
{{GEOPO}}

FORMAT (texte brut, 220 mots maximum)
XAUUSD — BIAIS {{BIAIS}} (score {{SCORE}})
Moteurs favorables : ...
Moteurs défavorables : ...
Contradictions : ...
Données manquantes : ...
Ce qui inverserait le biais : (uniquement à partir des facteurs ci-dessus)
Termine par cette ligne, recopiée exactement :
{{FIABILITE}}`;

export async function biaisDuJour(date = new Date().toISOString().slice(0, 10)) {
  const debut = new Date(Date.parse(date) - 200 * 86400000).toISOString().slice(0, 10);
  const { donnees, erreurs } = await chargerDonnees(debut);
  let stock = {};
  try { stock = await lireJSONDepuisR2("database/or-fondamental/historique.json"); } catch (e) { erreurs.push({ source: "R2 historique or", message: e.message }); }
  // CFTC en panne : dernier historique connu, le calcul écarte les données trop anciennes.
  if (!donnees.cot.length) donnees.cot = stock.cot || [];
  return { ...calculerBiais(donnees, date), donnees, erreurs, banques: resumerBanquesCentrales(stock.banquesCentrales) };
}

export function construirePromptOr(r, { bcUsd = "NON_DISPONIBLE", geopo = "NON_DISPONIBLE" } = {}) {
  const niveau = (nom, serie) => (serie?.length ? `${nom} : ${serie[serie.length - 1][1]} (au ${serie[serie.length - 1][0]})` : `${nom} : NON_DISPONIBLE`);
  const variables = {
    DATE: r.date,
    BIAIS: r.biais,
    SCORE: r.score === null ? "NON_DISPONIBLE" : String(r.score),
    FACTEURS: r.facteurs.map((f) => `- ${f.libelle} : ${f.variation === null ? "NON_DISPONIBLE" : `${f.variation} → ${f.score}`}`).join("\n"),
    NIVEAUX: [
      niveau("Or USD/once (NBP converti, approximation)", r.donnees.prix),
      niveau("Taux réel US 10 ans %", r.donnees.reel),
      niveau("DXY calculé", r.donnees.dxy),
      niveau("VIX", r.donnees.vix),
      niveau("Spread High Yield %", r.donnees.hy),
    ].join("\n"),
    BANQUES: r.banques.length ? r.banques.map((b) => `- ${b.pays} (${b.mois}${b.perime ? ", périmé" : ""}) : ${b.tonnes} t, 3 mois ${b.variation3m ?? "NON_DISPONIBLE"}`).join("\n") : "NON_DISPONIBLE",
    BC_USD: bcUsd,
    GEOPO: geopo,
    FIABILITE,
  };
  return Object.entries(variables).reduce((texte, [k, v]) => texte.split(`{{${k}}}`).join(v), PROMPT);
}
