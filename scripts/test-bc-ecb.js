// scripts/test-bc-ecb.js
//
// Verifie, HORS RESEAU, ce qui rend la BCE exploitable par le pipeline commun :
// locuteur de bout en bout, verification des noms (accents), libelles par banque,
// filtre de phrases et non-regression Fed. Les URL/titres viennent du flux reel
// ecb.europa.eu/rss/press.xml du 18/12/2026 ; les phrases de test sont des
// formulations types (marquees "type") et non des citations.
//
// Usage : node scripts/test-bc-ecb.js     (code de sortie 1 si un cas echoue)

import assert from "node:assert/strict";
import { executerFlux } from "../lib/bc-state/bc-flux.js";
import { mentionneNom, numeroterPaquet, verifierPreuves, extraireLocuteur } from "../lib/bc-state/bc-preuves.js";
import { libelleSource } from "../lib/bc-state/bc-etat-texte.js";
import { filtrerParagraphes } from "../lib/paragraph-filter-service.js";

const SRC_VUJCIC = "https://www.ecb.europa.eu/press/key/date/2026/html/ecb.sp261204~b7cc128979.en.html";
const SRC_LANE = "https://www.ecb.europa.eu/press/key/date/2026/html/ecb.sp261202_1~29936d0754.en.html";
const SRC_FED = "https://www.federalreserve.gov/newsevents/speech/waller20261008a.htm";

let ok = 0;
const test = async (nom, fn) => { await fn(); ok++; console.log(`  ok  ${nom}`); };

await test("mentionneNom : accents, casse, limites de mot Unicode", () => {
  assert.equal(mentionneNom("Vujčić a souligné le risque", "vujcic"), true);
  assert.equal(mentionneNom("Vujcic a souligné", "vujcic"), true);
  assert.equal(mentionneNom("selon Lane, l'inflation", "lane"), true);
  assert.equal(mentionneNom("les plans de la planification", "lane"), false);
  assert.equal(mentionneNom("Lanes", "lane"), false);
  assert.equal(mentionneNom("l'avis de Waller.", "waller"), true); // Fed : inchange
  assert.equal(extraireLocuteur(SRC_FED), "waller"); // Fed : inchange
  assert.equal(extraireLocuteur(SRC_VUJCIC), null); // BCE : rien dans l'URL, d'ou le champ locuteur
});

await test("flux : le locuteur circule (principal + autres) ; Fed sans locuteur = entree inchangee", async () => {
  const scraperECB = async (banque, categorie) =>
    categorie === "discours"
      ? { texte: "t1", pubDate: "d1", source: SRC_VUJCIC, locuteur: "Vujčić", autres: [{ texte: "t2", pubDate: "d2", source: SRC_LANE, locuteur: "Lane" }] }
      : { texte: "x", pubDate: "d", source: "s" };
  const entrees = [];
  await executerFlux("ECB", { scraper: scraperECB, filtrer: (t) => [t], ingerer: async (b, e) => entrees.push(...e), categories: ["discours", "statement"] });
  const disc = entrees.filter((e) => e.categorie === "discours");
  assert.deepEqual(disc.map((e) => e.locuteur), ["Vujčić", "Lane"]);
  assert.ok(!("locuteur" in entrees.find((e) => e.categorie === "statement")));

  const fed = [];
  await executerFlux("Fed", { scraper: async () => ({ texte: "x", pubDate: "d", source: SRC_FED }), filtrer: (t) => [t], ingerer: async (b, e) => fed.push(...e), categories: ["discours"] });
  assert.ok(fed.every((e) => !("locuteur" in e)));
});

const paquet = (docs) => ({ reference: { date: "2026-12-17", statement: ["The Governing Council decided to raise the three key ECB interest rates."] }, newDocuments: docs });
const ia = (affirmation, ids, resume = "") => ({ resume, preuves: [{ affirmation, ids }] });

await test("paquet IA : locuteur BCE visible et verifie ; paquet Fed inchange", () => {
  const ecb = numeroterPaquet(paquet([
    { categorie: "discours", date: "2026-12-04", source: SRC_VUJCIC, locuteur: "Vujčić", documentFinal: ["Inflation risks remain tilted to the upside."] },
  ]));
  assert.equal(ecb.paquetNumerote.newDocuments[0].locuteur, "Vujčić");
  const fed = numeroterPaquet(paquet([
    { categorie: "discours", date: "2026-10-08", source: SRC_FED, documentFinal: ["I support holding rates steady."] },
  ]));
  assert.ok(!("locuteur" in fed.paquetNumerote.newDocuments[0]), "le paquet Fed ne doit pas changer");

  // attribution correcte : "Vujčić" + phrase de SON discours -> valide
  const bon = verifierPreuves(ia("Vujčić voit des risques d'inflation orientés à la hausse.", ["d1-s1"], "Vujčić"), ecb);
  assert.equal(bon.echecs.length, 0, JSON.stringify(bon.echecs));
  assert.equal(bon.preuvesResolues[0].extraits[0].locuteurNom, "Vujčić");
  // attribution SANS preuve de son discours (ici preuve = statement) -> refusee, accent ou non
  const mauvais = verifierPreuves(ia("Vujcic défend une pause.", ["rs-s1"]), ecb);
  assert.ok(mauvais.echecs.length > 0);
  // nom cite hors champ preuves sans etayage -> refuse (verif 4)
  const horsChamp = verifierPreuves({ resume: "Lane et Vujčić divergent.", preuves: [{ affirmation: "Le Conseil a relevé les taux.", ids: ["rs-s1"] }] }, ecb);
  assert.ok(horsChamp.echecs.some((e) => /vujcic/.test(e.raison)), JSON.stringify(horsChamp.echecs));
});

await test("libelles : BCE par banque, discours BCE avec nom et date, Fed inchange", () => {
  const etatFed = { banque: "Fed", referenceDateUtilisee: "2026-10-28" };
  const etatEcb = { banque: "ECB", referenceDateUtilisee: "2026-12-17" };
  assert.equal(libelleSource({ docId: "rm" }, etatFed).libelle, "Minutes du FOMC");
  assert.equal(libelleSource({ docId: "rs" }, etatFed).libelle.startsWith("Statement officiel"), true);
  assert.match(libelleSource({ docId: "rm" }, etatEcb).libelle, /BCE/);
  assert.match(libelleSource({ docId: "rs" }, etatEcb).libelle, /^Communiqué de décision/);
  const l = libelleSource({ docId: "d1", source: SRC_VUJCIC, locuteur: "vujcic", locuteurNom: "Vujčić" }, etatEcb);
  assert.match(l.libelle, /^Discours de Vujčić — /);
  assert.equal(l.url, SRC_VUJCIC);
  const f = libelleSource({ docId: "d2", source: SRC_FED, locuteur: "waller" }, etatFed);
  assert.match(f.libelle, /^Discours de Waller/);
});

await test("filtre ECB : signaux de politique monetaire retenus, bruit ecarte", () => {
  const texte = [
    "The Governing Council will continue to follow a data-dependent and meeting-by-meeting approach.", // type
    "The Governing Council decided to raise the three key ECB interest rates by 25 basis points.", // type
    "Negotiated wages and the ECB wage tracker point to easing labour cost pressures.", // type
    "The weather in Aosta was pleasant and the dinner was served at eight.", // bruit
  ].join(" ");
  const retenues = filtrerParagraphes(texte, "ECB");
  assert.equal(retenues.length, 3, JSON.stringify(retenues));
  assert.ok(!retenues.some((p) => /Aosta/.test(p)));
});

console.log(`\n${ok} tests OK`);
