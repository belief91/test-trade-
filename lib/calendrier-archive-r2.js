// lib/calendrier-archive-r2.js
//
// Source de vérité UNIQUE pour l'historique du calendrier économique.
// Remplace la dépendance à Back4App CentralBankCalendar comme entrepôt
// historique croissant — après 4 mois d'exécution, cette table
// deviendrait ingérable. R2 devient la seule référence : un fichier,
// mis à jour par fusion/dédoublonnage, jamais recréé de zéro.
//
// Utilisé à la fois par le scraper hebdomadaire (central-bank-calendar/
// route.js) ET par le script de migration ponctuelle — logique de fusion
// centralisée ici pour ne jamais diverger entre les deux appelants.
//
// FIX CRITIQUE #4 (05/09) : ajout du suivi "déjà traités". Depuis fin
// août, la liste des "publications du jour" (calendrier-consolide.json)
// tentait de deviner "quel jour sommes-nous" à partir de l'horloge —
// fragile face aux retards récurrents de GitHub Actions (confirmé 3
// fois en une semaine : cron exécuté après minuit GMT+3 le 27/08, avec
// 2h52 de retard le 03/09, encore après minuit le 04/09). Chaque
// correctif successif sur la logique de date n'a fait que déplacer le
// problème.
//
// Nouvelle approche : au lieu de deviner la date, on se souvient de
// quels événements (devise+evenement+date) ont déjà été inclus dans une
// "publication du jour" précédente. Un événement n'est retenu qu'une
// seule fois, la première fois qu'il a une valeur publiée — peu importe
// à quelle heure ou quel jour calendaire le script tourne. Élimine
// totalement la dépendance à l'horloge pour cette décision.

import { lireJSONDepuisR2, ecrireJSONDansR2, listerObjetsR2 } from "./r2-client.js";
import { parserCalendrierFF, seulementLesTrous } from "./calendrier-ff-parser.js";

export const CLE_ARCHIVE_CALENDRIER = "database/calendrier-bc/archive-consolide.json";
export const CLE_EVENEMENTS_DEJA_TRAITES = "database/calendrier-bc/deja-traites.json";
const JOURS_RETENTION_DEJA_TRAITES = 60; // aligné sur la plus grande fenetre_historique_jours utilisée ailleurs

const DOSSIER_SAUVEGARDES = "database/calendrier-bc/sauvegardes/";

// Réparation quand un export ForexFactory ({ metadata, evenements }) a remplacé
// l'archive : on garde ce fichier à part, on repart de la dernière sauvegarde
// saine et on n'ajoute que les jours qui lui manquent. Rien n'est supprimé.
async function restaurerArchive(remplacant) {
  const cles = (await listerObjetsR2(`${DOSSIER_SAUVEGARDES}archive-`)).sort().reverse();
  let base = null;
  let source = null;
  for (const cle of cles.slice(0, 5)) {
    const contenu = await lireJSONDepuisR2(cle);
    if (Array.isArray(contenu.data) && contenu.data.length) { base = contenu.data; source = cle; break; }
  }
  if (!base) throw new Error("Archive calendrier remplacée et aucune sauvegarde saine : réparation manuelle nécessaire");

  const lus = parserCalendrierFF(JSON.stringify(remplacant)).evenements;
  const trous = seulementLesTrous(base, lus);
  const { data } = fusionnerEvenements(base, trous);
  const copie = `${DOSSIER_SAUVEGARDES}remplacee-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  await ecrireJSONDansR2(copie, remplacant);
  await ecrireJSONDansR2(CLE_ARCHIVE_CALENDRIER, { updatedAt: new Date().toISOString(), count: data.length, data });
  console.warn(`[calendrier] archive restaurée depuis ${source} : ${base.length} événements + ${trous.length} repris du fichier remplaçant (conservé dans ${copie})`);
  return data;
}

/**
 * Lit l'archive R2. Retourne [] UNIQUEMENT si le fichier n'existe pas.
 * Toute autre erreur est propagée : un [] sur erreur réseau ferait écraser
 * tout l'historique à la fusion suivante.
 */
export async function lireArchiveCalendrier() {
  try {
    const contenu = await lireJSONDepuisR2(CLE_ARCHIVE_CALENDRIER);
    if (!Array.isArray(contenu.data)) {
      if (Array.isArray(contenu.evenements)) return await restaurerArchive(contenu);
      throw new Error("Archive calendrier illisible : champ data absent");
    }
    return contenu.data;
  } catch (error) {
    if (error?.name === "NoSuchKey") return [];
    throw error;
  }
}

/** Fusion pure : dédoublonnage (devise+evenement+date), une valeur vide n'écrase jamais une valeur publiée. */
export function fusionnerEvenements(existants, nouveaux) {
  const parCle = new Map(existants.map((e) => [cleEvenement(e), e]));
  let ajoutes = 0;
  let misAJour = 0;

  for (const e of nouveaux) {
    const cle = cleEvenement(e);
    const ancien = parCle.get(cle);
    if (!ancien) {
      parCle.set(cle, e);
      ajoutes++;
      continue;
    }
    const fusion = { ...ancien };
    for (const [champ, valeur] of Object.entries(e)) {
      if (valeur !== "" && valeur != null && !(champ === "impact" && valeur === "Non vérifié")) fusion[champ] = valeur;
    }
    if (JSON.stringify(fusion) !== JSON.stringify(ancien)) misAJour++;
    parCle.set(cle, fusion);
  }

  const data = Array.from(parCle.values()).sort((a, b) => new Date(a.date) - new Date(b.date));
  return { data, ajoutes, misAJour };
}

/** Sauvegarde l'archive actuelle puis écrit le résultat fusionné sur R2. */
export async function fusionnerDansArchiveCalendrier(nouveauxEvenements) {
  const existants = await lireArchiveCalendrier();
  const { data, ajoutes, misAJour } = fusionnerEvenements(existants, nouveauxEvenements);

  let sauvegarde = null;
  if (existants.length > 0) {
    sauvegarde = `database/calendrier-bc/sauvegardes/archive-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    await ecrireJSONDansR2(sauvegarde, { count: existants.length, data: existants });
  }

  await ecrireJSONDansR2(CLE_ARCHIVE_CALENDRIER, {
    updatedAt: new Date().toISOString(),
    count: data.length,
    data,
  });

  return { count: data.length, ajoutes, misAJour, sauvegarde };
}

export function cleEvenement(e) {
  return `${e.devise}|${e.evenement}|${e.date}`;
}

/**
 * FIX CRITIQUE #4 (05/09) — lit l'ensemble des clés d'événements déjà
 * traités (déjà inclus dans une "publication du jour" lors d'un run
 * précédent, peu importe quel jour calendaire). Retourne un Set vide si
 * le fichier n'existe pas encore.
 */
export async function lireEvenementsDejaTraites() {
  try {
    const contenu = await lireJSONDepuisR2(CLE_EVENEMENTS_DEJA_TRAITES);
    return new Set(contenu.cles || []);
  } catch {
    return new Set();
  }
}

/**
 * FIX CRITIQUE #4 (05/09) — ajoute de nouvelles clés d'événements à la
 * liste des déjà-traités, et purge celles plus vieilles que
 * JOURS_RETENTION_DEJA_TRAITES pour ne pas grossir indéfiniment.
 * La purge se fait sur la date encodée dans chaque clé (3e segment
 * après split sur "|").
 */
export async function enregistrerEvenementsTraites(nouvellesCles) {
  if (nouvellesCles.length === 0) return;

  let existantes = [];
  try {
    const contenu = await lireJSONDepuisR2(CLE_EVENEMENTS_DEJA_TRAITES);
    existantes = contenu.cles || [];
  } catch {
    existantes = [];
  }

  const toutes = new Set([...existantes, ...nouvellesCles]);

  const bornDate = new Date(Date.now() - JOURS_RETENTION_DEJA_TRAITES * 24 * 60 * 60 * 1000);
  const purgees = [...toutes].filter((cle) => {
    const parties = cle.split("|");
    const dateStr = parties[parties.length - 1];
    const d = new Date(dateStr);
    return isNaN(d.getTime()) || d >= bornDate; // garde si date illisible, par prudence
  });

  await ecrireJSONDansR2(CLE_EVENEMENTS_DEJA_TRAITES, {
    updatedAt: new Date().toISOString(),
    count: purgees.length,
    cles: purgees,
  });
}
