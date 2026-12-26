// Parseur d'une page calendrier TradingEconomics enregistrée depuis un navigateur.
import * as cheerio from "cheerio";

const ISO = { US: "USD", GB: "GBP", EA: "EUR", EU: "EUR", JP: "JPY", CA: "CAD", AU: "AUD", NZ: "NZD", CH: "CHF" };
const JOUR = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s+[A-Za-z]+\s+\d{1,2}\s+\d{4}/i;
const JOURS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MOIS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function dateDepuisClasse(classe) {
  const m = /(?:^|\s)(\d{4})-(\d{2})-(\d{2})(?:\s|$)/.exec(classe || "");
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return `${JOURS[d.getUTCDay()]} ${MOIS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, "0")} ${m[1]}`;
}

function en24h(h) {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec((h || "").trim());
  if (!m) return (h || "").trim();
  const heure = (Number(m[1]) % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0);
  return `${String(heure).padStart(2, "0")}:${m[2]}`;
}

export function parserCalendrierTE(html) {
  const $ = cheerio.load(html);
  const evenements = [];
  const stats = { lignes: 0, horsG8: 0, impactInferieur: 0, impactInconnu: 0, sansDate: 0 };
  let dateEntete = null;

  $("tr").each((_, row) => {
    const texte = $(row).text().replace(/\s+/g, " ").trim();
    const entete = JOUR.exec(texte);
    if (entete) { dateEntete = entete[0]; return; }

    const evenement = $(row).attr("data-event");
    if (!evenement) return;
    stats.lignes++;

    const devise = ISO[$(row).find("td.calendar-iso").first().text().trim()];
    if (!devise) { stats.horsG8++; return; }

    const celluleDate = $(row).find("td").filter((_, td) => dateDepuisClasse($(td).attr("class")) !== null).first();
    const date = dateEntete || dateDepuisClasse(celluleDate.attr("class"));
    if (!date) { stats.sansDate++; return; }

    const span = celluleDate.find("span").first();
    const niveau = /calendar-date-([123])/.exec(span.attr("class") || "");
    if (niveau && niveau[1] !== "3") { stats.impactInferieur++; return; }
    if (!niveau) stats.impactInconnu++;

    const cellules = $(row).find("td.calendar-item");
    const precedent = cellules.eq(2).clone();
    precedent.find('[id="revised"]').remove();

    evenements.push({
      date,
      heureGmt3: en24h(span.length ? span.text() : celluleDate.text()),
      devise,
      evenement,
      reel: cellules.eq(1).text().trim(),
      precedent: precedent.text().trim(),
      consensus: cellules.eq(3).text().trim(),
      prevision: cellules.eq(4).text().trim(),
      impact: niveau ? "Fort (3/3)" : "Non vérifié",
    });
  });

  return { evenements, stats };
}
