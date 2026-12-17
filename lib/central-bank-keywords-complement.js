// lib/central-bank-keywords-complement.js
//
// Mots-cles de politique monetaire AJOUTES au fichier principal
// (central-bank-keywords.js, inchange), le 15/12/2026.
//
// Origine : en re-filtrant 1 792 phrases reelles de la Fed, des phrases utiles
// n'etaient retenues que par accident (un mot court trouve dans "September",
// "appropriate", "increasingly"...) et disparaissent des que le filtre exige
// des mots entiers. Chaque terme ci-dessous vient d'une phrase utile reelle.
// Les mots pieges (TRAP_WORDS) restent exclus : le filtre les retire de cette
// liste comme de toutes les autres.

export const MOTS_CLES_COMPLEMENTAIRES = [
  "basis point",                       // "pricing in a 25 basis point hike"
  "dual mandate", "policy stance", "stance of policy", "policy path", "appropriate policy", "policy action",
  "2 percent target", "2 percent objective", "2 percent goal", "2 percent inflation",
  "summary of economic projections", "economic projections",
  "payroll", "nonfarm",                // "nonfarm payroll gains averaged about 50,000 per month"
  "wage",                              // mot entier : "wage increases have eased", "wage premiums"
  "labor demand", "labour demand",     // "AI might be decreasing labor demand"
  "mortgage rate", "treasury yield",
  "primary credit rate", "discount rate",
  "lending standards", "credit standards", "tighten standards",
  "reserve management",                // "keep reserve management purchases at zero"
];
