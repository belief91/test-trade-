// Dernier fichier R2 disponible d'un module (dates GMT+3) : la collecte du jour
// peut ne pas avoir encore tourne quand on genere le document a la main.
import { lireJSONDepuisR2 } from "./r2-client";

export async function lireRecent(nomModule, joursMax) {
  for (let age = 0; age <= joursMax; age++) {
    const date = new Date(Date.now() + 3 * 3600 * 1000 - age * 86400000).toISOString().slice(0, 10);
    try {
      return { date, age, donnees: await lireJSONDepuisR2(`raw/${date}/${nomModule}.json`) };
    } catch (e) {
      if (e?.name !== "NoSuchKey") throw e;
    }
  }
  return { date: null, age: null, donnees: null };
}
