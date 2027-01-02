// GET /api/or-fondamental/macro : macro US (FRED) et publications récentes.
// Données publiques, mises en cache 1 h quand tout a répondu.
import { collecterMacro, publicationsRecentes } from "../../../../lib/or-macro.js";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const { macro, erreurs } = await collecterMacro();
  let publications = [];
  try {
    publications = await publicationsRecentes();
  } catch (e) {
    erreurs.push({ source: "Calendrier", message: e.message });
  }
  if (erreurs.length) console.error("[or-fondamental/macro] sources en échec :", JSON.stringify(erreurs));
  return Response.json(
    { macro, publications, erreurs },
    { status: macro.length || publications.length ? 200 : 502, headers: erreurs.length ? {} : { "Cache-Control": "public, s-maxage=3600" } }
  );
}
