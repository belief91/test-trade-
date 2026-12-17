// lib/paragraph-filter-service.js
// Filtre le texte scrapé PHRASE PAR PHRASE (pas paragraphe entier).
//
// FIX (test Fed, 20/09) : la règle B.9 des mots pièges était documentée
// mais jamais branchée — TRAP_WORDS n'était ni importé ni utilisé.
// Confirmé en conditions réelles : "hike" (classé mot fort à tort)
// faisait passer 3 phrases hors-sujet dans un discours Fed ("hikes on
// the trails around Jackson Hole"). Désormais : TRAP_WORDS est retiré
// de la liste de déclenchement, quelle que soit la catégorie où il
// apparaîtrait par erreur — défense en profondeur, pas seulement un
// tri à la source dans central-bank-keywords.js.
//
// FIX (25/09) : import de "./central-bank-keywords" -> "./central-bank-keywords.js".
// Sans extension, Next.js resout correctement (bundler tolerant), mais
// un script Node autonome (node scripts/test-filtre-trap-words.js)
// echoue avec ERR_MODULE_NOT_FOUND - meme piege deja rencontre plusieurs
// fois cette session sur d'autres fichiers (r2-client.js, back4app-server.js).
//
// FIX (15/12) - MOTS-CLES TROUVES AU MILIEU D'UN AUTRE MOT : le test etait
// texte.includes(mot). Les mots-cles courts "app" (APP de la BCE) et "sep"
// (Summary of Economic Projections) se declenchaient sur "approved",
// "appropriate", "applicants", "approach", "September", "separate"...
// Mesure sur les donnees reelles : 241 phrases sur 1 792 (13,4 %) n'etaient
// retenues QUE pour cette raison (listes de presents, dates de reunion,
// mentions de vote). Desormais : un mot-cle court (4 lettres ou moins) doit
// etre un mot entier ; un mot-cle plus long ne peut plus commencer au milieu
// d'un autre mot ("reserves" ne se declenche plus sur "preserves", "easing"
// plus sur "increasingly"), mais garde ses variantes (pluriels, "-ing").
//
// FIX (15/12) - SIGNAUX DE POLITIQUE MONETAIRE PERDUS : "raising rates",
// "holding rates steady", "a rate cut", "risks tilted to the downside" ne
// contenaient aucun mot-cle (et "cut", "hold", "hike", "risks" sont des mots
// pieges volontairement exclus) : ces phrases, qui portent precisement la
// derive de ton d'un decideur, etaient perdues. Les mots pieges restent
// exclus ; en revanche une phrase est retenue quand un verbe d'action sur les
// taux et le mot "rate(s)" y figurent ENSEMBLE, ou quand un risque est
// qualifie de haussier/baissier. Voir REGLES_SIGNAL_POLITIQUE. Les mots-cles
// ajoutes (basis point, wage, payroll...) sont dans
// central-bank-keywords-complement.js.

import { MONETARY_KEYWORDS, BANK_SPECIFIC_KEYWORDS, TRAP_WORDS } from "./central-bank-keywords.js";
import { MOTS_CLES_COMPLEMENTAIRES } from "./central-bank-keywords-complement.js";

const PHRASES_INTERDITES = [
  "the descriptions of economic and financial conditions contained in these minutes are based solely on",
  "these minutes were approved",
  "voting for this action",
  "voting against this action",
  "committee members' views and the committee's decisions are based on",
];

// Verbes d'action sur la politique de taux (formes conjuguees comprises).
// "cut", "hold", "hike" ne declenchent JAMAIS seuls (mots pieges) : ils ne
// comptent ici que lorsque "rate(s)" figure dans la meme phrase.
const VERBES_TAUX =
  "(?:rais(?:e|es|ed|ing)|lower(?:s|ed|ing)?|cut(?:s|ting)?|reduc(?:e|es|ed|ing)|increas(?:e|es|ed|ing)|" +
  "hik(?:e|es|ed|ing)|hold(?:s|ing)?|held|keep(?:s|ing)?|kept|maintain(?:s|ed|ing)?|eas(?:e|es|ed|ing)|" +
  "tighten(?:s|ed|ing)?|leav(?:e|es|ing)|paus(?:e|es|ed|ing))";

const REGLES_SIGNAL_POLITIQUE = [
  // "raising rates", "holding rates steady", "keep rates higher for longer"
  new RegExp(`(?<![a-z0-9])${VERBES_TAUX}(?![a-z0-9])[^.;]{0,50}(?<![a-z0-9])rates?(?![a-z0-9])`),
  // "rates were left unchanged", "rates remain steady"
  new RegExp(`(?<![a-z0-9])rates?(?![a-z0-9])[^.;]{0,40}(?<![a-z0-9])(?:${VERBES_TAUX}|unchanged|steady|on hold)(?![a-z0-9])`),
  // "a rate cut", "rate hikes", "rate increase", "rate decision"
  /(?<![a-z0-9])rate (?:cuts?|hikes?|increases?|decreases?|reductions?|decisions?|moves?|changes?|adjustments?)(?![a-z0-9])/,
  // "risks tilted to the downside", "downside risks", "upside risk"
  /(?<![a-z0-9])risks?(?![a-z0-9])[^.;]{0,60}(?<![a-z0-9])(?:downside|upside|tilted|skewed)(?![a-z0-9])/,
  /(?<![a-z0-9])(?:downside|upside)(?![a-z0-9])[^.;]{0,40}(?<![a-z0-9])risks?(?![a-z0-9])/,
  // "policy firming" : "firming" n'est plus capte dans "confirming"
  /(?<![a-z0-9])(?:firming|policy (?:adjustment|accommodation|restraint))(?![a-z0-9])/,
  // "tighter policy", "more restrictive stance"
  /(?<![a-z0-9])(?:tighter|looser|more restrictive|less restrictive|more accommodative) (?:monetary )?(?:policy|stance)/,
  // "stance of our policies", "policy appropriately calibrated"
  /stance of (?:our |monetary )?polic(?:y|ies)|(?<![a-z0-9])polic(?:y|ies)[^.;]{0,20}calibrated/,
  // "They hiked twice this year" : "hike" reste un mot piege (randonnees a Jackson Hole) ;
  // il ne compte que s'il est accompagne d'un contexte de decision
  /(?<![a-z0-9])hik(?:e|es|ed|ing)(?![a-z0-9])[^.;]{0,50}(?:twice|again|another|further|next meeting|last meeting|in a row|basis point|percentage point|percent|policy|committee|(?<![a-z])fed(?![a-z])|ecb|central bank)/,
  // "credit remained broadly available", "tight for new applicants", "easier lending"
  /(?<![a-z0-9])credit(?![a-z0-9])[^.;]{0,50}(?<![a-z0-9])(?:availab[a-z]*|tight[a-z]*|constrained|easier|tighter)(?![a-z0-9])/,
];

const echapper = (mot) => mot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Un mot-cle court (4 lettres ou moins, ex: app, sep, qe, cpi) doit etre un
 * mot ENTIER ; un mot-cle plus long ne peut pas commencer au milieu d'un mot.
 */
function motifMotCle(mot) {
  const m = echapper(mot.toLowerCase());
  if (/^[a-z]{1,4}$/.test(mot)) return new RegExp(`(?<![a-z0-9])${m}(?![a-z0-9])`);
  return new RegExp(`(?<![a-z0-9])${m}`);
}

const cacheMotifs = new Map();

/**
 * Construit la liste des mots-clés de déclenchement pour une banque,
 * en excluant systématiquement tout mot présent dans TRAP_WORDS — même
 * s'il apparaît par erreur dans une catégorie forte (MONETARY_KEYWORDS
 * ou BANK_SPECIFIC_KEYWORDS). Un mot piège ne déclenche jamais
 * l'inclusion d'une phrase à lui seul (règle B.9) ; si la phrase
 * contient par ailleurs un vrai mot fort, elle passe grâce à ce
 * mot fort, indépendamment du mot piège.
 */
function construireMotifsSignal(banqueCentrale) {
  if (cacheMotifs.has(banqueCentrale)) return cacheMotifs.get(banqueCentrale);

  const motsPieges = new Set(TRAP_WORDS.map((m) => m.toLowerCase()));

  const motsCategories1a7 = [...Object.values(MONETARY_KEYWORDS).flat(), ...MOTS_CLES_COMPLEMENTAIRES]
    .filter((mot) => !motsPieges.has(mot.toLowerCase()));

  const motsSpecifiquesBanque = (BANK_SPECIFIC_KEYWORDS[banqueCentrale] || [])
    .filter((mot) => !motsPieges.has(mot.toLowerCase()));

  const motifs = [...motsCategories1a7, ...motsSpecifiquesBanque].map(motifMotCle);
  cacheMotifs.set(banqueCentrale, motifs);
  return motifs;
}

function decouperEnPhrases(texteBrut) {
  const texteNettoye = texteBrut.replace(/\s+/g, " ").trim();
  // FIX (18/10) : l'ancien decoupage (match(/[^.!?]+[.!?]+(\s+|$)/g)) ne
  // franchissait jamais un point colle a un chiffre : "Bank Rate at 4.25%."
  // devenait le fragment "25%." (sans mot-cle, donc rejete) et la phrase de
  // decision disparaissait pour toute banque qui ecrit ses taux avec des
  // decimales (BoE, ECB, RBA, BoC, RBNZ, BoJ). On coupe desormais sur
  // [.!?] suivi d'un espace PUIS d'une majuscule, d'un chiffre ou d'un
  // guillemet/parenthese : jamais au milieu d'un nombre.
  return texteNettoye
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"\u201C(\[])/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

function contientSignal(phrase, motifs) {
  const texte = phrase.toLowerCase();
  return motifs.some((re) => re.test(texte)) || REGLES_SIGNAL_POLITIQUE.some((re) => re.test(texte));
}

function estPhraseInterdite(phrase) {
  const texte = phrase.toLowerCase();
  return PHRASES_INTERDITES.some((fragment) => texte.includes(fragment));
}

export function filtrerParagraphes(texteScrape, banqueCentrale) {
  const motifs = construireMotifsSignal(banqueCentrale);
  const phrases = decouperEnPhrases(texteScrape);

  const phrasesRetenues = phrases.filter(
    (p) => contientSignal(p, motifs) && !estPhraseInterdite(p)
  );

  return phrasesRetenues;
}
