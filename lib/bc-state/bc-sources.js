// lib/bc-state/bc-sources.js
//
// Complete la vue affichee d'un etat BC avec ce que l'etat stocke ne porte pas :
//   - lien officiel des extraits de la reference (statement, conference, minutes)
//   - date des documents dont le libelle n'en a pas (minutes, discours, bulletin)
//   - extraits repetes dans une meme preuve retires
// Fonction pure : aucun acces R2, aucun appel IA, l'etat stocke n'est pas modifie.

import { libelleSource, dateJourFr } from "./bc-etat-texte.js";

const PIECES = [["rs", "statement"], ["rp", "presseConference"], ["rm", "minutes"]];
const A_UNE_DATE = /\b(19|20)\d{2}\b/;

export function completerSources(vue, etat, reference, documents = []) {
  if (!vue) return vue;

  // La reference ne vaut que si c'est celle sur laquelle l'etat a ete ecrit
  const memeReference = reference && reference.referenceDate === etat?.referenceDateUtilisee;
  const pieces = memeReference
    ? PIECES.map(([docId, cle]) => ({ libelle: libelleSource({ docId }, etat).libelle, piece: reference[cle] })).filter((p) => p.piece)
    : [];

  const dateParUrl = new Map();
  for (const d of documents || []) {
    if (!d.source || !d.pubDate) continue;
    // Une URL partagee par deux categories porte la meme date : la premiere suffit
    if (!dateParUrl.has(d.source)) dateParUrl.set(d.source, d.pubDate);
  }

  function completer(extrait) {
    let { libelle, url } = extrait;
    let pubDate = null;
    const piece = pieces.find((p) => p.libelle === libelle);
    if (piece) {
      if (!url && /^https?:\/\//.test(piece.piece.source || "")) url = piece.piece.source;
      pubDate = piece.piece.pubDate;
    } else if (url) {
      pubDate = dateParUrl.get(url);
    }
    const jour = dateJourFr(pubDate);
    if (jour && !A_UNE_DATE.test(libelle)) libelle = `${libelle} du ${jour}`;
    return { ...extrait, libelle, url };
  }

  const traiter = (preuves) =>
    preuves &&
    preuves.map((p) => {
      const vus = new Set();
      const extraits = [];
      for (const brut of p.extraits) {
        const e = completer(brut);
        const cle = `${e.libelle}|${e.texte}`;
        if (vus.has(cle)) continue;
        vus.add(cle);
        extraits.push(e);
      }
      return { ...p, extraits };
    });

  return { ...vue, preuvesEtablies: traiter(vue.preuvesEtablies), preuvesAnalyse: traiter(vue.preuvesAnalyse) };
}
