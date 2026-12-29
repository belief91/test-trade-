// MÉTHODE GRATUITE. Accès contrôlé par middleware.js (session ou CRON_SECRET).
import { NextResponse } from "next/server";
import { assemblerDocumentDuJour } from "../../../../lib/assemblage-manuel-service";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const maxDuration = 30;

export async function GET() {
  try {
    const { dateStr, promptComplet } = await assemblerDocumentDuJour();

    return new NextResponse(JSON.stringify({ dateStr, promptComplet }, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="beliefx-assemblage-${dateStr}.json"`,
      },
    });
  } catch (error) {
    console.error("Erreur assemblage document du jour :", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
