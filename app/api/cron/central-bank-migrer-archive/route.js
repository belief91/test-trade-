// app/api/cron/central-bank-migrer-archive/route.js
//
// Migration/rejeu : reconstruit l'archive R2 par devise à partir de tout ce
// qui est déjà "done" dans Back4App, sans re-scraper. Idempotente, rejouable.
// Les entrées de moins de 3 phrases (scraping incomplet, ex. mention légale
// seule) ne sont pas migrées et sont listées dans la réponse.
const SEUIL_MIN_PHRASES = 3;

// Sans ceci, Next exécute la migration pendant le build.
export const dynamic = "force-dynamic";

export async function GET() {
  const { recupererTousLesEvenementsDone } = await import("../../../../lib/central-bank-pipeline-service");
  const { mettreAJourFichierDevise } = await import("../../../../lib/central-bank-archive-r2");
  const { NextResponse } = await import("next/server");

  try {
    const entrees = await recupererTousLesEvenementsDone();

    const parDevise = {};
    const ignorees = [];

    for (const entree of entrees) {
      const devise = entree.get("deviseDetectee");
      if (!devise) continue;

      const documentFinal = entree.get("documentFinal") || [];

      if (documentFinal.length < SEUIL_MIN_PHRASES) {
        ignorees.push({
          devise,
          categorie: entree.get("categorie"),
          dateTexte: entree.get("dateTexte"),
          nombrePhrases: documentFinal.length,
          raison: `moins de ${SEUIL_MIN_PHRASES} phrases — probablement un résultat de scraping incomplet (ex: mention légale au lieu du document réel), pas migré`,
        });
        continue;
      }

      const dateISO = new Date(entree.get("date")).toISOString().split("T")[0];

      await mettreAJourFichierDevise(devise, {
        date: dateISO,
        banqueCentrale: entree.get("banqueCentrale"),
        categorie: entree.get("categorie"),
        status: "ok",
        documentFinal,
      });

      parDevise[devise] = (parDevise[devise] || 0) + 1;
    }

    return NextResponse.json({
      status: "ok",
      totalEntreesDone: entrees.length,
      migreesParDevise: parDevise,
      ignorees,
    });
  } catch (error) {
    console.error("Erreur migration archive banque centrale :", error);
    return Response.json({ status: "error", message: error.message }, { status: 500 });
  }
}
