// lib/or-journal.js
// Journal des biais publiés : une entrée par jour, jamais réécrite. C'est le seul
// test qui ne peut pas être influencé par la connaissance du passé.
import { biaisDuJour } from "./or-synthese.js";
import { VARIANTE_ACTIVE, indexAvant } from "./or-biais.js";
import { lireJSONDepuisR2, ecrireJSONDansR2 } from "./r2-client";

const CLE = "database/or-fondamental/journal-biais.json";

export async function lireJournal() {
  try {
    return await lireJSONDepuisR2(CLE);
  } catch (e) {
    if (e.name === "NoSuchKey") return [];
    throw e;
  }
}

export async function noterBiais() {
  const journal = await lireJournal();
  const r = await biaisDuJour();
  if (journal.some((l) => l.date === r.date) || r.biais === "INDETERMINE") return r.biais;
  const prix = r.donnees.prix.at(-1) || [null, null];
  journal.push({ date: r.date, biais: r.biais, score: r.score, variante: VARIANTE_ACTIVE, prix: prix[1], datePrix: prix[0] });
  await ecrireJSONDansR2(CLE, journal);
  return r.biais;
}

// Résultat à 20 publications du cours après la date du biais.
export function evaluerJournal(journal, prix, h = 20) {
  return journal.map((l) => {
    const entree = indexAvant(prix, l.date) + 1;
    if (entree <= 0 || entree + h >= prix.length) return { ...l, resultat: "En attente" };
    const sens = Math.sign(prix[entree + h][1] - prix[entree][1]);
    if (l.biais === "NEUTRE") return { ...l, resultat: "Neutre" };
    return { ...l, resultat: sens === (l.biais === "HAUSSIER" ? 1 : -1) ? "Juste" : "Faux" };
  });
}
