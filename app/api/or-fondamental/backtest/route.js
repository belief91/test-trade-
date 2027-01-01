// GET /api/or-fondamental/backtest : taux de réussite historique du biais.
// Ne renvoie que des statistiques agrégées. Mis en cache 24 h.
import { backtester, calculerBiais, comparerVariantes } from "../../../../lib/or-biais.js";
import { chargerDonnees } from "../../../../lib/or-donnees.js";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const { donnees, erreurs } = await chargerDonnees("2019-01-01");
  if (!donnees.prix.length) return Response.json({ error: "Cours de l'or indisponible", erreurs }, { status: 502 });
  const fin = donnees.prix[donnees.prix.length - 1][0];
  const couverture = Object.fromEntries(Object.entries(donnees).map(([k, v]) => [k, v.length ? [v[0][0] || v[0].date, v[v.length - 1][0] || v[v.length - 1].date, v.length] : null]));
  return Response.json(
    { periode: ["2020-01-01", fin], couverture, erreurs, variantes: comparerVariantes(donnees, fin), biaisActuel: calculerBiais(donnees, new Date().toISOString().slice(0, 10)), horizonsEnSeances: backtester(donnees, "2020-01-01", fin) },
    { headers: erreurs.length ? {} : { "Cache-Control": "public, s-maxage=86400" } }
  );
}
