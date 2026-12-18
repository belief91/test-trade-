// lib/bc-state/bc-tentatives.js
//
// PLAFOND DE TENTATIVES de l'analyse IA (garde-fou de cout).
//
// Probleme : quand une analyse echoue (preuves rejetees, reponse tronquee...),
// aucun document n'est marque "analyse" ; le cron (4 passages par jour)
// reconstruit donc le MEME paquet et rappelle l'IA a chaque passage, sans fin,
// et sans alerte (un echec de verification renvoie HTTP 200).
//
// Regle : pour un meme paquet (meme reference, memes documents), apres
// MAX_TENTATIVES echecs, l'IA n'est plus appelee ; une seule nouvelle tentative
// est autorisee par periode de 24 h (le modele n'est pas deterministe : un
// nouvel essai peut reussir, et on ne reste jamais bloque definitivement).
// Un paquet different (nouveau document, nouveau statement) repart a zero.
//
// Le compteur vit dans database/bc/tentatives/{banque}.json. Il est aussi lu
// par la page Banque Centrale pour afficher qu'une analyse est en echec : le
// dernier etat valide reste affiche, mais l'echec n'est plus silencieux.

import { createHash } from "crypto";
import { lireJSONDepuisR2, ecrireJSONDansR2 } from "../r2-client.js";
import { estCleAbsente } from "./bc-chemins.js";

export const MAX_TENTATIVES = 2;
export const DELAI_REESSAI_MS = 24 * 3600 * 1000;

export const cleBcTentatives = (banque) => `database/bc/tentatives/${banque}.json`;

/** Empreinte du paquet : meme reference + memes documents a analyser = meme signature. */
export function signaturePaquet(paquet, meta) {
  const contenu = JSON.stringify({
    reference: paquet.referenceDateUtilisee,
    referenceEnEntier: Boolean(meta.referenceEnvoyeeEnEntier),
    documents: [...meta.hashesNouveauxDocuments].sort(),
  });
  return createHash("sha256").update(contenu).digest("hex");
}

/**
 * Decide si une nouvelle tentative d'analyse est autorisee.
 * @returns {{autorise: boolean, prochainEssaiLe?: string}}
 */
export function evaluerPlafond(enregistrement, signature, maintenant = new Date()) {
  if (!enregistrement || enregistrement.signature !== signature) return { autorise: true };
  if ((enregistrement.tentatives || 0) < MAX_TENTATIVES) return { autorise: true };

  const dernier = Date.parse(enregistrement.dernierEssai);
  if (Number.isNaN(dernier)) return { autorise: true }; // enregistrement illisible : on ne bloque pas
  const prochain = dernier + DELAI_REESSAI_MS;
  if (maintenant.getTime() >= prochain) return { autorise: true };
  return { autorise: false, prochainEssaiLe: new Date(prochain).toISOString() };
}

export async function lireTentatives(banque) {
  try {
    return await lireJSONDepuisR2(cleBcTentatives(banque));
  } catch (err) {
    if (estCleAbsente(err)) return null;
    throw err; // jamais de faux "aucun echec" sur une panne R2 : on ne risque pas de repayer l'IA
  }
}

/** Echec d'une analyse : incremente le compteur du meme paquet, sinon repart a 1. Ne leve jamais. */
export async function enregistrerEchec(banque, precedent, signature, statut, detail, maintenant = new Date()) {
  try {
    const memePaquet = precedent && precedent.signature === signature;
    await ecrireJSONDansR2(cleBcTentatives(banque), {
      banque,
      signature,
      tentatives: memePaquet ? (precedent.tentatives || 0) + 1 : 1,
      dernierEssai: maintenant.toISOString(),
      dernierStatut: statut,
      detail: typeof detail === "string" ? detail.slice(0, 300) : null,
    });
  } catch (err) {
    console.error(`[bc-tentatives] ${banque} : compteur non enregistre :`, err.message);
  }
}

/** Analyse reussie : remet le compteur a zero (seulement s'il y avait des echecs). Ne leve jamais. */
export async function enregistrerSucces(banque, precedent, maintenant = new Date()) {
  if (!precedent || !precedent.signature || !(precedent.tentatives > 0)) return;
  try {
    await ecrireJSONDansR2(cleBcTentatives(banque), {
      banque,
      signature: null,
      tentatives: 0,
      dernierEssai: precedent.dernierEssai || null,
      dernierStatut: "OK",
      resoluLe: maintenant.toISOString(),
      detail: null,
    });
  } catch (err) {
    console.error(`[bc-tentatives] ${banque} : remise a zero non enregistree :`, err.message);
  }
}

/** Resume d'un echec EN COURS (null s'il n'y en a pas) - pour l'affichage. */
export function echecEnCours(enregistrement) {
  if (!enregistrement || !enregistrement.signature || !(enregistrement.tentatives > 0)) return null;
  return {
    tentatives: enregistrement.tentatives,
    dernierEssai: enregistrement.dernierEssai || null,
    dernierStatut: enregistrement.dernierStatut || null,
  };
}
