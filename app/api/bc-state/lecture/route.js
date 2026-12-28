// app/api/bc-state/lecture/route.js
//
// Lecture SEULE de l'etat BC (database/bc/state/{banque}.json) pour le
// module "Banque Centrale" du site, mis en forme en texte francais lisible
// (lib/bc-state/bc-etat-texte.js). Aucune ecriture, aucun appel IA, aucun
// scraping : ce n'est PAS la route cron (app/api/cron/bc-state).
//
// Toujours dynamique et sans cache : chaque appel relit R2, donc la page
// affiche l'etat qui vient d'etre ecrit par le cron des qu'il existe
// (le composant interroge cette route periodiquement et detecte le
// changement via `updatedAt`).
//
// Meme convention que les autres routes appelees par l'interface (par ex.
// /api/central-bank-calendar) : l'acces a l'interface est protege par
// AuthGate ; cette route n'est pas protegee par CRON_SECRET.
//
// GET /api/bc-state/lecture?banque=Fed

import { NextResponse } from "next/server";
import { lireBcState } from "../../../../lib/bc-state/bc-state";
import { formaterEtatBc, vueEnTexte, dateHeureMadagascarFr } from "../../../../lib/bc-state/bc-etat-texte";
import { completerVue } from "../../../../lib/bc-state/bc-change";
import { completerSources } from "../../../../lib/bc-state/bc-sources";
import { lireBcReference } from "../../../../lib/bc-state/bc-reference";
import { lireBcDocuments } from "../../../../lib/bc-state/bc-documents";
import { lireTentatives, echecEnCours } from "../../../../lib/bc-state/bc-tentatives";
import { DEVISE_TO_BANQUE } from "../../../../lib/central-bank-keywords";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const SANS_CACHE = { "Cache-Control": "no-store, max-age=0" };
const BANQUES_VALIDES = new Set(Object.values(DEVISE_TO_BANQUE));

export async function GET(request) {
  const banque = new URL(request.url).searchParams.get("banque") || "Fed";

  if (!BANQUES_VALIDES.has(banque)) {
    return NextResponse.json(
      { success: false, error: `Banque inconnue : "${banque}"`, banquesDisponibles: [...BANQUES_VALIDES] },
      { status: 400, headers: SANS_CACHE }
    );
  }

  try {
    const etat = await lireBcState(banque);
    if (!etat) {
      return NextResponse.json(
        { success: false, error: `Aucun état enregistré pour ${banque} pour le moment.` },
        { status: 404, headers: SANS_CACHE }
      );
    }

    let vue = completerVue(formaterEtatBc(etat), etat);

    // Liens et dates des sources : facultatif, ne doit jamais empecher d'afficher l'etat
    try {
      const [reference, documents] = await Promise.all([lireBcReference(banque), lireBcDocuments(banque)]);
      vue = completerSources(vue, etat, reference, documents);
    } catch (err) {
      console.error(`[bc-state/lecture] ${banque} : sources non completees :`, err.message);
    }

    // Echec d'analyse en cours (plafond de tentatives, bc-tentatives.js) : le dernier etat
    // valide reste affiche, mais l'echec n'est plus silencieux. Information facultative :
    // une lecture impossible ne doit jamais empecher d'afficher l'etat.
    let analyseEnEchec = null;
    try {
      const echec = echecEnCours(await lireTentatives(banque));
      if (echec) analyseEnEchec = { ...echec, dernierEssaiLe: dateHeureMadagascarFr(echec.dernierEssai) };
    } catch (err) {
      console.error(`[bc-state/lecture] ${banque} : compteur de tentatives illisible :`, err.message);
    }

    return NextResponse.json(
      { success: true, banque, updatedAt: etat.updatedAt || null, vue, texte: vueEnTexte(vue), analyseEnEchec },
      { headers: SANS_CACHE }
    );
  } catch (error) {
    console.error(`[bc-state/lecture] ${banque} :`, error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500, headers: SANS_CACHE });
  }
}
