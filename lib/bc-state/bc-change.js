// lib/bc-state/bc-change.js
//
// INTERVENTIONS DE CHANGE : second instrument de la BNS, a cote du taux directeur.
// Constat (27/12/2026) : le communique du 10/12 (« willing to be active in the foreign exchange market »)
// parvenait a l'IA, mais le format de sortie n'avait aucun champ pour le change : l'analyse l'ignorait.
//   1. l'IA recoit une consigne dediee (prompts/bc-state-change.txt) et remplit positionActuelle.change ;
//   2. le CODE recopie les phrases exactes du communique et de la conference : elles s'affichent meme si
//      l'IA les oublie.
// Fonctions pures, sans acces R2. Les autres banques sont inchangees.

export const BANQUES_CHANGE = ["SNB"];
// A incrementer pour faire re-analyser une fois la reference des banques concernees.
export const VERSION_CHANGE = 1;

const RE_CHANGE = /foreign exchange (market|interventions?)|interven\w+ in the foreign exchange/i;
const MAX_CITATIONS = 4;

export const concerneChange = (banque) => BANQUES_CHANGE.includes(banque);

/** Etat ecrit avant cette fonction : la reference doit repartir une fois vers l'IA. */
export const changeAMigrer = (banque, etat) =>
  concerneChange(banque) && Boolean(etat) && etat.versionChange !== VERSION_CHANGE;

/** Phrases exactes du communique puis de la conference qui parlent du change, sans doublon. */
export function citationsChange(reference) {
  const citations = [];
  for (const origine of ["statement", "presseConference"]) {
    for (const texte of Array.isArray(reference?.[origine]) ? reference[origine] : []) {
      if (RE_CHANGE.test(texte) && !citations.some((c) => c.texte === texte)) citations.push({ texte, origine });
    }
  }
  return citations.slice(0, MAX_CITATIONS);
}

/**
 * Champs a ecrire dans bc_state. Sans reference complete dans le paquet (ou sans texte de l'IA),
 * les valeurs precedentes sont conservees.
 */
export function champsChange({ banque, reference, positionActuelle, precedent, referenceComplete }) {
  if (!concerneChange(banque)) return {};
  const change = positionActuelle?.change || precedent?.change || null;
  return {
    versionChange: VERSION_CHANGE,
    interventionsChange: referenceComplete ? citationsChange(reference) : precedent?.citations || [],
    ...(change ? { positionActuelle: { ...(positionActuelle || {}), change } } : {}),
  };
}

/** Ajoute le change a la vue affichee et nomme les extraits du bulletin trimestriel de la BNS. */
export function completerVue(vue, etat) {
  if (!vue || !concerneChange(etat?.banque)) return vue;
  const lignes = [...(vue.position || [])];
  if (etat.positionActuelle?.change) lignes.push({ libelle: "Interventions de change", texte: etat.positionActuelle.change });
  if (etat.interventionsChange?.length) {
    lignes.push({
      libelle: "Texte exact de la BNS sur le change",
      texte: etat.interventionsChange.map((c) => `« ${c.texte} »`).join(" "),
    });
  }
  const nommer = (preuves) =>
    preuves &&
    preuves.map((p) => ({
      ...p,
      extraits: p.extraits.map((e) =>
        e.libelle === "Document" && /\/quarterly-bulletin\//.test(e.url || "")
          ? { ...e, libelle: "Bulletin trimestriel de la BNS" }
          : e
      ),
    }));
  return { ...vue, position: lignes, preuvesEtablies: nommer(vue.preuvesEtablies), preuvesAnalyse: nommer(vue.preuvesAnalyse) };
}
