// MÉTHODE GRATUITE : document du jour (5 prompts remplis + fusion) à traiter dans Claude.ai.
// Sans données suffisantes, un bloc demande le JSON {} (ignoré à la catégorisation).

import {
  construirePromptCOT,
  construirePromptTaux,
  construirePromptGeopo,
  chargerPromptTemplate,
} from "./module-synthesis-service";
import { lireRecent } from "./lecture-recente";
import { construireBlocMacro } from "./assemblage-macro";
import { construireBlocBC } from "./assemblage-bc";

// Jour GMT+3, comme à la catégorisation de la réponse.
function formatDateISO(date) {
  return new Date(new Date(date).getTime() + 3 * 3600 * 1000).toISOString().slice(0, 10);
}

// Manifeste : quel fichier alimente chaque bloc, et de quand il date.
const manifeste = (nom, { date, age, donnees }) => ({
  fichier: date ? `raw/${date}/${nom}.json` : `${nom}.json`,
  statut: !donnees ? "ABSENT" : age ? "DERNIER_CONNU" : "FRAIS",
  date,
  ageJours: age,
});

const mention = ({ date, age }) => (age ? `(Dernières données disponibles : collectées le ${date}.)\n\n` : "");

function remplacerVariables(template, variables) {
  let resultat = template;
  for (const [cle, valeur] of Object.entries(variables)) {
    resultat = resultat.split(`{{${cle}}}`).join(valeur);
  }
  return resultat;
}

// -------------------------------------------------------------------------
// Bloc COT — direct uniquement (pas de fallback, cf. décision du 10/09)
// -------------------------------------------------------------------------

async function construireBlocCOT() {
  const source = await lireRecent("cot-precalcul", 7);
  const donnees = source.donnees;
  const info = manifeste("cot-precalcul", source);
  if (!donnees) {
    return { info, texte: 'AUCUNE DONNÉE COT DISPONIBLE DEPUIS 7 JOURS. Réponds uniquement par ce JSON exact : {}' };
  }

  const prompts = Object.entries(donnees)
    .map(([devise, entree]) => construirePromptCOT(devise, entree))
    .join("\n\n---\n\n");

  return { info, texte: `${mention(source)}Exécute séparément chacun des prompts COT ci-dessous (un par devise). Restitue le résultat sous forme d'un objet JSON unique : {"DEVISE": "texte complet de l'analyse (verdict + conséquence + analyse)", ...} pour toutes les devises traitées.\n\n${prompts}` };
}

// -------------------------------------------------------------------------
// Bloc TAUX — direct uniquement
// -------------------------------------------------------------------------

async function construireBlocTaux() {
  const source = await lireRecent("bond-yield-analysis", 4);
  const donnees = source.donnees;
  const info = manifeste("bond-yield-analysis", source);
  if (!donnees || !Array.isArray(donnees.resultats)) {
    return { info, texte: "AUCUNE DONNÉE DE COURBE DE TAUX DISPONIBLE AUJOURD'HUI. Réponds uniquement par ce JSON exact : {}" };
  }

  const prompts = donnees.resultats
    .map((ligne) => construirePromptTaux(ligne))
    .join("\n\n---\n\n");

  return { info, texte: `${mention(source)}Exécute séparément chacun des prompts courbe de taux ci-dessous (un par devise). Restitue le résultat sous forme d'un objet JSON unique : {"DEVISE": "narratif de 1 à 3 phrases", ...} pour toutes les devises traitées.\n\n${prompts}` };
}

// -------------------------------------------------------------------------
// Bloc GÉOPOLITIQUE — direct uniquement, un seul appel
// -------------------------------------------------------------------------

async function construireBlocGeopo() {
  const source = await lireRecent("geopolitics-tv5monde", 2);
  const donnees = source.donnees;
  const info = manifeste("geopolitics-tv5monde", source);
  if (!donnees) {
    return { info, texte: "AUCUNE DONNÉE GÉOPOLITIQUE DISPONIBLE AUJOURD'HUI. Indique-le explicitement dans le bloc analytique (pas de JSON attendu ici, cf. format du prompt géopo)." };
  }

  return { info, texte: mention(source) + construirePromptGeopo(donnees) };
}

// -------------------------------------------------------------------------
// ASSEMBLAGE FINAL
// -------------------------------------------------------------------------

export async function assemblerDocumentDuJour(dateDuJour = new Date()) {
  const dateStr = formatDateISO(dateDuJour);

  const [blocCOT, blocTaux, blocGeopo, blocMacro, blocBC] = await Promise.all([
    construireBlocCOT(),
    construireBlocTaux(),
    construireBlocGeopo(),
    construireBlocMacro(dateStr),
    construireBlocBC(),
  ]);

  let promptFusion;
  try {
    promptFusion = chargerPromptTemplate("fusion.txt");
  } catch {
    promptFusion = "⚠️ prompts/fusion.txt introuvable — voir avec Belief avant de traiter cette section.";
  }

  const instructions = `Tu vas traiter cette tâche en deux temps, dans une seule réponse. Respecte strictement les règles propres à chaque prompt (aucune donnée externe, aucune invention, formats de sortie stricts).

TEMPS 1 — Exécute chacun des 5 blocs ci-dessous. Restitue chaque résultat sous le marqueur indiqué, exactement au format demandé dans chaque bloc.

===COT===
${blocCOT.texte}

===TAUX===
${blocTaux.texte}

===GEOPO===
${blocGeopo.texte}

===MACRO===
${blocMacro.texte}

===BC===
${blocBC.texte}

TEMPS 2 — Une fois les 5 blocs ci-dessus produits, applique le prompt de fusion suivant en utilisant CES MÊMES résultats comme entrée (pas de nouvelles données, pas de recalcul) :

${promptFusion}

Restitue le résultat final sous :
===FUSION===
[biais définitif par devise, selon le format demandé par le prompt de fusion]`;

  return {
    dateStr,
    sources: {
      geopolitique: blocGeopo.info,
      cot: blocCOT.info,
      tauxObligataires: blocTaux.info,
      banquesCentrales: blocBC.statuts,
      macro: blocMacro.statuts,
    },
    promptComplet: instructions,
  };
}
