// Cablage de la SNB dans le pipeline commun (hors reseau). Phrases reelles du 10/12/2026.
// Usage : node scripts/test-bc-snb.js
import assert from "node:assert/strict";
import { libelleSource } from "../lib/bc-state/bc-etat-texte.js";
import { BANQUES_BASE_COMPLETE } from "../lib/bc-state/bc-contexte-reference.js";
import { filtrerParagraphes } from "../lib/paragraph-filter-service.js";

const etat = { banque: "SNB", referenceDateUtilisee: "2026-12-10" };
assert.equal(libelleSource({ docId: "rs" }, etat).libelle, "Communiqué de décision de la BNS du 10 décembre 2026");
const src = "https://www.snb.ch/en/publications/communication/speeches/2026/ref_20261105_msl";
assert.equal(libelleSource({ docId: "d1", source: src, locuteur: "Schlegel" }, etat).libelle, "Discours de Schlegel — 5 novembre 2026");
const phrases = filtrerParagraphes(
  "The Swiss National Bank is leaving the SNB policy rate unchanged at 0%. " +
  "The SNB is also willing to be active in the foreign exchange market as necessary to ensure appropriate monetary conditions. " +
  "The SNB is closely monitoring the ongoing development of inflationary pressure.", "SNB");
assert.equal(phrases.length, 3);
assert.ok(BANQUES_BASE_COMPLETE.includes("SNB"));
console.log("3/3 tests reussis");
