// Tests hors reseau : liens et dates des sources, extraits repetes. node scripts/test-bc-sources.js
import assert from "node:assert";
import { formaterEtatBc } from "../lib/bc-state/bc-etat-texte.js";
import { completerSources } from "../lib/bc-state/bc-sources.js";

const etat = {
  banque: "BoE",
  referenceDateUtilisee: "2026-12-17T12:00:00Z",
  preuves: [{ affirmation: "a", extraits: [
    { docId: "rs", texte: "s", source: "reference" },
    { docId: "rs", texte: "s", source: "reference" },
    { docId: "rm", texte: "m", source: "reference" },
    { docId: "d1", texte: "x", source: "https://exemple.org/doc" },
  ] }],
};
const reference = {
  referenceDate: etat.referenceDateUtilisee,
  statement: { source: "https://exemple.org/statement", pubDate: "2026-12-17" },
  minutes: { source: "https://exemple.org/minutes", pubDate: "2026-12-17" },
};
const docs = [{ source: "https://exemple.org/doc", pubDate: "2026-12-10", categorie: "discours" }];

const e = completerSources(formaterEtatBc(etat), etat, reference, docs).preuvesAnalyse[0].extraits;
assert.strictEqual(e.length, 3, "doublon retire");
assert.strictEqual(e[0].url, "https://exemple.org/statement");
assert.strictEqual(e[1].url, "https://exemple.org/minutes");
assert.match(e[1].libelle, /17 décembre 2026$/);
assert.match(e[2].libelle, /10 décembre 2026$/);

// Reference changee depuis l'ecriture de l'etat : aucun lien attribue a tort
const autre = completerSources(formaterEtatBc(etat), etat, { ...reference, referenceDate: "2027-02-04" }, docs);
assert.strictEqual(autre.preuvesAnalyse[0].extraits[0].url, null);
console.log("test-bc-sources : OK");
