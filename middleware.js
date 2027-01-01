// Protege les routes declenchees a la main (scraping, ecritures) :
// session Back4App valide (cookie pose par AuthGate) ou CRON_SECRET.
import { NextResponse } from "next/server";

export const config = {
  matcher: [
    "/api/admin/assembler-json-jour",
    "/api/admin/categoriser-reponse-chat",
    "/api/central-bank-calendar/import",
    "/api/pipeline/run",
    "/api/cron/central-bank-migrer-archive",
    "/api/or-fondamental/donnees",
    "/api/or-fondamental/biais",
  ],
};

async function sessionValide(token) {
  const base = (process.env.NEXT_PUBLIC_PARSE_SERVER_URL || "https://parseapi.back4app.com/").replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/users/me`, {
      headers: {
        "X-Parse-Application-Id": process.env.NEXT_PUBLIC_PARSE_APP_ID || "",
        "X-Parse-Javascript-Key": process.env.NEXT_PUBLIC_PARSE_JS_KEY || "",
        "X-Parse-Session-Token": token,
      },
      cache: "no-store",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function middleware(request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") === `Bearer ${secret}`) return NextResponse.next();

  const token = request.cookies.get("bx_session")?.value;
  if (token && (await sessionValide(decodeURIComponent(token)))) {
    // La route d'import attend le secret : on l'ajoute côté serveur pour une session valide.
    const headers = new Headers(request.headers);
    if (secret) headers.set("authorization", `Bearer ${secret}`);
    return NextResponse.next({ request: { headers } });
  }

  return NextResponse.json({ error: "Non autorisé : reconnecte-toi puis réessaie." }, { status: 401 });
}
