// app/api/cron/bc-state/[banque]/route.js
//
// Meme traitement que /api/cron/bc-state?banque=X, avec la banque dans le chemin : utilise par les
// crons Vercel (vercel.json). L'authentification CRON_SECRET reste celle de la route d'origine.

import { GET as traiter } from "../route";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const url = new URL(request.url);
  url.searchParams.set("banque", params.banque);
  return traiter(new Request(url, { headers: request.headers }));
}
