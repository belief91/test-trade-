// GET /api/or-fondamental/biais : biais du jour + prompt prêt à copier.
// Protégée par middleware.js (session connectée).
import { biaisDuJour, construirePromptOr } from "../../../../lib/or-synthese.js";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const r = await biaisDuJour();
    const { donnees, banques, ...resume } = r;
    return Response.json({ ...resume, prompt: construirePromptOr(r) });
  } catch (err) {
    console.error("[or-fondamental/biais] erreur :", err);
    return Response.json({ error: "Biais indisponible" }, { status: 500 });
  }
}
