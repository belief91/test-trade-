// lib/bc-state/bc-etat-texte.js
//
// Met en forme un bc_state (le JSON de database/bc/state/{banque}.json) en
// TEXTE FRANCAIS LISIBLE pour le site : verdict, position, reactions
// futures, dernier signal, evolution, preuves.
//
// Fonctions pures (aucun acces reseau/R2) : testables, partagees par la
// route de lecture et le composant. Le JSON brut n'est jamais affiche.
//
// Defensif par construction : un etat ecrit AVANT les correctifs du
// 14/12 peut contenir des identifiants internes (d1, rs...) dans ses
// textes et n'a pas de preuvesEtablies ; la mise en forme les nettoie a
// l'affichage, sans modifier ce qui est stocke dans R2. Les citations
// (extraits de preuves) ne sont jamais retouchees.

import { nettoyerIdentifiantsInternes } from "./bc-nettoyage-etat.js";

const MOIS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

/** "2026-12-12" ou "Wed, 9 Dec 2026 19:00:00 GMT" -> "12 décembre 2026" (jour UTC). */
export function dateJourFr(valeur) {
  if (!valeur) return null;
  const s = String(valeur);
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = iso ? new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]))) : new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Instant ISO -> "12 décembre 2026 à 12h36" en heure de Madagascar (UTC+3, sans heure d'ete). */
export function dateHeureMadagascarFr(valeur) {
  if (!valeur) return null;
  const d = new Date(valeur);
  if (Number.isNaN(d.getTime())) return null;
  const l = new Date(d.getTime() + 3 * 3600 * 1000);
  const hh = String(l.getUTCHours()).padStart(2, "0");
  const mm = String(l.getUTCMinutes()).padStart(2, "0");
  return `${l.getUTCDate()} ${MOIS[l.getUTCMonth()]} ${l.getUTCFullYear()} à ${hh}h${mm}`;
}

const LIBELLES_REFERENCE = {
  Fed: { statement: "Statement officiel", presse: "Conférence de presse", minutes: "Minutes du FOMC" },
  BoC: {
    statement: "Communiqué de décision de la Banque du Canada",
    presse: "Déclaration préliminaire du Gouverneur",
    minutes: "Résumé des délibérations du Conseil de direction",
  },
  RBA: {
    statement: "Communiqué de décision de la RBA",
    presse: "Conférence de presse du Gouverneur de la RBA",
    minutes: "Minutes du Conseil de politique monétaire de la RBA",
  },
  SNB: {
    statement: "Communiqué de décision de la BNS",
    presse: "Remarques préliminaires de la Direction générale (conférence de presse)",
    minutes: "Résumé des discussions de politique monétaire de la BNS",
  },
  BoJ: {
    statement: "Décision de politique monétaire de la Banque du Japon",
    presse: "Conférence de presse du Gouverneur (traduite du japonais)",
    minutes: "Minutes de la réunion de politique monétaire de la BoJ",
  },
  BoE: {
    statement: "Résumé de politique monétaire du MPC",
    presse: "Conférence de presse / interview du Gouverneur",
    minutes: "Minutes du MPC",
  },
  ECB: {
    statement: "Communiqué de décision de politique monétaire",
    presse: "Déclaration de politique monétaire et conférence de presse",
    minutes: "Compte rendu de la réunion de politique monétaire de la BCE",
  },
};

// Documents du contexte de reference hors discours (ECB, BoE) : libelle par categorie
const LIBELLES_CATEGORIE = {
  Fed: { monetaryPolicyReport: "Rapport de politique monétaire de la Fed", beigeBook: "Beige Book" },
  ECB: { monetaryPolicyReport: "Bulletin économique de la BCE", beigeBook: "Revue de stabilité financière de la BCE" },
  BoC: { monetaryPolicyReport: "Rapport sur la politique monétaire (BdC)", beigeBook: "Enquête sur les perspectives des entreprises (BdC)" },
  RBA: { monetaryPolicyReport: "Statement on Monetary Policy (RBA)", beigeBook: "Revue de stabilité financière (RBA)" },
  SNB: { monetaryPolicyReport: "Rapport sur la politique monétaire (BNS)", beigeBook: "Signaux conjoncturels de la BNS" },
  BoJ: { monetaryPolicyReport: "Outlook Report de la BoJ", beigeBook: "Summary of Opinions (BoJ)" },
  BoE: { monetaryPolicyReport: "Monetary Policy Report de la BoE", beigeBook: "Agents' summary of business conditions (BoE)" },
};

const MOIS_PAR_NOM_EN = {
  january: "janvier", february: "février", march: "mars", april: "avril", may: "mai", june: "juin",
  july: "juillet", august: "août", september: "septembre", october: "octobre", november: "novembre", december: "décembre",
};

const majuscule = (mot) => (mot ? mot.charAt(0).toUpperCase() + mot.slice(1) : mot);

function propre(texte) {
  return typeof texte === "string" ? nettoyerIdentifiantsInternes(texte).trim() : "";
}

/** Libelle lisible + lien eventuel d'un extrait de preuve. */
export function libelleSource(extrait, etat = {}) {
  const dateRef = dateJourFr(etat.referenceDateUtilisee);
  const avecDate = (base) => (dateRef ? `${base} du ${dateRef}` : base);

  const libellesRef = LIBELLES_REFERENCE[etat.banque] || LIBELLES_REFERENCE.Fed;
  if (extrait.docId === "rs") return { libelle: avecDate(libellesRef.statement), url: null };
  if (extrait.docId === "rp") return { libelle: avecDate(libellesRef.presse), url: null };
  if (extrait.docId === "rm") return { libelle: libellesRef.minutes, url: null };

  const url = typeof extrait.source === "string" && /^https?:\/\//.test(extrait.source) ? extrait.source : null;
  // Contexte de reference (derniers documents de chaque categorie, meme anciens) : libelle par categorie et date
  if (extrait.categorie && extrait.categorie !== "discours") {
    const lib = { minutes: libellesRef.minutes, presseConference: libellesRef.presse }[extrait.categorie] || LIBELLES_CATEGORIE[etat.banque]?.[extrait.categorie];
    if (lib) {
      const jour = dateJourFr(extrait.date);
      return { libelle: `${lib}${jour ? ` du ${jour}` : ""}`, url };
    }
  }
  // BCE : l'URL ne porte pas le nom (ecb.sp261209~hash) mais la date ; le nom vient du locuteur stocke
  const mBce = url ? url.match(/\/ecb\.sp(\d{2})(\d{2})(\d{2})/) : null;
  if (mBce && extrait.locuteur !== undefined) {
    const jour = dateJourFr(`20${mBce[1]}-${mBce[2]}-${mBce[3]}`);
    const nom = extrait.locuteurNom || extrait.locuteur;
    return { libelle: `Discours${nom ? ` de ${majuscule(String(nom))}` : ""}${jour ? ` — ${jour}` : ""}`, url };
  }
  // BoE : /speech/2026/december/<slug> (le nom vient du locuteur stocke, le mois de l'URL)
  const mBoe = url ? url.match(/\/speech\/(\d{4})\/([a-z]+)\//i) : null;
  if (mBoe && extrait.locuteur !== undefined && (extrait.locuteurNom || extrait.locuteur)) {
    const moisFr = MOIS_PAR_NOM_EN[mBoe[2].toLowerCase()];
    return { libelle: `Discours de ${majuscule(String(extrait.locuteurNom || extrait.locuteur))}${moisFr ? ` — ${moisFr} ${mBoe[1]}` : ""}`, url };
  }
  // RBA : /speeches/AAAA/sp-gov-AAAA-MM-JJ.html (le nom vient du locuteur stocke, la date de l'URL)
  const mRba = url ? url.match(/\/speeches\/\d{4}\/sp-[a-z]+-(\d{4}-\d{2}-\d{2})/i) : null;
  if (mRba && (extrait.locuteurNom || extrait.locuteur)) {
    const jour = dateJourFr(mRba[1]);
    return { libelle: `Discours de ${majuscule(String(extrait.locuteurNom || extrait.locuteur))}${jour ? ` — ${jour}` : ""}`, url };
  }
  // SNB : .../speeches/AAAA/ref_AAAAMMJJ_code (le nom vient du locuteur stocke)
  const mSnb = url ? url.match(/\/ref_(\d{4})(\d{2})(\d{2})_/) : null;
  if (mSnb && (extrait.locuteurNom || extrait.locuteur)) {
    const jour = dateJourFr(`${mSnb[1]}-${mSnb[2]}-${mSnb[3]}`);
    return { libelle: `Discours de ${majuscule(String(extrait.locuteurNom || extrait.locuteur))}${jour ? ` — ${jour}` : ""}`, url };
  }
  const m = url ? url.match(/\/speech\/([a-z]+)(\d{4})(\d{2})(\d{2})/i) : null;
  if (m) {
    const jour = dateJourFr(`${m[2]}-${m[3]}-${m[4]}`);
    return { libelle: `Discours de ${majuscule(m[1].toLowerCase())}${jour ? ` — ${jour}` : ""}`, url };
  }
  if (extrait.locuteur) return { libelle: `Discours de ${majuscule(String(extrait.locuteurNom || extrait.locuteur))}`, url };
  return { libelle: "Document", url };
}

function mettreEnFormePreuves(preuves, etat) {
  if (!Array.isArray(preuves) || preuves.length === 0) return null;
  return preuves
    .map((p) => ({
      affirmation: propre(p.affirmation),
      extraits: (Array.isArray(p.extraits) ? p.extraits : []).map((e) => ({
        texte: String(e.texte || ""),
        ...libelleSource(e, etat),
      })),
    }))
    .filter((p) => p.affirmation);
}

function champs(paires) {
  return paires.map(([libelle, texte]) => ({ libelle, texte: propre(texte) })).filter((c) => c.texte);
}

/**
 * Construit la vue lisible d'un bc_state. Retourne null si l'etat est vide.
 */
export function formaterEtatBc(etat) {
  if (!etat || typeof etat !== "object") return null;

  const precedent = etat.etatPrecedent
    ? {
        biais: etat.etatPrecedent.biais || null,
        conviction: etat.etatPrecedent.conviction || null,
        cap: etat.etatPrecedent.cap || null,
        date: dateJourFr(etat.etatPrecedent.dateAnalyse),
      }
    : null;

  const verif = etat.verificationPreuves || null;
  const avertissements = [];
  if (verif?.forcee) {
    avertissements.push("Cette analyse a été enregistrée sans que toutes les preuves soient vérifiées.");
  }

  return {
    banque: etat.banque || null,
    devise: etat.devise || null,
    verdict: { biais: etat.biais || null, conviction: etat.conviction || null, cap: etat.cap || null },
    precedent,
    position: champs([
      ["Taux", etat.positionActuelle?.taux],
      ["Orientation", etat.positionActuelle?.orientation],
      ["Justification", etat.positionActuelle?.justification],
    ]),
    reactions: champs([
      ["Si l'inflation reste élevée ou repart", etat.reactionFuture?.siInflation],
      ["Si l'emploi évolue", etat.reactionFuture?.siEmploi],
      ["Si la croissance évolue", etat.reactionFuture?.siCroissance],
    ]),
    dernierSignal: propre(etat.dernierSignal),
    evolution: propre(etat.evolution),
    preuvesEtablies: mettreEnFormePreuves(etat.preuvesEtablies, etat),
    preuvesAnalyse: mettreEnFormePreuves(etat.preuves, etat),
    meta: {
      dateAnalyse: dateJourFr(etat.dateAnalyse),
      misAJourLe: dateHeureMadagascarFr(etat.updatedAt),
      referenceLe: dateJourFr(etat.referenceDateUtilisee),
      modele: etat.modele || null,
      verification: verif ? { verifiees: verif.verifiees ?? null, total: verif.total ?? null, forcee: Boolean(verif.forcee) } : null,
    },
    avertissements,
  };
}

/** Meme contenu en texte brut (copier-coller, e-mail, API). */
export function vueEnTexte(vue) {
  if (!vue) return "";
  const l = [];
  const titre = [vue.banque, vue.devise ? `(${vue.devise})` : null].filter(Boolean).join(" ");
  l.push(`${titre} — état du biais de politique monétaire`);
  if (vue.meta.dateAnalyse) l.push(`Analyse du ${vue.meta.dateAnalyse}${vue.meta.misAJourLe ? ` · mise à jour le ${vue.meta.misAJourLe} (heure de Madagascar)` : ""}`);
  l.push("");
  l.push(`Biais : ${vue.verdict.biais || "—"} · Conviction : ${vue.verdict.conviction || "—"} · Cap : ${vue.verdict.cap || "—"}`);
  if (vue.precedent) {
    l.push(`Précédemment : ${[vue.precedent.biais, vue.precedent.conviction, vue.precedent.cap].filter(Boolean).join(" · ")}${vue.precedent.date ? ` (${vue.precedent.date})` : ""}`);
  }
  const bloc = (titreBloc, items) => {
    if (!items || items.length === 0) return;
    l.push("", titreBloc.toUpperCase());
    items.forEach((c) => l.push(`${c.libelle} : ${c.texte}`));
  };
  bloc("Position actuelle", vue.position);
  bloc("Réaction future", vue.reactions);
  if (vue.dernierSignal) l.push("", "DERNIER SIGNAL", vue.dernierSignal);
  if (vue.evolution) l.push("", "ÉVOLUTION DEPUIS L'ÉTAT PRÉCÉDENT", vue.evolution);
  const preuves = (titreBloc, liste) => {
    if (!liste || liste.length === 0) return;
    l.push("", titreBloc.toUpperCase());
    liste.forEach((p) => {
      l.push(`• ${p.affirmation}`);
      p.extraits.forEach((e) => l.push(`   « ${e.texte} » — ${e.libelle}`));
    });
  };
  preuves("Preuves du biais (statement et conférence de presse)", vue.preuvesEtablies);
  preuves("Preuves de la dernière analyse", vue.preuvesAnalyse);
  if (vue.meta.verification && vue.meta.verification.total != null) {
    l.push("", `Preuves vérifiées par le code : ${vue.meta.verification.verifiees}/${vue.meta.verification.total}`);
  }
  vue.avertissements.forEach((a) => l.push(`⚠ ${a}`));
  return l.join("\n");
}
