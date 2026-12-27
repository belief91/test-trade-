// Volet « interventions de change » de la SNB (hors reseau). Phrases reelles du 10/12/2026.
// Usage : node scripts/test-bc-change.js
import assert from "node:assert/strict";
import { assemblerPaquet, VERSION_PREUVES_ETABLIES } from "../lib/bc-state/bc-daily-package.js";
import { champsChange, citationsChange, completerVue, VERSION_CHANGE } from "../lib/bc-state/bc-change.js";
import { construireContexteDepuisEtat } from "../lib/bc-state/bc-contexte.js";
import { filtrerParagraphes } from "../lib/paragraph-filter-service.js";

let ok = 0;
const test = (nom, fn) => { fn(); ok++; console.log(`  ok  ${nom}`); };
const FX = "The SNB is also willing to be active in the foreign exchange market as necessary to ensure appropriate monetary conditions.";
const reference = {
  referenceDate: "2026-12-10T08:30:00Z",
  statement: { hash: "s", documentFinal: ["The SNB is leaving the policy rate unchanged at 0%.", FX] },
  presseConference: { hash: "p", documentFinal: [FX] },
};
const bulletin = { hash: "b", categorie: "monetaryPolicyReport", pubDate: "2026-12-16T14:00:00Z", documentFinal: ["Inflation had risen."], source: "x" };
const ancien = {
  referenceDateUtilisee: reference.referenceDate, preuvesEtablies: [], versionPreuvesEtablies: VERSION_PREUVES_ETABLIES,
  documentsAnalyses: ["p", "b"], positionActuelle: { taux: "0%" },
};
const paquet = (banque, etatPrecedent) => assemblerPaquet({ banque, reference, etatPrecedent, documents: [bulletin] });

test("le filtre garde la phrase sur le change", () => assert.equal(filtrerParagraphes(FX, "SNB").length, 1));
test("citations exactes, sans doublon", () => assert.deepEqual(citationsChange(reference.statement && { statement: reference.statement.documentFinal, presseConference: [FX] }), [{ texte: FX, origine: "statement" }]));
test("etat SNB sans volet change : tout est relu une fois, puis plus rien", () => {
  const p = paquet("SNB", ancien);
  assert.equal(p.meta.referenceEnvoyeeEnEntier, true);
  assert.equal(p.newDocuments.length, 1);
  assert.equal(paquet("SNB", { ...ancien, versionChange: VERSION_CHANGE }), null);
});
test("les autres banques ne sont pas relancees", () => assert.equal(paquet("Fed", ancien), null));
test("le texte exact est ecrit meme si l'IA oublie le change ; l'ancien texte est conserve", () => {
  const ref = paquet("SNB", ancien).reference;
  const c = champsChange({ banque: "SNB", reference: ref, positionActuelle: { taux: "0%" }, precedent: null, referenceComplete: true });
  assert.equal(c.interventionsChange[0].texte, FX);
  const suite = champsChange({ banque: "SNB", reference: { keySignals: "x" }, positionActuelle: { taux: "0%" }, precedent: { change: "Disposee a intervenir", citations: c.interventionsChange }, referenceComplete: false });
  assert.equal(suite.positionActuelle.change, "Disposee a intervenir");
  assert.equal(suite.interventionsChange.length, 1);
  assert.deepEqual(champsChange({ banque: "Fed", reference: ref, referenceComplete: true }), {});
});
test("affichage et synthese quotidienne", () => {
  const etat = { banque: "SNB", biais: "Neutre", conviction: "Modérée", positionActuelle: { taux: "0%", change: "Disposee a intervenir" }, interventionsChange: [{ texte: FX }] };
  const vue = completerVue({ position: [], preuvesAnalyse: [{ extraits: [{ libelle: "Document", url: "https://www.snb.ch/en/publications/quarterly-bulletin/2026/q4" }] }] }, etat);
  assert.deepEqual(vue.position.map((l) => l.libelle), ["Interventions de change", "Texte exact de la BNS sur le change"]);
  assert.equal(vue.preuvesAnalyse[0].extraits[0].libelle, "Bulletin trimestriel de la BNS");
  assert.match(construireContexteDepuisEtat(etat).regimeActuel, /Interventions de change/);
});
console.log(`${ok}/6 tests reussis`);
