// Bloc BC de la méthode gratuite : lit database/bc/state/{banque}.json (l'état
// déjà analysé) pour les 8 banques. Aucune ré-analyse des documents.
import { lireBcState } from "./bc-state/bc-state";
import { formaterEtatBc, vueEnTexte } from "./bc-state/bc-etat-texte";
import { DEVISE_TO_BANQUE } from "./central-bank-keywords";

export async function construireBlocBC() {
  const statuts = {};
  const etats = [];

  await Promise.all(
    Object.entries(DEVISE_TO_BANQUE).map(async ([devise, banque], rang) => {
      const fichier = `database/bc/state/${banque}.json`;
      try {
        const etat = await lireBcState(banque);
        if (!etat) {
          statuts[devise] = { fichier, statut: "ABSENT" };
          return;
        }
        const vue = formaterEtatBc(etat);
        if (vue.preuvesEtablies?.length) vue.preuvesAnalyse = null;
        statuts[devise] = { fichier, statut: "OK", dateAnalyse: etat.dateAnalyse || null, misAJourLe: etat.updatedAt || null };
        etats[rang] = `ÉTAT ${devise}\n${vueEnTexte({ ...vue, banque, devise })}`;
      } catch (e) {
        console.error(`[assemblage-bc] ${fichier} :`, e.message);
        statuts[devise] = { fichier, statut: "ERREUR", detail: e.message };
      }
    })
  );

  const presents = etats.filter(Boolean);
  if (presents.length === 0) {
    return { statuts, texte: "AUCUN ÉTAT DE BANQUE CENTRALE DISPONIBLE. Réponds uniquement par ce JSON exact : {}" };
  }

  return {
    statuts,
    texte:
      `Les états ci-dessous sont des analyses DÉJÀ VALIDÉES. N'ajoute aucune donnée et ne change ni le biais ni la conviction. ` +
      `Restitue un objet JSON unique {"DEVISE": {"narratif": "3 à 4 phrases tirées uniquement de l'état", "biais": "celui de l'état", "conviction": "celle de l'état"}, ...} pour chaque état fourni.\n\n` +
      presents.join("\n\n---\n\n"),
  };
}
