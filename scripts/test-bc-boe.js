// scripts/test-bc-boe.js
//
// Verifie, HORS RESEAU, le cablage de la Bank of England dans le pipeline commun : libelles de sources,
// filtre de phrases, et non-regression Fed/ECB. Les phrases marquees "reelle" viennent des pages BoE du
// 17/12/2026 ; les autres sont des formulations d'essai.
//
// Usage : node scripts/test-bc-boe.js     (code de sortie 1 si un cas echoue)

import assert from "node:assert/strict";
import { libelleSource } from "../lib/bc-state/bc-etat-texte.js";
import { filtrerParagraphes } from "../lib/paragraph-filter-service.js";
import { mentionneNom, numeroterPaquet, verifierPreuves } from "../lib/bc-state/bc-preuves.js";

const SRC_BREEDEN = "https://www.bankofengland.co.uk/speech/2026/december/sarah-breeden-speech-at-the-society-of-professional-economists-annual-conference";
const SRC_PILL_PDF = "https://www.bankofengland.co.uk/-/media/boe/files/speech/2026/speech-given-by-huw-pill.pdf";
const SRC_FED = "https://www.federalreserve.gov/newsevents/speech/waller20261008a.htm";
const SRC_ECB = "https://www.ecb.europa.eu/press/key/date/2026/html/ecb.sp261204~b7cc128979.en.html";

let ok = 0;
const test = async (nom, fn) => { await fn(); ok++; console.log(`  ok  ${nom}`); };

await test("libelles BoE : resume MPC, interview du Gouverneur, minutes ; discours nomme et date par l'URL", () => {
  const etat = { banque: "BoE", referenceDateUtilisee: "2026-12-17" };
  assert.equal(libelleSource({ docId: "rs" }, etat).libelle, "Résumé de politique monétaire du MPC du 17 décembre 2026");
  assert.match(libelleSource({ docId: "rp" }, etat).libelle, /^Conférence de presse \/ interview du Gouverneur du 17 décembre 2026$/);
  assert.equal(libelleSource({ docId: "rm" }, etat).libelle, "Minutes du MPC");
  const d = libelleSource({ docId: "d1", source: SRC_BREEDEN, locuteur: "breeden", locuteurNom: "Breeden" }, etat);
  assert.equal(d.libelle, "Discours de Breeden — décembre 2026");
  assert.equal(d.url, SRC_BREEDEN);
  assert.match(libelleSource({ docId: "d2", source: SRC_PILL_PDF, locuteur: "pill", locuteurNom: "Pill" }, etat).libelle, /^Discours de Pill$/);
});

await test("non-regression : libelles Fed et ECB inchanges", () => {
  assert.equal(libelleSource({ docId: "rm" }, { banque: "Fed" }).libelle, "Minutes du FOMC");
  assert.match(libelleSource({ docId: "d1", source: SRC_FED, locuteur: "waller" }, { banque: "Fed" }).libelle, /^Discours de Waller/);
  assert.match(libelleSource({ docId: "d1", source: SRC_ECB, locuteur: "vujcic", locuteurNom: "Vujčić" }, { banque: "ECB" }).libelle, /^Discours de Vujčić — /);
  assert.match(libelleSource({ docId: "rm" }, { banque: "ECB" }).libelle, /BCE/);
});

await test("filtre BoE : decision et vote retenus, bruit ecarte", () => {
  const texte = [
    "At its meeting ending on 16 December 2026, the Monetary Policy Committee voted by a majority of 5-4 to maintain Bank Rate at 4%.", // reelle
    "Four members voted to increase Bank Rate by 0.25 percentage points, to 4.25%.", // type
    "Services price inflation remains elevated and second-round effects continue to be monitored.", // type
    "The Bank of England Museum is open on weekdays and the gift shop sells souvenirs.", // bruit
  ].join(" ");
  const retenues = filtrerParagraphes(texte, "BoE");
  assert.equal(retenues.length, 3, JSON.stringify(retenues));
  assert.ok(!retenues.some((p) => /Museum/.test(p)));
});

await test("preuves : un discours BoE avec locuteur est verifie comme celui de la Fed et de la BCE", () => {
  const paquet = {
    reference: { date: "2026-12-17", statement: ["The MPC voted by a majority of 5-4 to maintain Bank Rate at 4%."] },
    newDocuments: [{ categorie: "discours", date: "2026-12-20", source: SRC_BREEDEN, locuteur: "Breeden", documentFinal: ["Inflation risks remain to the upside."] }],
  };
  const num = numeroterPaquet(paquet);
  assert.equal(num.paquetNumerote.newDocuments[0].locuteur, "Breeden");
  const bon = verifierPreuves({ resume: "Breeden", preuves: [{ affirmation: "Breeden voit des risques d'inflation à la hausse.", ids: ["d1-s1"] }] }, num);
  assert.equal(bon.echecs.length, 0, JSON.stringify(bon.echecs));
  const mauvais = verifierPreuves({ resume: "", preuves: [{ affirmation: "Breeden défend une baisse des taux.", ids: ["rs-s1"] }] }, num);
  assert.ok(mauvais.echecs.length > 0);
  assert.equal(mentionneNom("selon Breeden, le risque", "breeden"), true);
});

console.log(`\n${ok} tests OK`);
