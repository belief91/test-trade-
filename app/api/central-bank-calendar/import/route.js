import { NextResponse } from "next/server";
import { parserCalendrierTE } from "../../../../lib/calendrier-te-parser.js";
import {
  fusionnerDansArchiveCalendrier,
  lireArchiveCalendrier,
  enregistrerEvenementsTraites,
} from "../../../../lib/calendrier-archive-r2";
import { parserCalendrierFF, seulementLesTrous } from "../../../../lib/calendrier-ff-parser.js";
import { construireContexteMacroDuJour } from "../../../../lib/macro-consolidator-service";
import { lireJSONDepuisR2, ecrireJSONDansR2, genererCleDuJour } from "../../../../lib/r2-client";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const maxDuration = 60;

// GET : état de l'archive R2. ?diagnostic=1 : ce que TradingEconomics renvoie au serveur.
export async function GET(request) {
  try {
    if (new URL(request.url).searchParams.get("diagnostic") === "1") {
      const r = await fetch("https://tradingeconomics.com/calendar", { cache: "no-store" });
      const html = await r.text();
      return NextResponse.json({
        httpStatus: r.status,
        wafAction: r.headers.get("x-amzn-waf-action"),
        htmlLength: html.length,
        titre: /<title[^>]*>([^<]*)/i.exec(html)?.[1]?.trim() || null,
        lignesEvenement: (html.match(/data-event=/g) || []).length,
      });
    }
    const data = await lireArchiveCalendrier();
    const parMois = {};
    for (const e of data) {
      const d = new Date(e.date);
      const mois = isNaN(d) ? "illisible" : d.toISOString().slice(0, 7);
      parMois[mois] = (parMois[mois] || 0) + 1;
    }
    return NextResponse.json({ count: data.length, premiere: data[0]?.date || null, derniere: data.at(-1)?.date || null, parMois });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// Alimente la synthèse IA avec les publications des 7 derniers jours jamais traitées.
async function consoliderRecents(evenements) {
  const limite = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recents = evenements.filter((e) => new Date(e.date).getTime() >= limite);
  const contexte = await construireContexteMacroDuJour(recents);
  if (contexte.evenements.length === 0) return 0;

  const cle = genererCleDuJour("calendrier-consolide");
  let ancien = { data: [], contextePartage: {} };
  try {
    ancien = await lireJSONDepuisR2(cle);
  } catch (error) {
    if (error?.name !== "NoSuchKey") throw error;
  }
  const data = [...(ancien.data || []), ...contexte.evenements];
  const contextePartage = { ...(ancien.contextePartage || {}) };
  for (const [famille, parDevise] of Object.entries(contexte.contextePartage)) {
    contextePartage[famille] = { ...contextePartage[famille], ...parDevise };
  }
  await ecrireJSONDansR2(cle, { generatedAt: new Date().toISOString(), count: data.length, contextePartage, data });
  await enregistrerEvenementsTraites(contexte.clesTraitees);
  return contexte.evenements.length;
}

// POST : corps = HTML de la page calendrier enregistrée, ou JSON ForexFactory (comble les trous). Auth : Bearer CRON_SECRET.
export async function POST(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  try {
    const corps = await request.text();
    const json = corps.trimStart().startsWith("{");
    const { evenements: lus, stats } = json ? parserCalendrierFF(corps) : parserCalendrierTE(corps);
    const evenements = json ? seulementLesTrous(await lireArchiveCalendrier(), lus) : lus;
    stats.dejaCouverts = lus.length - evenements.length;
    if (json && lus.length > 0 && evenements.length === 0) {
      return NextResponse.json({ success: false, error: `Rien à ajouter : les ${lus.length} événements tombent sur des jours déjà couverts.`, stats }, { status: 422 });
    }
    if (evenements.length === 0) {
      return NextResponse.json(
        { success: false, error: "Aucun événement exploitable : enregistrer en « Page Web complète » après affichage du tableau.", stats },
        { status: 422 }
      );
    }
    const archive = await fusionnerDansArchiveCalendrier(evenements);
    const publicationsConsolidees = await consoliderRecents(evenements);
    return NextResponse.json({
      success: true,
      importes: evenements.length,
      du: evenements[0].date,
      au: evenements.at(-1).date,
      stats,
      archive,
      publicationsConsolidees,
    });
  } catch (error) {
    console.error("Import calendrier impossible :", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
