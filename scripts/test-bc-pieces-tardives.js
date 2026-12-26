// scripts/test-bc-pieces-tardives.js — minutes ingerees en retard (hors reseau). Usage : node scripts/test-bc-pieces-tardives.js
import assert from "node:assert/strict";
import { assemblerPaquet, VERSION_PREUVES_ETABLIES } from "../lib/bc-state/bc-daily-package.js";

for (const banque of ["Fed", "BoC"]) {
  const reference = {
    referenceDate: "Wed, 09 Dec 2026 14:45:00 GMT",
    statement: { hash: "s", documentFinal: ["a"] },
    presseConference: { hash: "p", documentFinal: ["b"], pubDate: "Wed, 09 Dec 2026 15:30:00 GMT" },
    minutes: { hash: "m", documentFinal: ["c"], pubDate: "Wed, 23 Dec 2026 18:30:00 GMT" },
  };
  // etat ecrit le 25/12, APRES la publication des minutes, sans les avoir vues
  const etat = {
    referenceDateUtilisee: reference.referenceDate, updatedAt: "2026-12-25T22:58:00Z",
    preuvesEtablies: [], versionPreuvesEtablies: VERSION_PREUVES_ETABLIES, documentsAnalyses: ["p"],
  };
  const paquet = assemblerPaquet({ banque, reference, etatPrecedent: etat, documents: [] });
  assert.deepEqual(paquet.reference.minutes, ["c"], banque);
  assert.deepEqual(paquet.meta.documentsAnalysesCumul, ["p", "m"], banque);
  // au passage suivant : plus rien a envoyer, pas de nouvel appel IA
  assert.equal(assemblerPaquet({ banque, reference, etatPrecedent: { ...etat, documentsAnalyses: paquet.meta.documentsAnalysesCumul }, documents: [] }), null, banque);
}
console.log("pièces tardives : tous les tests OK");
