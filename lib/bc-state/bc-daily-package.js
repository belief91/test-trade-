// lib/bc-state/bc-daily-package.js
//
// Construit le paquet exact a envoyer a l'IA pour la synthese
// quotidienne d'une banque : reference (complete ou synthetique selon
// l'anciennete), etat precedent, et documents nouveaux (posterieurs a
// la reference ET jamais analyses).
//
// Optimisation tokens (etape 9 de l'architecture) : si l'etat precedent
// existe deja pour la MEME referenceDate que l'actuelle, la reference
// complete n'est plus renvoyee - seule une version synthetique
// (signaux cles deja extraits par l'IA lors du premier passage,
// stockes dans bc_state.dernierSignal) est utilisee. La reference
// complete n'est renvoyee que lors du premier paquet suivant un nouveau
// statement.
//
// FIX (14/10) : un document etait "nouveau" des qu'il etait posterieur a
// la reference, meme s'il avait deja ete analyse. Constat sur 3 runs
// consecutifs : les 11 memes documents (59 176 caracteres, ~13 000
// tokens) renvoyes a l'IA a chaque execution, et un verdict "confirme"
// rendu sur des documents deja integres a l'etat. L'IA etait donc
// appelee a chaque execution, ce qui contredisait le cas "jour normal,
// pas de nouvelle analyse BC" de l'architecture.
// Desormais bc_state.documentsAnalyses memorise les hashes des documents
// deja analyses POUR LA REFERENCE COURANTE ; ils sont exclus du paquet.
// Quand la reference change (nouveau statement), la liste repart a zero
// (les documents anterieurs a la nouvelle reference sont de toute facon
// exclus par la date).
//
// FIX (minutes tardives) : voir assemblerPaquet (detection par hash des pieces jamais envoyees).
//
// FIX (preuves etablies, 14/12) : l'etat ne gardait que les preuves de la
// DERNIERE analyse. Apres un simple discours hors sujet, les preuves du
// biais (vote 12-0, inflation, dot plot...) disparaissaient du fichier.
// bc_state conserve desormais `preuvesEtablies` (preuves issues de la
// reference : statement, conference de presse, minutes) tant que la
// reference ne change pas. Un etat ecrit AVANT ce champ n'en a pas : la
// reference est alors renvoyee en entier UNE fois pour les reconstituer
// (migration automatique, sans operation manuelle).
// Le paquet porte un bloc `meta` (hashes, compteurs) destine au script
// appelant : il doit etre retire AVANT l'envoi a l'IA.

import { lireBcDocuments } from "./bc-documents.js";
import { lireBcReference } from "./bc-reference.js";
import { lireBcState } from "./bc-state.js";
import { construireContexteReference } from "./bc-contexte-reference.js";
import { changeAMigrer } from "./bc-change.js";

// A incrementer quand la regle de selection des preuvesEtablies change : la reference est alors
// renvoyee UNE fois par banque pour les recalculer.
export const VERSION_PREUVES_ETABLIES = 2;

/**
 * Construit le paquet quotidien pour une banque. Retourne null si
 * aucun document a analyser n'existe ET que la reference n'a pas
 * change - dans ce cas, pas besoin d'appeler l'IA (jour normal sans
 * nouveaute, comme prevu par l'architecture : "pas de nouvelle analyse
 * BC").
 */
export async function construireBcDailyPackage(banque, { ignorerSuivi = false } = {}) {
  const reference = await lireBcReference(banque);
  if (!reference) {
    throw new Error(`Aucune bc_reference pour ${banque} - executer construireBcReference() d'abord`);
  }

  const etatPrecedent = await lireBcState(banque);
  const documents = await lireBcDocuments(banque);

  return assemblerPaquet({ banque, reference, etatPrecedent, documents, ignorerSuivi });
}

/**
 * Assemblage PUR du paquet (aucun acces R2) : meme logique qu'avant, isolee pour etre testee.
 */
export function assemblerPaquet({ banque, reference, etatPrecedent, documents, ignorerSuivi = false }) {
  const referenceEstNouvelle =
    !etatPrecedent || etatPrecedent.referenceDateUtilisee !== reference.referenceDate;

  // Etat ecrit avant l'introduction de preuvesEtablies (ou avec l'ancienne regle de selection) : on
  // renvoie la reference en entier une fois pour reconstituer les preuves du biais.
  const preuvesAMigrer =
    Boolean(etatPrecedent) &&
    (!Array.isArray(etatPrecedent.preuvesEtablies) || etatPrecedent.versionPreuvesEtablies !== VERSION_PREUVES_ETABLIES);
  // BASE DE REFERENCE COMPLETE (ECB, BoE) : le dernier document de chaque categorie est envoye avec la
  // reference. Etat ecrit avant cette fonction (pas de contexteHashes) : reference renvoyee UNE fois pour
  // construire cette base (migration automatique, comme preuvesEtablies). Vide pour la Fed : inchange.
  const contexteTous = construireContexteReference(documents, reference, banque);
  // Un document de contexte jamais envoye (ex : compte rendu ingere apres coup, anterieur a la decision)
  // declenche aussi l'envoi : sans cela il n'atteindrait l'IA qu'au prochain communique.
  const contexteAMigrer =
    Boolean(etatPrecedent) && contexteTous.some((d) => !(etatPrecedent.contexteHashes || []).includes(d.hash));
  // FIX (26/12, pieces tardives) : une conference de presse ou des minutes ingerees apres coup, mais publiees
  // AVANT la derniere ecriture de l'etat (ex BoC : delib. du 23/12 lisibles seulement le 25), n'etaient jamais
  // envoyees : la comparaison portait sur la date de publication. On memorise desormais les hashes reellement
  // envoyes (dans documentsAnalyses, deja persiste) ; une piece absente de la liste fait renvoyer la reference.
  // Etat anterieur a ce fix : la reference est renvoyee UNE fois par banque.
  const hashesPieces = [reference.presseConference?.hash, reference.minutes?.hash].filter(Boolean);
  const pieceJamaisEnvoyee =
    Boolean(etatPrecedent) && hashesPieces.some((h) => !(etatPrecedent.documentsAnalyses || []).includes(h));
  // Banques a interventions de change (SNB) : etat ecrit sans ce volet, tout est relu une fois (bc-change.js).
  const migrationChange = changeAMigrer(banque, etatPrecedent);
  const referenceEnvoyeeEnEntier =
    referenceEstNouvelle || preuvesAMigrer || contexteAMigrer || pieceJamaisEnvoyee || migrationChange;
  const contexteDocs = referenceEnvoyeeEnEntier ? contexteTous : [];

  // Hashes deja analyses : valables uniquement pour la reference courante.
  // Etat anterieur a ce fix (champ absent) : liste vide, les documents
  // sont analyses une fois de plus, puis le suivi demarre.
  // ignorerSuivi : ré-analyse volontaire (ex: test avec un autre modèle) -
  // tous les documents posterieurs a la reference repartent vers l'IA
  const documentsAnalysesCumul = referenceEstNouvelle || ignorerSuivi || migrationChange
    ? []
    : etatPrecedent?.documentsAnalyses || [];
  const dejaAnalyses = new Set(documentsAnalysesCumul);

  const hashesReference = new Set(
    [reference.statement?.hash, reference.presseConference?.hash, reference.minutes?.hash].filter(Boolean)
  );

  const dateReference = new Date(reference.referenceDate);

  let nbDejaAnalyses = 0;
  const nouveauxDocuments = documents.filter((doc) => {
    if (hashesReference.has(doc.hash)) return false; // deja dans la reference, pas un "nouveau" document
    if (!doc.pubDate) return false;
    if (!(new Date(doc.pubDate) > dateReference)) return false;
    if (dejaAnalyses.has(doc.hash)) {
      nbDejaAnalyses++;
      return false; // deja analyse lors d'un passage precedent
    }
    return true;
  });

  const documentsAAnalyser = nouveauxDocuments;

  // Rien a analyser : meme reference qu'avant, tous les documents
  // posterieurs ont deja ete analyses
  if (!referenceEnvoyeeEnEntier && documentsAAnalyser.length === 0) {
    return null;
  }

  const paquet = {
    banque,
    referenceDateUtilisee: reference.referenceDate,
    reference: referenceEnvoyeeEnEntier
      ? {
          // Premiere analyse suivant ce statement (ou migration des preuves) : reference complete
          date: reference.referenceDate,
          statement: reference.statement.documentFinal,
          presseConference: reference.presseConference?.documentFinal || null,
          minutes: reference.minutes?.documentFinal || null,
        }
      : {
          // Analyses suivantes : version synthetique uniquement (economie
          // de tokens) - keySignals vient du dernier etat IA, pas recalcule ici
          date: reference.referenceDate,
          keySignals: etatPrecedent?.dernierSignal || null,
        },
    previousState: etatPrecedent
      ? {
          biais: etatPrecedent.biais,
          conviction: etatPrecedent.conviction,
          cap: etatPrecedent.cap,
          positionActuelle: etatPrecedent.positionActuelle,
          reactionFuture: etatPrecedent.reactionFuture,
        }
      : null,
    newDocuments: [
      // Contexte de reference (derniers documents de chaque categorie) : marques, jamais presentes comme nouveaux
      ...contexteDocs.map((doc) => ({
        categorie: doc.categorie,
        date: doc.pubDate,
        documentFinal: doc.documentFinal,
        source: doc.source,
        ...(doc.locuteur ? { locuteur: doc.locuteur } : {}),
        contexte: true,
        cycle: doc.cycle,
      })),
      ...documentsAAnalyser.map((doc) => ({
        categorie: doc.categorie,
        date: doc.pubDate,
        documentFinal: doc.documentFinal,
        source: doc.source,
        // Locuteur stocke (BCE : absent de l'URL). Absent pour la Fed : paquet inchange.
        ...(doc.locuteur ? { locuteur: doc.locuteur } : {}),
      })),
    ],
    // Bloc technique pour le script appelant - A RETIRER avant l'envoi a l'IA
    meta: {
      referenceEstNouvelle,
      referenceEnvoyeeEnEntier,
      changePrecedent: etatPrecedent
        ? { change: etatPrecedent.positionActuelle?.change || null, citations: etatPrecedent.interventionsChange || [] }
        : null,
      preuvesEtabliesPrecedentes: Array.isArray(etatPrecedent?.preuvesEtablies) ? etatPrecedent.preuvesEtablies : [],
      // les pieces de la reference envoyees comptent comme analysees (ecrites seulement si l'analyse aboutit)
      documentsAnalysesCumul: referenceEnvoyeeEnEntier
        ? [...new Set([...documentsAnalysesCumul, ...hashesPieces])]
        : documentsAnalysesCumul,
      hashesNouveauxDocuments: documentsAAnalyser.map((doc) => doc.hash),
      // Base de reference : jamais definie pour la Fed. Conservee telle quelle entre deux envois de la reference.
      ...(contexteTous.length > 0
        ? { contexteHashes: referenceEnvoyeeEnEntier ? contexteDocs.map((d) => d.hash) : etatPrecedent?.contexteHashes || [] }
        : {}),
      nbDejaAnalyses,
    },
  };

  return paquet;
}
