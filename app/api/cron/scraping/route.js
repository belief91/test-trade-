// Ancien scraping TradingEconomics via Render : désactivé, il vidait la table CentralBankCalendar.
// La synchronisation est faite par /api/central-bank-calendar (API ShowMyTrades).
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ success: true, desactive: true });
}
