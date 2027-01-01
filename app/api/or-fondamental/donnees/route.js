// GET /api/or-fondamental/donnees : lecture seule pour la page /or.
// Protégée par middleware.js (session connectée) : les spreads ICE BofA
// sont réservés à un usage interne.
import { TOUTES_SERIES, resumerSerie, resumerCOT } from "../../../../lib/or-fondamental-service.js";
import { resumerBanquesCentrales } from "../../../../lib/or-banques-centrales.js";
import { lireJSONDepuisR2 } from "../../../../lib/r2-client";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export async function GET() {
  try {
    const h = await lireJSONDepuisR2("database/or-fondamental/historique.json");
    const series = TOUTES_SERIES.filter((d) => h.series[d.id]?.length).map((d) => ({
      id: d.id,
      mensuelle: !!d.mensuelle,
      ...resumerSerie(d, h.series[d.id]),
      // Environ un an de séances pour les graphiques.
      points: h.series[d.id].slice(d.mensuelle ? -36 : -260),
    }));
    let cot = null;
    if (h.cot?.length) {
      const { historique, ...resume } = resumerCOT(h.cot);
      cot = { ...resume, points: historique.map((l) => [l.date, l.managedMoney.net]) };
    }
    return Response.json({ majLe: h.majLe, erreurs: h.erreurs || [], series, cot, banquesCentrales: resumerBanquesCentrales(h.banquesCentrales) });
  } catch (err) {
    console.error("[or-fondamental/donnees] erreur :", err);
    return Response.json({ error: "Données or indisponibles" }, { status: 500 });
  }
}
