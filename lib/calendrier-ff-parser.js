// Complément ForexFactory (JSON { evenements: [...] }) : sert uniquement à combler les trous de l'archive.
// Heures de l'export : New York (vérifié sur les décisions RBA et les chiffres NZ). Converties en GMT+3.
const G8 = new Set(["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD"]);
const JOURS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MOIS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const valeur = (v) => (v == null || v === "—" ? "" : String(v).trim());
const formaterDate = (d) =>
  `${JOURS[d.getUTCDay()]} ${MOIS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, "0")} ${d.getUTCFullYear()}`;

// Décalage New York -> GMT+3 : 7 h pendant l'heure d'été américaine, 8 h sinon.
function decalage(an, mois, jour) {
  const dimanche = (m, rang) => 1 + ((7 - new Date(Date.UTC(an, m, 1)).getUTCDay()) % 7) + 7 * (rang - 1);
  const t = Date.UTC(an, mois, jour);
  return t >= Date.UTC(an, 2, dimanche(2, 2)) && t < Date.UTC(an, 10, dimanche(10, 1)) ? 7 : 8;
}

export function parserCalendrierFF(texte) {
  const evenements = [];
  const stats = { lignes: 0, horsG8: 0, sansDate: 0, sansHeure: 0, impactInconnu: 0 };

  for (const e of JSON.parse(texte).evenements || []) {
    stats.lignes++;
    if (!G8.has(e.devise)) { stats.horsG8++; continue; }
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e.date || "");
    if (!m || !e.evenement) { stats.sansDate++; continue; }
    const [an, mois, jour] = [+m[1], +m[2] - 1, +m[3]];
    const h = /^(\d{1,2}):(\d{2})(am|pm)$/i.exec(e.heure || "");
    let date = new Date(Date.UTC(an, mois, jour));
    let heureGmt3 = "";
    if (h) {
      const heure = (+h[1] % 12) + (h[3].toLowerCase() === "pm" ? 12 : 0);
      date = new Date(Date.UTC(an, mois, jour, heure + decalage(an, mois, jour), +h[2]));
      heureGmt3 = `${String(date.getUTCHours()).padStart(2, "0")}:${h[2]}`;
    } else stats.sansHeure++;
    stats.impactInconnu++;
    evenements.push({
      date: formaterDate(date), heureGmt3, devise: e.devise, evenement: e.evenement,
      reel: valeur(e.actual), precedent: valeur(e.precedent), consensus: valeur(e.prevision),
      prevision: "", impact: "Non vérifié",
    });
  }
  return { evenements, stats };
}

/** Ne garde que les couples devise + jour absents de l'archive (les intitulés diffèrent d'une source à l'autre). */
export function seulementLesTrous(archive, nouveaux) {
  const cle = (e) => `${e.devise}|${new Date(e.date).toDateString()}`;
  const couverts = new Set(archive.map(cle));
  return nouveaux.filter((e) => !couverts.has(cle(e)));
}
