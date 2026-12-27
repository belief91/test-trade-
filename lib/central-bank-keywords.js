// lib/central-bank-keywords.js
// Source : BELIEFX_referentiel_categorise.pdf
// Référentiel dédupliqué — événements bancaires + mots-clés monétaires G10

// ───────────────────────────────────────────────────────────────
// A.8 — Déclencheurs génériques (script de reconnaissance matin)
// Recoupe les catégories A.1 à A.5 du référentiel
// ───────────────────────────────────────────────────────────────
export const EVENT_TRIGGERS = [
  "fomc",
  "rate statement",
  "rate decision",
  "policy statement",
  "monetary policy statement",
  "monetary policy assessment",
  "minutes",
  "press conference",
  "governor speech",
];

// ───────────────────────────────────────────────────────────────
// Mapping devise → banque centrale (8 institutions — NOK/SEK retirées
// le 29/08 à la demande explicite : plus suivies par le pipeline
// banque centrale)
// ───────────────────────────────────────────────────────────────
export const DEVISE_TO_BANQUE = {
  USD: "Fed",
  EUR: "ECB",
  GBP: "BoE",
  JPY: "BoJ",
  CHF: "SNB",
  CAD: "BoC",
  AUD: "RBA",
  NZD: "RBNZ",
};

// ───────────────────────────────────────────────────────────────
// B — Mots-clés monétaires, par catégorie fonctionnelle
// Utilisés par le script de filtrage de paragraphes (post-scraping)
//
// FIX (test Fed, 20/09) : "hike", "cut", "hold", "pause", "pivot"
// retirés de politiqueMonetaire et déplacés vers TRAP_WORDS — ce sont
// des mots anglais courants à double sens (ex: "hike" = randonnée ou
// hausse de taux). Confirmé en conditions réelles : un discours Fed
// mentionnant des randonnées à Jackson Hole faisait passer 3 phrases
// hors-sujet uniquement à cause de "hikes" au sens littéral.
// ───────────────────────────────────────────────────────────────
export const MONETARY_KEYWORDS = {
  politiqueMonetaire: [
    "monetary policy", "policy stance", "policy rate", "bank rate",
    "interest rate", "restrictive", "accommodative", "easing", "tightening",
    "forward guidance", "rate path",
    "terminal rate", "gradual adjustment", "policy normalization",
    "less restrictive", "sufficiently restrictive", "recalibrating", "dial back",
  ],
  inflation: [
    "inflation", "core inflation", "underlying inflation", "services inflation",
    "disinflation", "price stability", "inflation expectations",
    "inflationary pressures", "cpi", "core cpi", "pce", "core pce",
    "above target", "below target", "transitory", "persistent", "deflation",
    "price pressure", "2% target", "sticky inflation", "second-round effects",
    "broad-based inflation", "wage-price spiral", "shelter inflation",
    "goods deflation", "last mile",
  ],
  croissanceActivite: [
    "growth", "economic activity", "domestic demand", "slowdown", "recovery",
    "recession", "soft landing", "hard landing", "gdp", "expansion",
    "contraction", "stagflation", "resilient", "robust growth",
    "economic outlook", "downside risk", "upside risk", "output gap",
    "demand weakening", "leading indicators", "pmi", "yield curve inverted",
    "consumer spending", "business investment", "credit growth",
  ],
  marcheTravail: [
    "labor market", "labour market", "employment", "unemployment", "wages",
    "wage growth", "earnings", "slack", "nfp", "full employment",
    "job creation", "jobless claims", "labor market tight", "labor market cooling",
    "participation rate", "job openings", "quits rate", "hiring", "layoffs",
    "labor market rebalancing", "real wages", "nominal wages",
  ],
  guidanceOrientation: [
    "outlook", "uncertainty", "balanced risks", "data dependent",
    "higher for longer", "premature cut", "meeting by meeting", "dot plot",
    "sep", "patient", "watchful", "optionality", "not on a preset course",
    "gaining confidence", "further progress", "sufficient progress",
    "the time has come", "we cannot declare victory", "premature easing",
    "inflation not yet defeated", "cannot declare victory", "strong vigilance",
  ],
  liquiditeBilan: [
    "balance sheet", "qe", "qt", "asset purchases", "reinvestment", "reserves",
    "tapering", "pepp", "app", "yield curve control", "ycc",
    "balance sheet runoff",
  ],
  conditionsFinancieres: [
    "exchange rate", "currency", "financial conditions", "credit conditions",
    "yield curve", "financial stability", "systemic risk", "banking stress",
    "market volatility", "financial conditions eased", "financial conditions tightened",
  ],
};

// ───────────────────────────────────────────────────────────────
// B.8 — Mots-clés spécifiques par banque (non transférables)
// Norges Bank / Riksbank retirées le 29/08 avec DEVISE_TO_BANQUE.
// ───────────────────────────────────────────────────────────────
export const BANK_SPECIFIC_KEYWORDS = {
  // FIX (18/10) : "federal funds rate" et "target range" ajoutes. Les communiques
  // Fed ecrivent "federal funds rate" (et non "fed funds rate") : la phrase de
  // decision ("...raise the target range for the federal funds rate...") n'etait
  // retenue que par accident, via "app" dans "approved".
  Fed: ["fed funds rate", "federal funds rate", "target range", "fomc", "dot plot", "beige book", "median dot"],
  // Ajouts (17/12/2026) : formulations du communique/de la declaration BCE
  // ("three key ECB interest rates", "data-dependent and meeting-by-meeting",
  // "Transmission Protection Instrument") + facilites permanentes, HICP, wage tracker.
  ECB: [
    "deposit facility rate", "app", "pepp", "tpi", "main refinancing rate",
    "key ecb interest rates", "marginal lending facility", "deposit facility",
    "transmission protection instrument", "asset purchase programme",
    "hicp", "wage tracker", "negotiated wages", "meeting-by-meeting", "data-dependent",
  ],
  // FIX (18/10) : "call rate" ajoute. La decision BoJ s'ecrit "...encourage the
  // uncollateralized overnight call rate to remain at around 1.0 percent" :
  // aucun mot-cle ne la reconnaissait, elle etait perdue.
  BoJ: ["ycc", "negative interest rate", "exit from nirp", "nimble operations", "call rate"],
  // Ajouts (21/12/2026) : formulations du resume/minutes du MPC du 17/12 ("voted by a majority of 5-4 to
  // maintain Bank Rate"), de l'interview du Gouverneur (energy price cap) et des discours des membres.
  BoE: [
    "mpc", "mpc vote", "gilt purchases", "voted to hike", "voted to cut", "voted unanimously",
    "bank rate", "monetary policy committee", "voted by a majority", "voted to maintain",
    "voted to increase", "voted to reduce", "second-round effects", "indirect effects",
    "services price inflation", "quantitative tightening", "gilt", "energy price cap",
  ],
  // Le franc et les interventions de change sont le second instrument de la BNS (communique du 10/12/2026).
  SNB: [
    "sight deposits", "chf too strong", "fx intervention", "foreign exchange market", "foreign exchange interventions",
    "monetary conditions", "swiss franc", "price stability",
  ],
  BoC: [
    "overnight rate", "canadian cpi", "policy interest rate", "governing council", "neutral range",
    "neutral zone", "excess supply", "cost pressures", "pass-through", "cpi-trim", "cpi-median",
  ],
  RBA: ["cash rate", "board judged"],
  // RBNZ : pas de mots-clés spécifiques listés dans le référentiel
  RBNZ: [],
};

// ───────────────────────────────────────────────────────────────
// B.9 — Mots pièges : n'entrent JAMAIS dans la liste de déclenchement.
// RÈGLE : un mot piège ne fait jamais passer une phrase à lui seul —
// la phrase ne passe que si elle contient, PAR AILLEURS, un vrai mot
// des catégories 1-8 (MONETARY_KEYWORDS ou BANK_SPECIFIC_KEYWORDS).
//
// FIX (test Fed, 20/09) : "inflation" et "growth" RETIRÉS de cette
// liste — ce sont des termes économiques centraux et unambigus dans
// un discours de banque centrale (contrairement à "hike"/"cut"/etc,
// mots anglais courants à double sens). Les garder ici les aurait
// neutralisés silencieusement puisque ce mécanisme n'était jusqu'ici
// jamais branché dans le code (voir paragraph-filter-service.js) —
// désormais branché, donc cette contradiction devait être tranchée.
// "hike", "cut", "hold", "pause", "pivot" AJOUTÉS ici, retirés de
// politiqueMonetaire — ambigus par nature (randonnée/hausse,
// couper/réduire, tenir/pause, etc.), exactement le profil visé.
// ───────────────────────────────────────────────────────────────
export const TRAP_WORDS = [
  "hike",
  "cut",
  "hold",
  "pause",
  "pivot",
  "appropriate",
  "risks",
  "gradual",
  "normalization",
  "conditions",
  "data",
  "uncertainty",
  "flexibility", // BoJ/YCC — retiré comme signal fiable (démenti Ueda, juillet 2023)
];

// ───────────────────────────────────────────────────────────────
// Correspondance texte du calendrier → catégorie précise à scraper.
// ───────────────────────────────────────────────────────────────
export const EVENT_TO_CATEGORY = [
  {
    motsCles: ["rate decision", "rate statement", "interest rate decision", "monetary policy assessment", "policy statement"],
    categorie: "statement",
  },
  { motsCles: ["minutes"], categorie: "minutes" },
  { motsCles: ["press conference"], categorie: "presseConference" },
  { motsCles: ["governor speech", "speech"], categorie: "discours" },
  { motsCles: ["monetary policy report", "monetary policy statement", "statement on monetary policy", "outlook for economic activity"], categorie: "monetaryPolicyReport" },
  { motsCles: ["beige book", "business outlook survey", "summary of opinions"], categorie: "beigeBook" },
];

/**
 * Trouve la catégorie correspondant au texte d'un événement du calendrier.
 * Retourne null si aucune catégorie ne matche (→ SKIP, rien à scraper).
 */
export function trouverCategoriePourEvenement(nomEvenement) {
  if (!nomEvenement) return null;
  const texte = nomEvenement.toLowerCase();
  const match = EVENT_TO_CATEGORY.find((entry) =>
    entry.motsCles.some((mot) => texte.includes(mot))
  );
  return match ? match.categorie : null;
}
