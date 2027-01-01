// lib/or-banques-centrales.js
// Réserves d'or des banques centrales : FMI, dataset "International Liquidity" (IL),
// indicateur RGV_REVS en onces troy. Réutilisation avec attribution au FMI ;
// un usage commercial demande son autorisation (copyright@imf.org).

export const PAYS = {
  CHN: "Chine", POL: "Pologne", IND: "Inde", TUR: "Turquie", KAZ: "Kazakhstan", UZB: "Ouzbékistan",
  CZE: "Tchéquie", SGP: "Singapour", BRA: "Brésil", RUS: "Russie", USA: "États-Unis", DEU: "Allemagne",
};

// lastNObservations : un filtre startPeriod a renvoyé une réponse vide lors des essais.
const URL_FMI = `https://api.imf.org/external/sdmx/2.1/data/IL/${Object.keys(PAYS).join("+")}.RGV_REVS.FTO.M?lastNObservations=25`;
const ONCES_PAR_TONNE = 32150.7466;

export function parserFMI(xml) {
  const parPays = {};
  for (const [, attributs, corps] of String(xml).matchAll(/<Series\b([^>]*)>([\s\S]*?)<\/Series>/g)) {
    const code = attributs.match(/COUNTRY="([A-Z]{3})"/)?.[1];
    if (!PAYS[code]) continue;
    const obs = [];
    for (const [, balise] of corps.matchAll(/<Obs\b([^>]*)\/>/g)) {
      const mois = balise.match(/TIME_PERIOD="(\d{4})-M(\d{2})"/);
      const valeur = Number(balise.match(/OBS_VALUE="([^"]+)"/)?.[1]);
      if (mois && valeur > 0) obs.push([`${mois[1]}-${mois[2]}-01`, valeur]);
    }
    if (obs.length) parPays[code] = obs.sort((a, b) => a[0].localeCompare(b[0]));
  }
  if (!Object.keys(parPays).length) throw new Error("réponse FMI sans série exploitable");
  return parPays;
}

export async function collecterBanquesCentrales() {
  const res = await fetch(URL_FMI, { cache: "no-store", signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parserFMI(await res.text());
}

export function resumerBanquesCentrales(parPays, maintenant = new Date()) {
  return Object.entries(PAYS)
    .filter(([code]) => parPays?.[code]?.length)
    .map(([code, pays]) => {
      const obs = parPays[code];
      const [date, onces] = obs[obs.length - 1];
      const parDate = new Map(obs);
      // Variation en tonnes, par mois calendaire : null si le mois de référence manque.
      const variation = (n) => {
        const d = new Date(`${date}T00:00:00Z`);
        d.setUTCMonth(d.getUTCMonth() - n);
        const ref = parDate.get(d.toISOString().slice(0, 10));
        return ref === undefined ? null : +((onces - ref) / ONCES_PAR_TONNE).toFixed(1);
      };
      return {
        code,
        pays,
        mois: date.slice(0, 7),
        tonnes: +(onces / ONCES_PAR_TONNE).toFixed(1),
        variation1m: variation(1),
        variation3m: variation(3),
        variation12m: variation(12),
        // Publication avec 1 à 2 mois de délai : au-delà de 4 mois, donnée périmée.
        perime: maintenant - new Date(`${date}T00:00:00Z`) > 124 * 86400000,
      };
    });
}
