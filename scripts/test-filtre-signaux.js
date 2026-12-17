// scripts/test-filtre-signaux.js
//
// Verification du filtre de phrases (lib/paragraph-filter-service.js) sur des
// phrases REELLES de la Fed (minutes du 27-28/10/2026, conferences de presse,
// discours, Beige Book) : les signaux de politique monetaire doivent passer,
// le bruit doit etre ecarte. Chaque cas vient d'une phrase observee.
//
// Usage : node scripts/test-filtre-signaux.js     (code de sortie 1 si un cas echoue)

import { filtrerParagraphes } from "../lib/paragraph-filter-service.js";

const DOIT_PASSER = [
  // --- signaux jusque-la PERDUS (aucun mot-cle, ou mots pieges seuls) ---
  "I support raising rates at the next meeting.",
  "Several participants favored holding rates steady at this meeting.",
  "Some members saw a case for a rate cut in the coming months.",
  "The risks are tilted to the downside.",
  "Participants judged that further policy firming could be appropriate.",
  "At longer horizons, the market was fully pricing in a 25 basis point hike by the September meeting and another one by the end of the first quarter of next year.",
  "Expectations derived from the Desk survey were somewhat lower, with the median participant expecting one rate hike in December and another one in March 2027, followed by a rate cut early in 2028.",
  "In light of orderly money market conditions, the Desk decided to keep reserve management purchases (RMPs) at zero in the current purchase period.",
  "They hiked twice this year, but not in a row.",
  "In my remarks today, I have outlined what it would take for me to support tighter policy.",
  "Our task is to keep the stance of our policies appropriately calibrated to achieve those stated goals.",
  "Wage increases have eased and are failing to keep pace with price increases.",
  "There is evidence in some sectors that AI might be decreasing labor demand.",
  "Nonfarm payroll gains averaged about 50,000 per month over the three months ending in September.",
  "Banks continued to tighten standards and demand for loans softened.",
  "Credit continued to be available for existing credit card holders but was tight for new applicants.",
  "The Board of Governors voted unanimously to approve the establishment of the primary credit rate at the existing level of 4.0 percent.",
  "Today's policy action will support a timelier return to the Committee's 2 percent target.",
  "The recent rise in mortgage rates appears to be dragging home construction and sales down further.",
  "I supported that decision because I saw it as the appropriate policy to pursue the Fed's dual mandate.",
  // --- signaux deja retenus avant : ils doivent le rester ---
  "The Committee decided to raise the target range for the federal funds rate by 1/4 percentage point to 4 to 4-1/4 percent.",
  "Inflation remains elevated.",
  "Job gains have kept pace with the workforce, and the unemployment rate has changed little.",
  "But, on balance, I would be hard pressed to describe broad financial conditions as restrictive.",
  "Most participants expressed support for maintaining the target range for the federal funds rate.",
  "We observe a labor market that is close to full employment.",
];

const DOIT_ETRE_ECARTEE = [
  // --- bruit retenu par accident : un mot-cle court trouve DANS un autre mot ---
  "Notation Vote By notation vote completed on October 6, 2026, the Committee unanimously approved the minutes of the Committee meeting held on September 15-16, 2026.",   // app, sep
  "It was agreed that the next meeting of the Committee would be held on Tuesday-Wednesday, September 15-16, 2026.",                                                    // sep
  "I want to thank everyone for the approach we took and the applicants who came.",                                                                                    // app
  "A few participants remarked that AI-related exposures were becoming increasingly concentrated among a small number of firms.",                                      // easing dans increasingly
  "The reorganization preserves the expertise and relationships of local examination teams.",                                                                          // reserves dans preserves
  "Louis Joseph W.",                                                                                                                                                   // sep
  "The comparison is intended to illustrate the relative change in household purchasing power.",                                                                       // (aucun mot-cle)
  // --- mots pieges : jamais seuls ---
  "As I learned years ago, you can take two different kinds of hikes on the trails around Jackson Hole.",
  "I can sum up my hikes with former Vice Chairman Don Kohn in two words: I survived.",
  "My Fed colleagues and I are hardly the first to hold these positions in a time of great consequence.",
];

// Autres banques : le filtre est partage, le mot-cle court "app" (APP de la BCE) doit rester un mot entier
const BCE = [
  { texte: "Net purchases under the APP will continue at a measured pace.", attendu: true },
  { texte: "The Governing Council decided to keep the deposit facility rate unchanged.", attendu: true },
  { texte: "The agenda was approved after a short discussion of the application procedure.", attendu: false },
];

let echecs = 0;
const verifier = (nom, ok) => {
  if (!ok) echecs++;
  console.log(`${ok ? "OK  " : "KO  "} ${nom}`);
};

for (const t of DOIT_PASSER) verifier(`retenue : ${t.slice(0, 95)}`, filtrerParagraphes(t, "Fed").length === 1);
for (const t of DOIT_ETRE_ECARTEE) verifier(`ecartee : ${t.slice(0, 95)}`, filtrerParagraphes(t, "Fed").length === 0);
for (const c of BCE) verifier(`BCE ${c.attendu ? "retenue" : "ecartee"} : ${c.texte.slice(0, 85)}`, (filtrerParagraphes(c.texte, "ECB").length === 1) === c.attendu);

// Decoupage en phrases : un taux avec decimales ne doit pas couper la phrase (fix du 18/10)
verifier(
  "decoupage : 'Bank Rate at 4.25%.' reste une phrase entiere",
  filtrerParagraphes("The Committee voted to maintain Bank Rate at 4.25%. Other matters were discussed.", "BoE").some((p) => p.includes("4.25%"))
);

console.log(`\n${echecs === 0 ? "TOUS LES CAS PASSENT" : echecs + " CAS EN ECHEC"}`);
process.exit(echecs === 0 ? 0 : 1);
