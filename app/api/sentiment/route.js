// Sentiment de la communauté Myfxbook (API officielle). https://www.myfxbook.com/api
// Sessions liées à l'IP : login + lecture + logout dans le même appel.
// Cache 15 min (quota gratuit : 100 lectures / 24 h), erreurs comprises.
import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";

export const dynamic = "force-dynamic";

const API = "https://www.myfxbook.com/api";

async function appel(chemin) {
  const res = await fetch(`${API}/${chemin}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Myfxbook : HTTP ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`Myfxbook : ${json.message}`);
  return json;
}

const lire = unstable_cache(
  async () => {
    try {
      const identifiants = new URLSearchParams({ email: process.env.MYFXBOOK_EMAIL, password: process.env.MYFXBOOK_PASSWORD });
      const { session } = await appel(`login.json?${identifiants}`);
      const s = session.includes("%") ? session : encodeURIComponent(session);
      try {
        const { symbols } = await appel(`get-community-outlook.json?session=${s}`);
        const data = symbols.map((x) => ({ paire: x.name, acheteurs: x.longPercentage, vendeurs: x.shortPercentage }));
        return { success: true, majA: new Date().toISOString(), data };
      } finally {
        await appel(`logout.json?session=${s}`).catch(() => {});
      }
    } catch (error) {
      console.error("Sentiment :", error.message);
      return { success: false, error: error.message };
    }
  },
  ["sentiment-myfxbook"],
  { revalidate: 900 }
);

export async function GET() {
  if (!process.env.MYFXBOOK_EMAIL || !process.env.MYFXBOOK_PASSWORD) {
    return NextResponse.json({ success: false, error: "MYFXBOOK_EMAIL / MYFXBOOK_PASSWORD absents dans Vercel" }, { status: 503 });
  }
  const resultat = await lire();
  return NextResponse.json(resultat, { status: resultat.success ? 200 : 502 });
}
