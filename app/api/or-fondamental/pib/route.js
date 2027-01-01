// GET /api/or-fondamental/pib : PIB mondial annuel, Banque mondiale (CC BY 4.0).
// Donnée annuelle et publique : lue à la demande, mise en cache 24 h.
export const dynamic = "force-dynamic";

const BASE = "https://api.worldbank.org/v2/country/WLD/indicator";

async function lire(indicateur) {
  const res = await fetch(`${BASE}/${indicateur}?format=json&mrnev=10`, { cache: "no-store", signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const lignes = (await res.json())?.[1];
  const obs = (Array.isArray(lignes) ? lignes : [])
    .filter((l) => l.value !== null && Number.isFinite(Number(l.value)))
    .map((l) => [String(l.date), Number(l.value)]);
  if (!obs.length) throw new Error(`aucune observation pour ${indicateur}`);
  return new Map(obs);
}

export async function GET() {
  try {
    const [croissance, montant] = await Promise.all([lire("NY.GDP.MKTP.KD.ZG"), lire("NY.GDP.MKTP.CD")]);
    const annees = [...croissance.keys()].sort().reverse();
    const lignes = annees.map((annee) => ({
      annee,
      croissanceReellePct: +croissance.get(annee).toFixed(2),
      pibMilliardsUSD: montant.has(annee) ? Math.round(montant.get(annee) / 1e9) : null,
    }));
    return Response.json({ source: "Banque mondiale", lignes }, { headers: { "Cache-Control": "public, s-maxage=86400" } });
  } catch (err) {
    console.error("[or-fondamental/pib] erreur :", err.message);
    return Response.json({ error: "PIB mondial indisponible" }, { status: 502 });
  }
}
