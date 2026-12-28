// Calendrier économique : API publique ShowMyTrades (usage commercial autorisé, sans clé).
// https://showmytrades.com/docs/api/economic-calendar — fenêtre : -6 h à +30 j, pas d'historique.
const API = "https://showmytrades.com/api/public/calendar/v1";
const JOURS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MOIS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const deux = (n) => String(n).padStart(2, "0");

// Aligne les libellés sur ceux attendus par macro-knowledge-base.json / l'archive TE.
export function normaliserTitre(t) {
  let s = t.replace(/nonfarm payrolls/i, "Non Farm Payrolls").replace(/trade balance/i, "Balance of Trade");
  if (!/interest rate decision/i.test(s)) s = s.replace(/rate decision/i, "Interest Rate Decision");
  return s.replace(/^GDP (?!Growth|Price)(Annualized|QoQ|MoM|YoY)/i, "GDP Growth Rate $1");
}

export function convertir(e) {
  const d = new Date((e.ts + 3 * 3600) * 1000); // GMT+3
  return {
    date: `${JOURS[d.getUTCDay()]} ${MOIS[d.getUTCMonth()]} ${deux(d.getUTCDate())} ${d.getUTCFullYear()}`,
    heureGmt3: `${deux(d.getUTCHours())}:${deux(d.getUTCMinutes())}`,
    devise: e.currency,
    evenement: normaliserTitre(e.title),
    reel: e.actual || "",
    precedent: e.previous || "",
    consensus: e.forecast || "",
    prevision: "",
    impact: e.impact === "high" ? "Fort (3/3)" : "Moyen (2/3)",
    ts: e.ts,
  };
}

export async function lireCalendrierSMT({ impact = "high", days = 14 } = {}) {
  const url = `${API}?currency=USD,EUR,GBP,JPY,CHF,CAD,AUD,NZD&impact=${impact}&days=${days}&format=json`;
  const res = await fetch(url, { cache: "no-store", headers: { "User-Agent": "BELIEFX/1.0" }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`API calendrier ShowMyTrades : HTTP ${res.status}`);
  const json = await res.json();
  if (!Array.isArray(json.events) || json.events.length === 0) throw new Error("API calendrier ShowMyTrades : aucun événement");
  return json.events.filter((e) => e.impact !== "holiday").map(convertir);
}
