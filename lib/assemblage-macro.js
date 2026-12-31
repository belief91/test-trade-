// Bloc MACRO de la méthode gratuite : un statut PAR DEVISE, jamais de bloc vide
// parce que le jour est sans publication. Lecture seule : rien n'est écrit dans
// calendrier-consolide.json (il reste réservé aux publications nouvelles).
//
//   NOUVELLES_PUBLICATIONS : résultats publiés depuis la dernière synthèse
//   MAINTENU               : rien de neuf, la dernière synthèse est recopiée
//   CONTEXTE_SEUL          : ni neuf ni synthèse, analyse sur l'historique
//   NON_DISPONIBLE         : aucune donnée
import { lireJSONDepuisR2, listerObjetsR2 } from "./r2-client";
import { lireArchiveCalendrier } from "./calendrier-archive-r2";
import { construireDossierDevise } from "./macro-consolidator-service";
import { chargerPromptTemplate } from "./module-synthesis-service";
import { DEVISE_TO_BANQUE } from "./central-bank-keywords";

const DEVISES = Object.keys(DEVISE_TO_BANQUE);
const AGE_MAX_SYNTHESE_JOURS = 60;

const reculer = (dateStr, jours) => new Date(Date.parse(dateStr) - jours * 86400000).toISOString().slice(0, 10);

/** Jour (GMT+3) d'un événement de l'archive, ou null si la date est illisible. */
export function jourEvenement(e) {
  if (e.ts) return new Date((e.ts + 3 * 3600) * 1000).toISOString().slice(0, 10);
  const d = new Date(e.date);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0, 10);
}

async function dernieresSyntheses(dateStr) {
  const limite = reculer(dateStr, AGE_MAX_SYNTHESE_JOURS);
  const fichiers = (await listerObjetsR2("synthese/macro/"))
    .map((cle) => ({ cle, date: cle.split("/").pop().replace(".json", "") }))
    .filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f.date) && f.date >= limite && f.date <= dateStr)
    .sort((a, b) => b.date.localeCompare(a.date));

  const parDevise = {};
  for (const { cle, date } of fichiers) {
    if (DEVISES.every((d) => parDevise[d])) break;
    let contenu;
    try {
      contenu = await lireJSONDepuisR2(cle);
    } catch (e) {
      console.error(`[assemblage-macro] ${cle} illisible :`, e.message);
      continue;
    }
    for (const devise of DEVISES) {
      if (!parDevise[devise] && contenu?.[devise]) parDevise[devise] = { date, texte: contenu[devise] };
    }
  }
  return parDevise;
}

export async function construireBlocMacro(dateStr) {
  const [archive, syntheses] = await Promise.all([lireArchiveCalendrier(), dernieresSyntheses(dateStr)]);

  const statuts = {};
  const dossiers = {};
  const maintenus = {};

  for (const devise of DEVISES) {
    const precedente = syntheses[devise] || null;
    // Sans synthèse antérieure : "neuf" = veille et jour même.
    // Le jour de la synthèse est inclus : un résultat peut tomber après elle.
    const depuis = precedente ? precedente.date : reculer(dateStr, 1);
    const publications = archive.filter((e) => {
      const jour = jourEvenement(e);
      return e.devise === devise && e.reel && jour && jour >= depuis && jour <= dateStr;
    });

    if (publications.length === 0 && precedente) {
      maintenus[devise] = precedente.texte;
      statuts[devise] = { statut: "MAINTENU", synthesePrecedente: precedente.date };
      continue;
    }

    const dossier = construireDossierDevise({ devise, publications, archive });
    if (dossier.data.length === 0 && Object.keys(dossier.contextePartage).length === 0) {
      statuts[devise] = { statut: "NON_DISPONIBLE" };
      continue;
    }

    statuts[devise] = {
      statut: dossier.data.length > 0 ? "NOUVELLES_PUBLICATIONS" : "CONTEXTE_SEUL",
      publications: dossier.data.length,
      synthesePrecedente: precedente?.date || null,
    };
    dossiers[devise] = {
      statut: statuts[devise].statut,
      syntheseMacroPrecedente: precedente,
      data: dossier.data,
      contextePartage: dossier.contextePartage,
    };
  }

  const sections = [];

  if (Object.keys(dossiers).length > 0) {
    // Le prompt n'est inclus qu'une fois ; les données suivent, devise par devise.
    const template = chargerPromptTemplate("macro.txt");
    const coupe = template.lastIndexOf("DEVISE : {{DEVISE}}");
    if (coupe < 0) throw new Error("prompts/macro.txt : section d'entrée « DEVISE : {{DEVISE}} » introuvable");
    sections.push(
      `${template.slice(0, coupe).trim()}\n\nApplique ce prompt SÉPARÉMENT à chaque dossier ci-dessous, sans comparer les devises entre elles.\n` +
        `- statut NOUVELLES_PUBLICATIONS : "data" contient les nouvelles publications ; confirme, nuance ou infirme "syntheseMacroPrecedente" si elle existe.\n` +
        `- statut CONTEXTE_SEUL : "data" est vide ; analyse uniquement "contextePartage" et écris qu'aucune publication nouvelle n'est intégrée.\n\n` +
        Object.entries(dossiers)
          .map(([devise, d]) => `DOSSIER ${devise}\n${JSON.stringify(d)}`)
          .join("\n\n")
    );
  }

  if (Object.keys(maintenus).length > 0) {
    sections.push(
      `DEVISES SANS NOUVELLE PUBLICATION : recopie TELLE QUELLE leur dernière synthèse, sans re-synthétiser ni reformuler :\n${JSON.stringify(maintenus, null, 2)}`
    );
  }

  if (sections.length === 0) {
    return { statuts, texte: "AUCUNE DONNÉE MACRO DISPONIBLE. Réponds uniquement par ce JSON exact : {}" };
  }

  const attendues = [...Object.keys(dossiers), ...Object.keys(maintenus)];
  return {
    statuts,
    texte: `Restitue un objet JSON UNIQUE {"DEVISE": "paragraphe narratif", ...} contenant exactement ces devises : ${attendues.join(", ")}.\n\n${sections.join("\n\n")}`,
  };
}
