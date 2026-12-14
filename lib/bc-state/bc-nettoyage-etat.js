// lib/bc-state/bc-nettoyage-etat.js
//
// Retire des textes ecrits par l'IA les IDENTIFIANTS INTERNES du paquet
// (d1, d2... pour les nouveaux documents ; rs, rp, rm pour le statement,
// la conference de presse et les minutes ; [d3-s17] pour une phrase).
//
// Constat (state Fed du 12/12/2026) : l'IA ecrivait "Le discours d1 de la
// gouverneure Cook..." dans le champ affirmation. Ces identifiants n'ont de
// sens que pendant l'appel (ils servent uniquement au champ `ids` des
// preuves) ; dans l'etat ils n'informent personne, et `dernierSignal` /
// `evolution` sont relus par la synthese quotidienne (bc-contexte.js).
//
// Le nettoyage est fait par le CODE (deterministe) apres la verification
// des preuves : il ne depend pas du respect d'une consigne par le modele.
// Il ne touche jamais aux extraits de preuves (citations exactes).

const MOIS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

const ID = "(?:d\\d+|rs|rp|rm)";
const NOMS = "(?:[Dd]ocuments?|[Dd]iscours|[Tt]extes?|[Ii]nterventions?|[Dd]ocs?|[Ss]ources?)";

const CHAMPS_NON_TEXTUELS = new Set(["biais", "conviction", "cap", "devise", "banque"]);

function dateEnFrancais(valeur) {
  if (!valeur) return null;
  const d = new Date(valeur);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

const BASE_PAR_CATEGORIE = {
  statement: "le statement",
  presseConference: "la conférence de presse",
  minutes: "les minutes",
  discours: "le discours",
  monetaryPolicyReport: "le rapport de politique monétaire",
  beigeBook: "le Beige Book",
};

/** Libelle lisible d'un identifiant de document (jamais de nom de membre). */
export function libelleDocument(id, documents) {
  if (id === "rs") return "le statement";
  if (id === "rp") return "la conférence de presse";
  if (id === "rm") return "les minutes";
  const meta = documents && typeof documents.get === "function" ? documents.get(id) : null;
  const base = BASE_PAR_CATEGORIE[meta?.categorie] || "un document";
  const date = dateEnFrancais(meta?.date);
  return date && base !== "un document" ? `${base} du ${date}` : base;
}

function majusculeSiDebutDePhrase(texte, offset, libelle) {
  const avant = texte.slice(0, offset);
  const debut = offset === 0 || /[.!?]\s+$/.test(avant);
  return debut ? libelle.charAt(0).toUpperCase() + libelle.slice(1) : libelle;
}

/**
 * Retire/remplace les identifiants internes d'un texte libre.
 *   "[d3-s17]"                       -> supprime
 *   "(d1)", "(d1, d2)"               -> supprime
 *   "Le discours d1 de ..."          -> "Le discours de ..."   (nom + id : l'id tombe)
 *   "les documents d1 et d2"         -> "les documents"
 *   "d1 ne contient aucun signal"    -> "Le discours du 11 décembre 2026 ne contient..."
 */
export function nettoyerIdentifiantsInternes(texte, documents) {
  if (typeof texte !== "string" || texte.length === 0) return texte;
  let t = texte;

  // Un identifiant n'est reconnu que s'il est isole : jamais colle a une
  // lettre, un chiffre, un tiret ou une apostrophe ("rm-like", "d'analyse").
  const AVANT = "(?<![\\w'’-])";
  const APRES = "(?![\\w-])";

  // 1. identifiants de phrases (puis parentheses devenues vides : "(rs-s1)" -> "")
  t = t.replace(new RegExp(`\\s*\\[?${AVANT}${ID}-s\\d+\\b\\]?`, "g"), "");
  t = t.replace(/\s*\(\s*[,;\s]*\)/g, "");
  // 2. identifiants entre parentheses
  t = t.replace(new RegExp(`\\s*\\(\\s*${ID}(?:\\s*[,;]\\s*${ID})*\\s*\\)`, "g"), "");
  // 3. nom commun + identifiant(s) : l'identifiant tombe, le nom reste
  t = t.replace(new RegExp(`(\\b${NOMS})\\s+${ID}${APRES}(?:\\s*(?:,|et|and)\\s*${ID}${APRES})*`, "g"), "$1");
  // 4. identifiant isole : remplace par un libelle (nature + date, sans nom de membre)
  t = t.replace(new RegExp(`${AVANT}(${ID})${APRES}`, "g"), (m, id, offset, entier) =>
    majusculeSiDebutDePhrase(entier, offset, libelleDocument(id, documents))
  );

  // Texte sans identifiant : rendu INTACT (on ne touche pas a la typographie de l'IA)
  if (t === texte) return texte;
  // Sinon : seulement les espaces laisses par les suppressions
  return t.replace(/[ \t]{2,}/g, " ").replace(/\s+([,.])/g, "$1").trim();
}

/** Nettoie recursivement toutes les chaines d'un objet d'analyse IA (hors preuves). */
export function nettoyerEtatIA(analyse, documents) {
  if (typeof analyse === "string") return nettoyerIdentifiantsInternes(analyse, documents);
  if (Array.isArray(analyse)) return analyse.map((v) => nettoyerEtatIA(v, documents));
  if (analyse && typeof analyse === "object") {
    const sortie = {};
    for (const [cle, valeur] of Object.entries(analyse)) {
      sortie[cle] = CHAMPS_NON_TEXTUELS.has(cle) ? valeur : nettoyerEtatIA(valeur, documents);
    }
    return sortie;
  }
  return analyse;
}

/** Nettoie les affirmations des preuves resolues ; les extraits (citations) ne sont jamais modifies. */
export function nettoyerPreuves(preuves, documents) {
  return (preuves || []).map((p) => ({
    ...p,
    affirmation: nettoyerIdentifiantsInternes(p.affirmation, documents),
  }));
}
