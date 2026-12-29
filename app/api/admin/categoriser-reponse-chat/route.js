// MÉTHODE GRATUITE. Accès contrôlé par middleware.js (session ou CRON_SECRET).
import { NextResponse } from "next/server";
import { traiterReponseChat } from "../../../../lib/categorisation-reponse-service";

export const maxDuration = 30;

export async function POST(request) {
  try {
    const body = await request.json();
    const { texteReponse } = body;

    if (!texteReponse || typeof texteReponse !== "string") {
      return NextResponse.json(
        { success: false, error: "Champ 'texteReponse' manquant ou invalide dans le body" },
        { status: 400 }
      );
    }

    const rapport = await traiterReponseChat(texteReponse);
    return NextResponse.json({ success: true, ...rapport });
  } catch (error) {
    console.error("Erreur catégorisation réponse chat :", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
