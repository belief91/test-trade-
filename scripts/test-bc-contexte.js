// scripts/test-bc-contexte.js
//
// Base de reference complete (ECB, BoE) : le dernier document de CHAQUE categorie entre dans l'analyse,
// meme ancien, sans changer la Fed. Hors reseau (assemblage pur du paquet).
// Usage : node scripts/test-bc-contexte.js

import assert from "node:assert/strict";
import { construireContexteReference, construireCouverture, PLAFOND_PHRASES_CONTEXTE } from "../lib/bc-state/bc-contexte-reference.js";
import { assemblerPaquet, VERSION_PREUVES_ETABLIES } from "../lib/bc-state/bc-daily-package.js";
import { numeroterPaquet, verifierPreuves } from "../lib/bc-state/bc-preuves.js";
import { libelleSource } from "../lib/bc-state/bc-etat-texte.js";
import fs from "node:fs";

const doc = (categorie, pubDate, extra = {}) => ({
  hash: `${categorie}-${pubDate}`, banque: "ECB", categorie, pubDate, source: `https://x/${categorie}/${pubDate}`,
  documentFinal: [`Phrase ${categorie} ${pubDate}.`], ...extra,
});
const REF_DATE = "Thu, 17 Dec 2026 14:15:00 +0100";
const DOCS = [
  doc("statement", REF_DATE),
  doc("presseConference", "Thu, 17 Dec 2026 15:00:00 +0100"),            // cycle actuel : dans la reference
  doc("presseConference", "Thu, 29 Oct 2026 15:00:00 +0100"),            // cycle precedent : pas de contexte (le courant existe)
  doc("minutes", "Thu, 26 Nov 2026 10:00:00 +0100"),                     // minutes de la reunion precedente
  doc("minutes", "Thu, 22 Jan 2026 10:00:00 +0100"),                     // plus ancien : ignore
  doc("monetaryPolicyReport", "Wed, 02 Dec 2026 00:00:00 GMT"),
  doc("beigeBook", "Wed, 18 Nov 2026 00:00:00 GMT"),
  ...["09", "04", "02"].map((j, i) => doc("discours", `Wed, ${j} Dec 2026 12:00:00 +0100`, { locuteur: ["Elderson", "Vujčić", "Lane"][i] })),
  doc("discours", "Sat, 19 Dec 2026 12:00:00 +0100", { locuteur: "Schnabel" }), // posterieur a la decision : newDocuments, pas contexte
];
const REFERENCE = {
  referenceDate: REF_DATE,
  statement: { hash: DOCS[0].hash, documentFinal: DOCS[0].documentFinal },
  presseConference: { hash: DOCS[1].hash, documentFinal: DOCS[1].documentFinal },
  minutes: null,
};

let ok = 0;
const test = async (nom, fn) => { await fn(); ok++; console.log(`  ok  ${nom}`); };

await test("contexte ECB : dernier document de chaque categorie, meme ancien, sans doublon avec la reference", () => {
  const c = construireContexteReference(DOCS, REFERENCE, "ECB");
  const cats = c.map((d) => d.categorie);
  assert.deepEqual(cats, ["minutes", "monetaryPolicyReport", "beigeBook", "discours", "discours", "discours"]);
  const minutes = c.find((d) => d.categorie === "minutes");
  assert.match(minutes.pubDate, /26 Nov 2026/);              // le plus recent des deux comptes rendus
  assert.equal(minutes.cycle, "precedent");
  assert.ok(!c.some((d) => d.categorie === "presseConference"), "presse du cycle deja dans la reference");
  assert.ok(!c.some((d) => d.locuteur === "Schnabel"), "discours posterieur : passe par newDocuments");
  assert.deepEqual(c.filter((d) => d.categorie === "discours").map((d) => d.locuteur), ["Elderson", "Vujčić", "Lane"]);
});

await test("la Fed n'est pas concernee : contexte vide, paquet inchange", () => {
  assert.deepEqual(construireContexteReference(DOCS, REFERENCE, "Fed"), []);
  const p = assemblerPaquet({ banque: "Fed", reference: REFERENCE, etatPrecedent: null, documents: DOCS });
  assert.ok(p.newDocuments.every((d) => !d.contexte));
  assert.ok(!("contexteHashes" in p.meta));
});

await test("plafond de phrases par document de contexte", () => {
  const long = doc("monetaryPolicyReport", "Wed, 02 Dec 2026 00:00:00 GMT", { documentFinal: Array.from({ length: 300 }, (_, i) => `Phrase ${i}.`) });
  const c = construireContexteReference([DOCS[0], long], REFERENCE, "BoE");
  assert.equal(c[0].documentFinal.length, PLAFOND_PHRASES_CONTEXTE);
});

await test("paquet ECB : contexte marque en tete de newDocuments, jamais compte comme nouveau", () => {
  const p = assemblerPaquet({ banque: "ECB", reference: REFERENCE, etatPrecedent: null, documents: DOCS });
  const marques = p.newDocuments.filter((d) => d.contexte);
  assert.equal(marques.length, 6);
  assert.ok(marques.every((d) => d.cycle && d.date));
  assert.equal(p.newDocuments.filter((d) => !d.contexte).length, 1);        // seul le discours du 19/12 est nouveau
  assert.equal(p.newDocuments.find((d) => !d.contexte).locuteur, "Schnabel");
  assert.equal(p.meta.contexteHashes.length, 6);
  assert.equal(p.meta.hashesNouveauxDocuments.length, 1);
  assert.ok(p.reference.statement && p.meta.referenceEnvoyeeEnEntier);
});

await test("migration : un etat ECB sans contexteHashes renvoie la reference UNE fois ; ensuite, plus de contexte", () => {
  const etat = { referenceDateUtilisee: REF_DATE, preuvesEtablies: [], versionPreuvesEtablies: VERSION_PREUVES_ETABLIES, documentsAnalyses: [], updatedAt: "2026-12-20T05:00:00.000Z", dernierSignal: "x" };
  const p1 = assemblerPaquet({ banque: "ECB", reference: REFERENCE, etatPrecedent: etat, documents: DOCS });
  assert.ok(p1 && p1.meta.referenceEnvoyeeEnEntier && p1.newDocuments.some((d) => d.contexte));
  const etatApres = { ...etat, contexteHashes: p1.meta.contexteHashes, documentsAnalyses: [...p1.meta.documentsAnalysesCumul, ...p1.meta.hashesNouveauxDocuments] }; // comme bc-analyse
  const p2 = assemblerPaquet({ banque: "ECB", reference: REFERENCE, etatPrecedent: etatApres, documents: DOCS });
  assert.equal(p2, null, "plus rien a analyser : l'IA n'est pas rappelee");
  const nouveau = [...DOCS, doc("discours", "Mon, 21 Dec 2026 10:00:00 +0100", { locuteur: "Lane" })];
  const p3 = assemblerPaquet({ banque: "ECB", reference: REFERENCE, etatPrecedent: etatApres, documents: nouveau });
  assert.ok(!p3.meta.referenceEnvoyeeEnEntier);
  assert.ok(p3.newDocuments.every((d) => !d.contexte));
  assert.deepEqual(p3.meta.contexteHashes, p1.meta.contexteHashes);          // conserve entre deux envois
});

await test("un document de contexte jamais envoye declenche l'envoi (compte rendu ingere apres coup) ; les doublons d'URL // vs / comptent une fois", () => {
  const etat = { referenceDateUtilisee: REF_DATE, preuvesEtablies: [], versionPreuvesEtablies: VERSION_PREUVES_ETABLIES, documentsAnalyses: [], updatedAt: "2026-12-20T05:00:00.000Z", dernierSignal: "x" };
  const p1 = assemblerPaquet({ banque: "ECB", reference: REFERENCE, etatPrecedent: etat, documents: DOCS });
  const etatApres = { ...etat, contexteHashes: p1.meta.contexteHashes, documentsAnalyses: [...p1.meta.documentsAnalysesCumul, ...p1.meta.hashesNouveauxDocuments] }; // comme bc-analyse
  const ancienneCopie = doc("beigeBook", "Wed, 18 Nov 2026 00:00:00 GMT", { hash: "fsr-ancienne-copie", source: "https://www.ecb.europa.eu//press/fsr/x.html", lastSeenAt: "2026-11-23T00:00:00Z" });
  const recente = doc("beigeBook", "Wed, 18 Nov 2026 00:00:00 GMT", { hash: "fsr-recente", source: "https://www.ecb.europa.eu/press/fsr/x.html", lastSeenAt: "2026-12-24T00:00:00Z" });
  const docs = [...DOCS.filter((d) => d.categorie !== "beigeBook"), ancienneCopie, recente];
  const p = assemblerPaquet({ banque: "ECB", reference: REFERENCE, etatPrecedent: etatApres, documents: docs });
  assert.ok(p && p.meta.referenceEnvoyeeEnEntier, "un contexte jamais envoye doit declencher l'analyse");
  const fsr = p.newDocuments.filter((d) => d.contexte && d.categorie === "beigeBook");
  assert.equal(fsr.length, 1, "une seule copie du meme document");
  assert.ok(p.meta.contexteHashes.includes("fsr-recente") && !p.meta.contexteHashes.includes("fsr-ancienne-copie"));
});

await test("preuves et libelles : un document de contexte est verifiable et lisible sur le site", () => {
  const p = assemblerPaquet({ banque: "ECB", reference: REFERENCE, etatPrecedent: null, documents: DOCS });
  const num = numeroterPaquet(p);
  const idMinutes = `d${p.newDocuments.findIndex((d) => d.categorie === "minutes") + 1}-s1`;
  const r = verifierPreuves({ resume: "", preuves: [{ affirmation: "Les comptes rendus de la reunion precedente sont disponibles.", ids: [idMinutes] }] }, num);
  assert.equal(r.echecs.length, 0, JSON.stringify(r.echecs));
  const extrait = r.preuvesResolues[0].extraits[0];
  assert.equal(extrait.categorie, "minutes");
  const lib = libelleSource(extrait, { banque: "ECB", referenceDateUtilisee: REF_DATE });
  assert.match(lib.libelle, /^Compte rendu .* du 26 novembre 2026$/);
  assert.match(libelleSource({ docId: "d5", categorie: "beigeBook", date: "Wed, 18 Nov 2026 00:00:00 GMT", source: "https://x" }, { banque: "ECB" }).libelle, /^Revue de stabilité financière de la BCE du 18 novembre 2026$/);
  // un discours du contexte garde sa verification de nom (locuteur)
  const idDiscours = `d${p.newDocuments.findIndex((d) => d.locuteur === "Elderson") + 1}-s1`;
  const mauvais = verifierPreuves({ resume: "", preuves: [{ affirmation: "Elderson annonce une hausse.", ids: ["rs-s1"] }] }, num);
  assert.ok(mauvais.echecs.length > 0, idDiscours);
});

await test("prompt : l'addendum de contexte existe et ne s'applique qu'avec des documents marques", () => {
  const add = fs.readFileSync(new URL("../prompts/bc-state-contexte.txt", import.meta.url), "utf-8");
  assert.match(add, /"contexte": true/);
  assert.match(add, /cycle/);
  const base = fs.readFileSync(new URL("../prompts/bc-state.txt", import.meta.url), "utf-8");
  assert.ok(!/contexte": true/.test(base), "le prompt de base (Fed) ne change pas");
});

await test("couverture : 6 categories, derniere date connue, categories manquantes visibles", () => {
  const cov = construireCouverture(DOCS.filter((d) => d.categorie !== "beigeBook"), [{ categorie: "beigeBook", status: "error", messageErreur: "introuvable" }]);
  assert.deepEqual(cov.manquantes, ["beigeBook"]);
  assert.equal(cov.complete, false);
  assert.equal(cov.categories.beigeBook.dernierPassage.erreur, "introuvable");
  assert.match(cov.categories.minutes.dernier.pubDate, /26 Nov 2026/);
  assert.equal(cov.categories.discours.documents, 4);
  assert.equal(construireCouverture(DOCS, []).complete, true);
});

console.log(`\n${ok} tests OK`);
