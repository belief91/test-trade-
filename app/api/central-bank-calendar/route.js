// Calendrier économique (source : ShowMyTrades).
// GET ?lecture=1 : affichage seul (aucune écriture). GET sans paramètre : synchronisation (cron).
import { NextResponse } from "next/server";
import { lireCalendrierSMT } from "../../../lib/calendrier-smt-service.js";
import Parse from "../../../lib/back4app-server.js";
import { ecrireJSONDansR2, lireJSONDepuisR2, genererCleDuJour } from "../../../lib/r2-client";
import { construireContexteMacroDuJour } from "../../../lib/macro-consolidator-service";
import { fusionnerDansArchiveCalendrier, fusionnerEvenements, enregistrerEvenementsTraites, lireArchiveCalendrier } from "../../../lib/calendrier-archive-r2";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const maxDuration = 60;

const CHAMPS = ["date", "heureGmt3", "devise", "evenement", "reel", "precedent", "consensus", "prevision", "impact"];

async function syncBack4App(evenements) {
  const Classe = Parse.Object.extend("CentralBankCalendar");
  const q = new Parse.Query(Classe);
  q.containedIn("date", [...new Set(evenements.map((e) => e.date))]);
  q.limit(1000);
  const existants = await q.find({ useMasterKey: true });
  const cle = (d, dev, ev) => `${d}|${dev}|${ev}`;
  const index = new Map(existants.map((o) => [cle(o.get("date"), o.get("devise"), o.get("evenement")), o]));
  let nouveaux = 0;
  const objets = evenements.map((e) => {
    let obj = index.get(cle(e.date, e.devise, e.evenement));
    if (!obj) { obj = new Classe(); nouveaux++; }
    for (const c of CHAMPS) if (e[c] !== "" || !obj.get(c)) obj.set(c, e[c]);
    return obj;
  });
  await Parse.Object.saveAll(objets, { useMasterKey: true });
  return { nouveaux, misAJour: objets.length - nouveaux };
}

async function lireOuNull(cle) {
  try { return await lireJSONDepuisR2(cle); }
  catch (e) { if (e?.name === "NoSuchKey") return null; throw e; }
}

// Trou : publié depuis plus de 6 h (hors fenêtre de l'API), chiffré, mais sans résultat archivé.
async function chercherTrous() {
  const maintenant = Date.now();
  return (await lireArchiveCalendrier()).filter((e) => {
    const age = maintenant - e.ts * 1000;
    return age > 6 * 3600 * 1000 && age < 7 * 86400 * 1000 && !e.reel && (e.consensus || e.precedent);
  });
}

export async function GET(request) {
  const lecture = new URL(request.url).searchParams.get("lecture") === "1";
  try {
    if (lecture) {
      const data = await lireCalendrierSMT({ impact: "high,medium" });
      let trous = [];
      try { trous = await chercherTrous(); } catch (e) { console.error("Calendrier, contrôle des trous :", e.message); }
      return NextResponse.json({ success: true, count: data.length, data, trous });
    }
    const evenements = await lireCalendrierSMT();
    const back4app = await syncBack4App(evenements);
    const { contextePartage, evenements: annotes, clesTraitees } = await construireContexteMacroDuJour(evenements);

    const cleR2 = genererCleDuJour("calendrier-bc");
    const jour = await lireOuNull(cleR2);
    const { data: fusion } = fusionnerEvenements(jour?.data || [], evenements);
    await ecrireJSONDansR2(cleR2, { scrapedAt: new Date().toISOString(), count: fusion.length, data: fusion });

    // Plusieurs synchros par jour : on cumule, on n'écrase pas les publications précédentes.
    const cleC = genererCleDuJour("calendrier-consolide");
    const ancien = await lireOuNull(cleC);
    const parId = new Map([...(ancien?.data || []), ...annotes].map((e) => [e.eventId, e]));
    const contexte = { ...(ancien?.contextePartage || {}) };
    for (const [famille, v] of Object.entries(contextePartage)) contexte[famille] = { ...contexte[famille], ...v };
    await ecrireJSONDansR2(cleC, { generatedAt: new Date().toISOString(), count: parId.size, contextePartage: contexte, data: [...parId.values()] });

    await enregistrerEvenementsTraites(clesTraitees);
    const archive = await fusionnerDansArchiveCalendrier(evenements);
    return NextResponse.json({ success: true, count: evenements.length, ...back4app, publies: clesTraitees.length, archive });
  } catch (error) {
    console.error("Calendrier :", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 502 });
  }
}
