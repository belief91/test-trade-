// app/api/cron/bc-flux/route.js
//
// Flux continu d'UNE banque centrale par appel : GET ?banque=ECB
//
//   Render (/scrape/central-bank-meta) -> filtre mots-cles -> bc_documents
//   (deduplication par hash) -> bc_reference
//
// Une banque par appel (et non les 8 d'un coup) : chaque scraping Render
// peut prendre plusieurs secondes, 8 banques x 6 categories depasseraient
// maxDuration. Le workflow GitHub Actions lance une banque par job
// (matrice) - ajouter une banque = une ligne dans BANQUES_FLUX, une ligne
// dans la matrice, et son scraperXxxAvecMeta cote Render.
//
// La Fed passe par ce flux (Render /scrape/central-bank-meta -> testScraperFed) :
// la deduplication se fait a l'ecriture dans bc_documents, plus de fichier brut
// de ~770 entrees reecrit a chaque categorie. L'ancienne route de prototype
// (app/api/test/central-bank-fed) est conservee mais n'est plus lue.
//
// ALERTE : la route renvoie HTTP 500 quand AUCUNE categorie n'a pu etre
// scrapee (Render ou source indisponible) - le job GitHub Actions echoue et
// GitHub previent par e-mail. Une categorie isolee en erreur (ex: minutes ECB
// hors fenetre RSS) reste normale et renvoie 200.
//
// La reponse contient `couverture` : dernier document connu par categorie et `manquantes`.
//
// La logique vit dans lib/bc-state/bc-flux.js. Aucun appel IA ici.

import { NextResponse } from "next/server";
import { scraperBanqueCentraleAvecMetaViaRender } from "../../../../lib/central-bank-meta-client";
import { filtrerParagraphes } from "../../../../lib/paragraph-filter-service";
import { ingurgiterHistorique, lireBcDocuments } from "../../../../lib/bc-state/bc-documents";
import { construireCouverture } from "../../../../lib/bc-state/bc-contexte-reference";
import { ecrireJSONDansR2 } from "../../../../lib/r2-client";
import { construireBcReference } from "../../../../lib/bc-state/bc-reference";
import { executerFlux } from "../../../../lib/bc-state/bc-flux";

export const maxDuration = 120;

const BANQUES_FLUX = ["Fed", "ECB", "BoE", "BoC", "BoJ", "RBA", "SNB"];

export async function GET(request) {
  const authHeader = request.headers.get("authorization") || "";
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const banque = new URL(request.url).searchParams.get("banque");
  if (!BANQUES_FLUX.includes(banque)) {
    return NextResponse.json(
      { error: `Banque non disponible : "${banque}"`, disponibles: BANQUES_FLUX },
      { status: 400 }
    );
  }

  try {
    const { horodatageRun, entrees, ingestion } = await executerFlux(banque, {
      scraper: scraperBanqueCentraleAvecMetaViaRender,
      filtrer: filtrerParagraphes,
      ingerer: ingurgiterHistorique,
    });

    // bc_reference exige un statement date : peut echouer tant que le
    // premier statement n'est pas ingere - ce n'est pas une erreur du flux
    let reference = null;
    let erreurReference = null;
    try {
      const ref = await construireBcReference(banque);
      reference = { referenceDate: ref.referenceDate };
    } catch (error) {
      erreurReference = error.message;
    }

    // COUVERTURE : le dernier document connu de chacune des 6 categories (ou rien). Ecrite sur R2
    // (database/bc/couverture/{banque}.json, lisible apres coup) et renvoyee : une categorie vide est
    // visible tout de suite, sans attendre une explication. Echec d'ecriture : sans consequence pour le flux.
    let couverture = null;
    try {
      couverture = construireCouverture(await lireBcDocuments(banque), entrees);
      await ecrireJSONDansR2(`database/bc/couverture/${banque}.json`, { banque, horodatageRun, ...couverture });
    } catch (error) {
      console.error(`[bc-flux] couverture ${banque} :`, error);
    }

    const aucunSucces = entrees.every((e) => e.status === "error");

    return NextResponse.json({
      status: aucunSucces ? "erreur" : "ok",
      banque,
      horodatageRun,
      resultats: entrees.map((e) => ({
        categorie: e.categorie,
        status: e.status,
        phrases: e.documentFinal.length,
        pubDate: e.pubDate,
        source: e.source,
        erreur: e.messageErreur,
      })),
      ingestion,
      reference,
      erreurReference,
      couverture,
    }, { status: aucunSucces ? 500 : 200 });
  } catch (error) {
    console.error(`[bc-flux] ${banque} :`, error);
    return NextResponse.json({ status: "error", banque, message: error.message }, { status: 500 });
  }
}
