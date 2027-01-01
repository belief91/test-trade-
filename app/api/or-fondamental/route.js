// GET /api/or-fondamental : collecte FRED + COT or, puis écrit sur R2
//   raw/{date}/or-fondamental.json        (instantané du jour, GMT+3)
//   database/or-fondamental/historique.json (séries cumulées)
import { collecterOrFondamental, resumerSerie, fusionner, resumerCOT, TOUTES_SERIES } from "../../../lib/or-fondamental-service.js";
import { noterBiais } from "../../../lib/or-journal.js";
import { collecterBanquesCentrales, resumerBanquesCentrales } from "../../../lib/or-banques-centrales.js";
import { lireJSONDepuisR2, ecrireJSONDansR2, genererCleDuJour } from "../../../lib/r2-client";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const maxDuration = 60;

const CLE_HISTORIQUE = "database/or-fondamental/historique.json";

async function lireHistorique() {
  try {
    return await lireJSONDepuisR2(CLE_HISTORIQUE);
  } catch (e) {
    if (e.name === "NoSuchKey") return { series: {} };
    // Toute autre erreur : on s'arrête, pour ne pas écraser l'historique.
    throw e;
  }
}

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Non autorisé" }, { status: 401 });
  }

  try {
    console.log("[or-fondamental] démarrage");
    const [{ historiques, cot, erreurs }, fmi] = await Promise.all([
      collecterOrFondamental(),
      collecterBanquesCentrales().then((data) => ({ data })).catch((e) => ({ erreur: e.message })),
    ]);
    if (fmi.erreur) erreurs.push({ source: "FMI (banques centrales)", message: fmi.erreur });
    if (!Object.keys(historiques).length && !cot && !fmi.data) {
      console.error("[or-fondamental] aucune source disponible :", JSON.stringify(erreurs));
      return Response.json({ success: false, erreurs }, { status: 502 });
    }

    const historique = await lireHistorique();
    const series = {};
    for (const def of TOUTES_SERIES) {
      const cumul = fusionner(historique.series[def.id], historiques[def.id]);
      if (!cumul.length) continue;
      historique.series[def.id] = cumul;
      series[def.id] = resumerSerie(def, cumul);
      // Source en échec aujourd'hui : dernière valeur connue, signalée comme telle.
      if (!historiques[def.id]) series[def.id].reprise = true;
    }

    const scrapedAt = new Date().toISOString();
    if (cot) historique.cot = cot.historique;
    // CFTC en échec : on reprend le dernier COT connu, signalé comme tel.
    let cotDuJour = null;
    if (historique.cot?.length) {
      const { historique: _, ...resume } = resumerCOT(historique.cot);
      cotDuJour = cot ? resume : { ...resume, reprise: true };
    }

    // Fusion par pays : un pays absent aujourd'hui garde son historique.
    historique.banquesCentrales ||= {};
    for (const [code, obs] of Object.entries(fmi.data || {})) {
      historique.banquesCentrales[code] = fusionner(historique.banquesCentrales[code], obs);
    }
    const banquesCentrales = resumerBanquesCentrales(historique.banquesCentrales);

    const cleR2 = genererCleDuJour("or-fondamental");
    await ecrireJSONDansR2(CLE_HISTORIQUE, { ...historique, majLe: scrapedAt, erreurs });
    await ecrireJSONDansR2(cleR2, { scrapedAt, series, cot: cotDuJour, banquesCentrales, erreurs });

    console.log(`[or-fondamental] R2 écrit : ${cleR2} | séries ${Object.keys(series).length}/${TOUTES_SERIES.length} | COT ${cotDuJour ? cotDuJour.date + (cotDuJour.reprise ? " (repris)" : "") : "absent"} | DFII10 ${series.DFII10?.valeur ?? "absent"} | DXY ${series.DXY_CALC?.valeur ?? "absent"} | banques centrales ${banquesCentrales.length} pays${fmi.erreur ? " (FMI en échec)" : ""}`);
    try {
      console.log(`[or-fondamental] biais journalisé : ${await noterBiais()}`);
    } catch (e) {
      console.error("[or-fondamental] journal du biais :", e.message);
    }
    if (erreurs.length) console.error("[or-fondamental] sources en échec :", JSON.stringify(erreurs));
    return Response.json(
      { success: !erreurs.length, cleR2, series, cot: cotDuJour, banquesCentrales, erreurs },
      { status: erreurs.length ? 207 : 200 }
    );
  } catch (err) {
    console.error("[or-fondamental] erreur :", err);
    return Response.json({ success: false, error: err.message }, { status: 500 });
  }
}
