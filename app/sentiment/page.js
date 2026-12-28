// Widget officiel Dukascopy (SWFX Sentiment Index), gratuit pour les sites web.
// https://www.dukascopy.com/trading-tools/widgets/quotes/realtime_sentiment_index
const config = {
  type: "realtime_sentiment_index",
  params: {
    liquidity: "consumers", type: "swfx", sort: "instrument", order: "asc",
    showPairs: true, showCurrencies: true, availableInstruments: "l:",
    availableCurrencies: ["AUD", "CAD", "CHF", "GBP", "JPY", "NZD", "USD", "EUR", "XAU"],
    width: "100%", height: "700", adv: "popup", lang: "en",
  },
};
const html = `<!DOCTYPE html><html><body style="margin:0"><script>DukascopyApplet=${JSON.stringify(config)};</script><script src="https://freeserv-static.dukascopy.com/2.0/core.js"></script></body></html>`;

export const metadata = { title: "Sentiment de marché — BELIEFX" };

export default function SentimentPage() {
  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "1.5rem 1rem" }}>
      <h2 style={{ marginTop: 0 }}>Sentiment de marché</h2>
      <p style={{ color: "var(--muted)", fontSize: 13 }}>Positions longues moins courtes sur la place SWFX (Dukascopy), et non l'ensemble du marché forex.</p>
      {/* sans allow-same-origin : le script tiers n'accède ni à la page ni à la session */}
      <iframe title="SWFX Sentiment Index" srcDoc={html} sandbox="allow-scripts allow-popups" style={{ width: "100%", height: 720, border: 0 }} />
      <a href="https://www.dukascopy.com/swiss/french/marketwatch/sentiment/" target="_blank" rel="noopener">Ouvrir sur Dukascopy</a>
    </div>
  );
}
