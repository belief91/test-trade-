// lib/bc-state/bc-contexte-reference.js
//
// BASE DE REFERENCE COMPLETE : le dernier document de CHAQUE categorie, meme ancien.
//
// Constat (21/12/2026) : bc_reference ne retient presse/minutes que s'ils sont du cycle de la
// derniere decision (pubDate >= statement). Les derniers comptes rendus de la BCE (reunion precedente),
// les discours anterieurs a la decision, le bulletin economique ou la revue de stabilite financiere
// n'entraient donc jamais dans l'analyse : « on attend la prochaine publication ». Desormais, pour les
// banques de BANQUES_BASE_COMPLETE, ces documents forment le CONTEXTE DE REFERENCE envoye a l'IA avec la
// reference. Un contexte n'est jamais presente comme un signal posterieur a la decision (cycle: "precedent").
//
// La Fed n'est PAS dans la liste : sa reference reste strictement identique (extension apres validation :
// ajouter "Fed" ci-dessous). Fonction pure, sans acces R2.

export const BANQUES_BASE_COMPLETE = ["ECB", "BoE", "BoC", "BoJ", "RBA", "SNB"];

export const NB_DISCOURS_CONTEXTE = 5;
export const PLAFOND_PHRASES_CONTEXTE = 40; // par document : une revue de 100 pages ne doit pas saturer le paquet

const CATEGORIES_UN_SEUL = ["minutes", "presseConference", "monetaryPolicyReport", "beigeBook"];
const ORDRE = ["minutes", "presseConference", "monetaryPolicyReport", "beigeBook", "discours"];

const horodatage = (d) => {
  const t = new Date(d.pubDate).getTime();
  return Number.isNaN(t) ? 0 : t;
};

// Une meme publication peut exister deux fois (ancienne URL en "ecb.europa.eu//press", nouvelle avec
// un seul "/") : seule la version vue le plus recemment sert de contexte (constat du 23/12/2026 : le
// Bulletin et la FSR envoyes a l'IA etaient les anciennes copies, plus relues depuis le 23/11).
export function versionsLesPlusRecentes(documents) {
  const parCle = new Map();
  for (const d of documents || []) {
    const cle = d.source ? `${d.categorie}|${d.source.replace(/([^:])\/{2,}/g, "$1/")}` : d.hash;
    const garde = parCle.get(cle);
    if (!garde || String(d.lastSeenAt || "") > String(garde.lastSeenAt || "")) parCle.set(cle, d);
  }
  return [...parCle.values()];
}

/**
 * @param {object[]} documents  bc_documents de la banque
 * @param {object} reference    bc_reference (statement / presseConference / minutes du cycle)
 * @param {string} banque
 * @returns {object[]} [{ categorie, hash, pubDate, source, locuteur?, cycle, documentFinal }]
 */
export function construireContexteReference(tousDocuments, reference, banque) {
  if (!BANQUES_BASE_COMPLETE.includes(banque) || !reference?.referenceDate) return [];
  const documents = versionsLesPlusRecentes(tousDocuments);
  const ancrage = new Date(reference.referenceDate).getTime();
  const hashesReference = new Set(
    [reference.statement?.hash, reference.presseConference?.hash, reference.minutes?.hash].filter(Boolean)
  );

  // Seuls les documents anterieurs ou contemporains de la decision : les plus recents passent par
  // newDocuments (deja le cas) ; ici, la base sur laquelle ils se comparent.
  const candidats = (documents || []).filter(
    (d) => d.pubDate && horodatage(d) <= ancrage && Array.isArray(d.documentFinal) && d.documentFinal.length > 0
  );
  const plusRecentsDabord = (liste) => [...liste].sort((a, b) => horodatage(b) - horodatage(a));

  const retenus = [];
  // Une categorie a un seul document de contexte : son DERNIER document connu, toutes dates confondues.
  // - deja dans la reference (statement, presse ou minutes du cycle) : rien a ajouter ;
  // - posterieur a la decision : il passe par newDocuments (ou est deja analyse) : rien a ajouter ;
  // - sinon (reunion precedente, publication periodique) : c'est le contexte.
  const avecDate = (documents || []).filter((d) => d.pubDate && Array.isArray(d.documentFinal) && d.documentFinal.length > 0);
  for (const categorie of CATEGORIES_UN_SEUL) {
    const dernier = plusRecentsDabord(avecDate.filter((d) => d.categorie === categorie))[0];
    if (!dernier || hashesReference.has(dernier.hash) || horodatage(dernier) > ancrage) continue;
    retenus.push(dernier);
  }
  retenus.push(...plusRecentsDabord(candidats.filter((d) => d.categorie === "discours")).slice(0, NB_DISCOURS_CONTEXTE));

  return retenus
    .sort((a, b) => ORDRE.indexOf(a.categorie) - ORDRE.indexOf(b.categorie) || horodatage(b) - horodatage(a))
    .map((d) => ({
      categorie: d.categorie,
      hash: d.hash,
      pubDate: d.pubDate,
      source: d.source || null,
      ...(d.locuteur ? { locuteur: d.locuteur } : {}),
      cycle: horodatage(d) < ancrage ? "precedent" : "actuel",
      documentFinal: d.documentFinal.slice(0, PLAFOND_PHRASES_CONTEXTE),
    }));
}

/**
 * Couverture par categorie : le dernier document connu de chacune des 6 categories, ou rien.
 * Rend visible une categorie vide au lieu de l'expliquer apres coup.
 */
export const CATEGORIES_BC = ["statement", "minutes", "presseConference", "discours", "monetaryPolicyReport", "beigeBook"];

export function construireCouverture(documents, entreesDuPassage = []) {
  const parCategorie = {};
  for (const categorie of CATEGORIES_BC) {
    const docs = (documents || []).filter((d) => d.categorie === categorie && d.pubDate);
    const dernier = [...docs].sort((a, b) => horodatage(b) - horodatage(a))[0] || null;
    const dernierPassage = [...entreesDuPassage].reverse().find((e) => e.categorie === categorie) || null;
    parCategorie[categorie] = {
      documents: docs.length,
      dernier: dernier
        ? { pubDate: dernier.pubDate, source: dernier.source || null, phrases: dernier.documentFinal?.length ?? 0, ...(dernier.locuteur ? { locuteur: dernier.locuteur } : {}) }
        : null,
      dernierPassage: dernierPassage ? { status: dernierPassage.status, ...(dernierPassage.messageErreur ? { erreur: dernierPassage.messageErreur } : {}) } : null,
    };
  }
  const manquantes = CATEGORIES_BC.filter((c) => !parCategorie[c].dernier);
  return { categories: parCategorie, manquantes, complete: manquantes.length === 0 };
}
