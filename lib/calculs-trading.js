const n = (v) => Number(v);

export function drawdown(sommet, actuel) {
  const p = (n(sommet) - n(actuel)) / n(sommet);
  if (!(p >= 0 && p < 1)) return null;
  return { drawdown: p * 100, gainRequis: (p / (1 - p)) * 100 };
}

export function profit({ paire, sens, entree, sortie, lots, tauxUsd }) {
  const q = paire.slice(-3);
  const pip = q === "JPY" ? 0.01 : 0.0001;
  const ecart = (n(sortie) - n(entree)) * (sens === "vente" ? -1 : 1);
  // tauxUsd : valeur en USD d'une unité de la devise de cotation (auto si USD en cotation ou en base)
  const taux = q === "USD" ? 1 : paire.startsWith("USD") ? 1 / n(sortie) : n(tauxUsd);
  const unites = n(lots) * 100000;
  if (!(n(entree) > 0 && n(sortie) > 0 && unites > 0 && taux > 0)) return null;
  return { pips: ecart / pip, valeurPip: pip * unites * taux, resultat: ecart * unites * taux };
}

export function levier({ lots, prixBaseUsd, levierBroker, solde }) {
  const notionnel = n(lots) * 100000 * n(prixBaseUsd);
  if (!(notionnel > 0 && n(levierBroker) > 0 && n(solde) > 0)) return null;
  return { notionnel, marge: notionnel / n(levierBroker), levierEffectif: notionnel / n(solde) };
}

// Monte-Carlo à graine fixe : probabilité d'atteindre la perte maximale tolérée.
export function risqueDeRuine({ winRate, ratio, risque, seuil, trades }) {
  const p = n(winRate) / 100, r = n(ratio), f = n(risque) / 100, s = 1 - n(seuil) / 100, t = Math.min(n(trades), 2000);
  if (!(p > 0 && p < 1 && r > 0 && f > 0 && f < 1 && s >= 0 && s < 1 && t > 0)) return null;
  let graine = 42, ruines = 0;
  const alea = () => (graine = (graine * 48271) % 2147483647) / 2147483647;
  const essais = 5000;
  for (let i = 0; i < essais; i++) {
    let capital = 1;
    for (let k = 0; k < t; k++) {
      capital *= alea() < p ? 1 + f * r : 1 - f;
      if (capital <= s) { ruines++; break; }
    }
  }
  return { probabilite: (ruines / essais) * 100 };
}
