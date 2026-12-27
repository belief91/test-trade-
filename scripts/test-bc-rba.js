// Verifie, HORS RESEAU, le cablage de la RBA dans le pipeline commun : libelles, filtre, base de reference.
// Les phrases « reelles » viennent du communique et de la conference de presse du 08/12/2026.
// Usage : node scripts/test-bc-rba.js

import assert from "node:assert/strict";
import { libelleSource } from "../lib/bc-state/bc-etat-texte.js";
import { BANQUES_BASE_COMPLETE } from "../lib/bc-state/bc-contexte-reference.js";
import { filtrerParagraphes } from "../lib/paragraph-filter-service.js";

let ok = 0;
const test = (nom, fn) => { fn(); ok++; console.log(`  ok  ${nom}`); };

test("libelles RBA et discours nomme/date", () => {
  const etat = { banque: "RBA", referenceDateUtilisee: "2026-12-08" };
  assert.equal(libelleSource({ docId: "rs" }, etat).libelle, "Communiqué de décision de la RBA du 8 décembre 2026");
  const src = "https://www.rba.gov.au/speeches/2026/sp-ag-2026-12-15.html";
  assert.equal(libelleSource({ docId: "d1", source: src, locuteur: "Kent" }, etat).libelle, "Discours de Kent — 15 décembre 2026");
});
test("filtre : la phrase de decision et l'orientation sont retenues, le bruit non", () => {
  const phrases = filtrerParagraphes(
    "At its meeting today, the Board decided to leave the cash rate target unchanged at 4.85 per cent. " +
    "We think that we are restrictive now. Wishing you all a great Christmas and New Year.", "RBA");
  assert.equal(phrases.length, 2);
});
test("base de reference complete activee", () => assert.ok(BANQUES_BASE_COMPLETE.includes("RBA")));
console.log(`${ok}/3 tests reussis`);
