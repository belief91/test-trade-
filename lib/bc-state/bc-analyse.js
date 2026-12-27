// lib/bc-state/bc-analyse.js
//
// Orchestration UNIQUE de l'analyse IA d'une banque centrale :
//
//   bc_daily_package -> numerotation des phrases -> appel IA ->
//   verification des preuves -> bc_state
//
// Utilisee a la fois par le script manuel (scripts/test-bc-state-fed.js)
// et par la route automatique (app/api/cron/bc-state/route.js) : la
// logique ne vit qu'ici, jamais dupliquee entre les deux appelants.
//
// L'etat ecrit alimente la synthese de production via
// lib/bc-state/bc-contexte.js (lecture seule de bc_state). Le prompt de
// production (prompts/bc.txt) n'est pas modifie ici.
//
// Historique des fix (repris du script de test) :
// - reponse IA vide masquee par un repli silencieux -> echec bruyant
// - reponse tronquee (tokens de raisonnement comptes dans la sortie) ->
//   maxOutputTokens 12000 + detection de finishReason === "length"
// - preuves par IDENTIFIANTS (lib/bc-state/bc-preuves.js) au lieu de
//   citations a recopier
// - suivi des documents analyses : les hashes ne sont enregistres que si
//   TOUTES les preuves sont verifiees ; un etat force (forcer) ne marque
//   aucun document comme analyse, ils seront revus au passage suivant
//
// - preuves ETABLIES (14/12) : les preuves issues de la reference sont
//   conservees dans bc_state (preuvesEtablies) tant que la reference ne
//   change pas ; `preuves` reste celles de la derniere analyse
// - identifiants internes (d1, rs...) retires des textes par le code
//   (bc-nettoyage-etat.js), jamais des citations
//
// - PLAFOND de tentatives (17/12, bc-tentatives.js) : un paquet qui echoue deux
//   fois n'est plus renvoye a l'IA a chaque passage du cron (4 par jour) ; une
//   seule nouvelle tentative par 24 h, et un nouveau document relance
//   normalement. Evite qu'une analyse en echec consomme l'IA sans fin.
//
// Retourne un objet {statut, ...} pour les cas metier (RIEN_A_ANALYSER,
// ECHEC_VERIFICATION, SUSPENDU_ECHECS_REPETES, OK, ECRIT_NON_VERIFIE). Les erreurs techniques
// (API, JSON invalide, reponse vide/tronquee) levent une exception.

import fs from "fs";
import path from "path";
import { generateText } from "ai";
import { DEVISE_TO_BANQUE } from "../central-bank-keywords.js";
import { construireBcDailyPackage, VERSION_PREUVES_ETABLIES } from "./bc-daily-package.js";
import { mettreAJourBcState } from "./bc-state.js";
import { numeroterPaquet, verifierPreuves } from "./bc-preuves.js";
import { nettoyerEtatIA, nettoyerPreuves } from "./bc-nettoyage-etat.js";
import { concerneChange, champsChange } from "./bc-change.js";
import { signaturePaquet, evaluerPlafond, lireTentatives, enregistrerEchec, enregistrerSucces } from "./bc-tentatives.js";

const DOCS_REFERENCE = new Set(["rs", "rp", "rm"]);

export function selectionnerPreuvesEtablies(preuves) {
  return (preuves || [])
    .map((p) => ({ ...p, extraits: (p.extraits || []).filter((e) => DOCS_REFERENCE.has(e.docId)) }))
    .filter((p) => p.extraits.length > 0);
}

export const MODELE_TEST_PAR_DEFAUT = "stepfun/step-3.7-flash";
const FICHIER_PROMPT = "bc-state.txt";
// Ajoute au prompt UNIQUEMENT quand le paquet contient un contexte de reference (ECB, BoE) : la Fed garde son prompt tel quel
const FICHIER_PROMPT_CONTEXTE = "bc-state-contexte.txt";
// Ajoute pour les banques qui interviennent aussi sur le marche des changes (SNB)
const FICHIER_PROMPT_CHANGE = "bc-state-change.txt";
const CHAMPS_OBLIGATOIRES = ["biais", "conviction", "cap", "dernierSignal", "evolution"];

function deviseDeLaBanque(banque) {
  const entree = Object.entries(DEVISE_TO_BANQUE).find(([, b]) => b === banque);
  return entree ? entree[0] : null;
}

/**
 * @param {string} banque - ex: "Fed"
 * @param {object} [options]
 * @param {string} [options.modele] - identifiant AI Gateway
 * @param {boolean} [options.forcer] - ecrire bc_state meme si une preuve echoue
 * @param {boolean} [options.refaire] - ignorer le suivi des documents deja analyses
 *   (re-analyse volontaire, ex: tester un autre modele sur les memes documents)
 * @param {(msg: string) => void} [options.log]
 * @param {number} [options.maxOutputTokens]
 * @param {boolean} [options.ignorerPlafond] - rappeler l'IA meme si le plafond de tentatives est atteint
 * @param {() => Date} [options.maintenant] - horloge (tests)
 */
export async function analyserBc(banque, options = {}) {
  const {
    modele = MODELE_TEST_PAR_DEFAUT,
    forcer = false,
    refaire = false,
    log = () => {},
    maxOutputTokens = 12000,
    ignorerPlafond = false,
    maintenant = () => new Date(),
  } = options;

  log("=== Etape 1 : assemblage du paquet ===");
  const paquetComplet = await construireBcDailyPackage(banque, { ignorerSuivi: refaire });

  if (!paquetComplet) {
    return { statut: "RIEN_A_ANALYSER" };
  }

  // Le bloc meta est technique : il ne part jamais vers l'IA
  const { meta, ...paquet } = paquetComplet;
  const { paquetNumerote, index, documents } = numeroterPaquet(paquet);

  log(`Reference date : ${paquet.referenceDateUtilisee}`);
  log(`Reference nouvelle : ${meta.referenceEstNouvelle ? "oui" : "non"}`);
  log(`Reference envoyee en entier : ${meta.referenceEnvoyeeEnEntier ? "oui" : "non"}`);
  log(`Documents a analyser (jamais analyses) : ${paquet.newDocuments.length}`);
  log(`Documents deja analyses, ignores : ${meta.nbDejaAnalyses}`);
  log(`Etat precedent present : ${paquet.previousState ? "oui" : "non (premiere analyse)"}`);

  // Plafond de tentatives : meme paquet deja en echec -> pas de nouvel appel IA
  const tentativesPrecedentes = await lireTentatives(banque);
  const signature = signaturePaquet(paquet, meta);
  if (!ignorerPlafond) {
    const plafond = evaluerPlafond(tentativesPrecedentes, signature, maintenant());
    if (!plafond.autorise) {
      log(`Plafond atteint : ${tentativesPrecedentes.tentatives} echecs sur ce paquet, prochaine tentative apres ${plafond.prochainEssaiLe}`);
      return {
        statut: "SUSPENDU_ECHECS_REPETES",
        tentatives: tentativesPrecedentes.tentatives,
        dernierStatut: tentativesPrecedentes.dernierStatut,
        prochainEssaiLe: plafond.prochainEssaiLe,
      };
    }
  }

  try {
    log(`\n=== Etape 2 : appel IA (${modele}) ===`);
    let promptSysteme = fs.readFileSync(path.join(process.cwd(), "prompts", FICHIER_PROMPT), "utf-8");
    if ((paquetNumerote.newDocuments || []).some((d) => d.contexte)) {
      promptSysteme += "\n\n" + fs.readFileSync(path.join(process.cwd(), "prompts", FICHIER_PROMPT_CONTEXTE), "utf-8");
    }
    if (concerneChange(banque)) {
      promptSysteme += "\n\n" + fs.readFileSync(path.join(process.cwd(), "prompts", FICHIER_PROMPT_CHANGE), "utf-8");
    }
    const promptUtilisateur = JSON.stringify(paquetNumerote);
    log(`Taille du paquet envoye : ${promptUtilisateur.length} caracteres`);

    const { text: texteBrut, finishReason, usage } = await generateText({
      model: modele,
      system: promptSysteme,
      prompt: promptUtilisateur,
      maxOutputTokens, // un modele a raisonnement depense une grande part du budget en reflexion avant d'ecrire
    });

    log(`finishReason : ${finishReason}`);
    log(`usage : ${JSON.stringify(usage)}`);

    if (finishReason === "length") {
      throw new Error(
        `Reponse tronquee par la limite de tokens (finishReason=length) apres ${texteBrut ? texteBrut.length : 0} caracteres. Relever maxOutputTokens ou reduire la taille du paquet.`
      );
    }

    if (!texteBrut || texteBrut.trim().length === 0) {
      throw new Error(
        `Le modele ${modele} a renvoye une reponse vide. Causes possibles : maxOutputTokens insuffisant pour un modele a raisonnement, ou refus silencieux du modele.`
      );
    }

    let resultatIA;
    try {
      resultatIA = JSON.parse(texteBrut.replace(/```json|```/g, "").trim());
    } catch (err) {
      throw new Error(`Reponse du modele non parsable en JSON (${err.message}). Debut de la reponse : ${texteBrut.slice(0, 300)}`);
    }

    const manquants = CHAMPS_OBLIGATOIRES.filter((c) => !resultatIA[c]);
    if (manquants.length > 0) {
      throw new Error(`JSON de l'IA incomplet, champs manquants : ${manquants.join(", ")}. bc_state non ecrit.`);
    }

    log("\n=== Etape 2bis : verification des preuves ===");
    const verification = verifierPreuves(resultatIA, { index, documents });
    log(`Preuves verifiees : ${verification.verifiees} / ${verification.total}`);

    const resumeVerification = {
      total: verification.total,
      verifiees: verification.verifiees,
      echecs: verification.echecs.length,
    };

    if (verification.echecs.length > 0 && !forcer) {
      await enregistrerEchec(banque, tentativesPrecedentes, signature, "ECHEC_VERIFICATION",
        `${verification.echecs.length} preuve(s) rejetee(s) sur ${verification.total}`, maintenant());
      return {
        statut: "ECHEC_VERIFICATION",
        modele,
        usage,
        verification: resumeVerification,
        echecs: verification.echecs,
      };
    }

    log("\n=== Etape 3 : ecriture bc_state ===");
    const analyseVerifiee = verification.echecs.length === 0;

    // Les documents ne sont marques "analyses" que si l'analyse est
    // entierement verifiee ; sinon ils seront revus au passage suivant
    const documentsAnalyses = analyseVerifiee
      ? [...new Set([...meta.documentsAnalysesCumul, ...meta.hashesNouveauxDocuments])]
      : meta.documentsAnalysesCumul;

    // Les preuves stockees sont les preuves RESOLUES (texte exact retrouve
    // par le code), pas les identifiants bruts renvoyes par le modele
    const { preuves: _preuvesBrutes, ...analyseSansPreuves } = resultatIA;

    // Textes libres : identifiants internes retires (apres verification, donc
    // sans effet sur les controles). Les extraits (citations) restent intacts.
    const analyseNettoyee = nettoyerEtatIA(analyseSansPreuves, documents);
    const preuvesCourantes = nettoyerPreuves(verification.preuvesResolues, documents);

    // Preuves ETABLIES : toute affirmation appuyee par la reference (statement, conference de presse,
    // minutes), avec ses SEULS extraits de reference. Avant (23/12/2026), une affirmation citant en plus
    // un bulletin ou des minutes de contexte etait ecartee en entier (la preuve inflation de la BCE
    // disparaissait des preuves du biais). Recalculees quand la reference est envoyee en entier (nouveau
    // statement ou migration) ; sinon reprises telles quelles de l'etat precedent.
    const preuvesEtablies = meta.referenceEnvoyeeEnEntier
      ? nettoyerPreuves(selectionnerPreuvesEtablies(verification.preuvesResolues), documents)
      : meta.preuvesEtabliesPrecedentes;

    const etat = await mettreAJourBcState(banque, {
      devise: deviseDeLaBanque(banque),
      dateAnalyse: new Date().toISOString().split("T")[0],
      ...analyseNettoyee,
      // Change (SNB) : phrases exactes recopiees par le code, position conservee si l'IA l'omet
      ...champsChange({
        banque,
        reference: paquet.reference,
        positionActuelle: analyseNettoyee.positionActuelle,
        precedent: meta.changePrecedent,
        referenceComplete: meta.referenceEnvoyeeEnEntier,
      }),
      preuves: preuvesCourantes,
      preuvesEtablies,
      versionPreuvesEtablies: VERSION_PREUVES_ETABLIES,
      // Base de reference (ECB, BoE) : hashes des documents de contexte deja envoyes a l'IA. SANS cette ecriture,
      // chaque passage renverrait la reference complete et rappellerait l'IA (contexteAMigrer toujours vrai).
      ...(Array.isArray(meta.contexteHashes) ? { contexteHashes: meta.contexteHashes } : {}),
      referenceDateUtilisee: paquet.referenceDateUtilisee,
      documentsAnalyses,
      modele,
      verificationPreuves: { ...resumeVerification, forcee: !analyseVerifiee },
    });

    await enregistrerSucces(banque, tentativesPrecedentes, maintenant());
    return {
      statut: analyseVerifiee ? "OK" : "ECRIT_NON_VERIFIE",
      modele,
      usage,
      verification: resumeVerification,
      echecs: verification.echecs,
      documentsMarquesAnalyses: documentsAnalyses.length,
      etat,
    };
  } catch (err) {
    // echec technique (API, reponse vide/tronquee/invalide, ecriture R2...) : compte comme une tentative
    await enregistrerEchec(banque, tentativesPrecedentes, signature, "ERREUR", err.message, maintenant());
    throw err;
  }
}
