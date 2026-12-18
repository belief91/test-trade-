"use client";

import { useEffect, useRef, useState } from "react";
import { Landmark } from "lucide-react";

/**
 * Etat du biais d'une banque centrale (bc_state) en texte lisible, pour le
 * module "Banque Centrale". Lit /api/bc-state/lecture (lecture seule de R2).
 *
 * Mise a jour automatique : la route relit R2 a chaque appel ; le composant
 * l'interroge toutes les 2 minutes tant que la page est visible, et des que
 * l'onglet redevient visible. Le contenu n'est re-affiche que si `updatedAt`
 * a change, c'est-a-dire a chaque nouvelle ecriture du cron bc-state.
 *
 * Conservation des donnees : le dernier etat recu est garde sur l'appareil
 * (localStorage) et affiche immediatement a l'ouverture de la page, puis
 * remplace UNIQUEMENT quand une nouvelle mise a jour du state est recue.
 * Si R2 ou le reseau est indisponible, ou si le serveur ne repond pas, les
 * donnees restent affichees avec un bandeau, elles ne disparaissent jamais.
 */

const INTERVALLE_MS = 120000;
const VERSION_CACHE = 1;
const cleCache = (banque) => `bc-etat:${banque}`;

/** Dernier etat recu, s'il existe et a la forme attendue (sinon ignore). */
function lireCache(banque) {
  try {
    const brut = window.localStorage.getItem(cleCache(banque));
    if (!brut) return null;
    const c = JSON.parse(brut);
    const v = c && c.vue;
    if (!c || c.version !== VERSION_CACHE || !c.updatedAt || !v || !v.verdict || !v.meta ||
        !Array.isArray(v.position) || !Array.isArray(v.reactions) || !Array.isArray(v.avertissements)) return null;
    return { updatedAt: c.updatedAt, vue: v };
  } catch {
    return null;
  }
}

function ecrireCache(banque, updatedAt, vue) {
  try {
    window.localStorage.setItem(cleCache(banque), JSON.stringify({ version: VERSION_CACHE, updatedAt, vue }));
  } catch {
    // stockage plein ou indisponible (navigation privee) : sans consequence
  }
}

const styles = {
  carte: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: 16, marginBottom: 24 },
  entete: { display: "flex", alignItems: "center", gap: 10, marginBottom: 12 },
  titre: { fontFamily: "Space Grotesk, sans-serif", fontSize: 16, fontWeight: 800, margin: 0 },
  badges: { display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 8 },
  badge: { border: "1px solid var(--accent)", color: "var(--accent)", borderRadius: 999, padding: "4px 12px", fontSize: 13, fontWeight: 700 },
  petit: { color: "var(--sub)", fontSize: 12, lineHeight: 1.5, margin: 0 },
  bloc: { marginTop: 16 },
  blocTitre: { color: "var(--sub)", fontSize: 11, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 6 },
  texte: { color: "var(--ink)", fontSize: 14, lineHeight: 1.6, margin: "0 0 8px 0" },
  libelle: { fontWeight: 700 },
  citation: { color: "var(--sub)", fontSize: 13, lineHeight: 1.5, margin: "4px 0 0 0" },
  avertissement: { border: "1px solid #e5484d", color: "#e5484d", borderRadius: 8, padding: "8px 12px", fontSize: 13, marginBottom: 12 },
  echecAnalyse: { border: "1px solid #d9822b", color: "#d9822b", borderRadius: 8, padding: "8px 12px", fontSize: 13, marginBottom: 12 },
  pied: { borderTop: "1px solid var(--border)", marginTop: 16, paddingTop: 10 },
};

function Bloc({ titre, children }) {
  return (
    <div style={styles.bloc}>
      <div style={styles.blocTitre}>{titre}</div>
      {children}
    </div>
  );
}

function Champs({ liste }) {
  return liste.map((c) => (
    <p key={c.libelle} style={styles.texte}>
      <span style={styles.libelle}>{c.libelle} : </span>
      {c.texte}
    </p>
  ));
}

function Preuves({ titre, liste }) {
  if (!liste || liste.length === 0) return null;
  return (
    <div style={styles.bloc}>
      <details>
        <summary style={{ ...styles.blocTitre, cursor: "pointer", marginBottom: 0 }}>
          {titre} ({liste.length})
        </summary>
        <ul style={{ paddingLeft: 18, marginTop: 10, display: "flex", flexDirection: "column", gap: 12 }}>
          {liste.map((p, i) => (
            <li key={i} style={styles.texte}>
              {p.affirmation}
              {p.extraits.map((e, j) => (
                <p key={j} style={styles.citation}>
                  « {e.texte} » —{" "}
                  {e.url ? (
                    <a href={e.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent)" }}>
                      {e.libelle}
                    </a>
                  ) : (
                    e.libelle
                  )}
                </p>
              ))}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

/** Partie purement visuelle (sans acces reseau) : testable en rendu serveur. */
export function VueEtatBc({ vue, verifieA = null, nouvelleMajA = null }) {
  const m = vue.meta;
  return (
    <section style={styles.carte} aria-label={`État du biais ${vue.banque || ""}`}>
      <div style={styles.entete}>
        <Landmark size={20} style={{ color: "var(--accent)" }} />
        <h2 style={styles.titre}>
          {vue.banque}
          {vue.devise ? ` (${vue.devise})` : ""} — état du biais de politique monétaire
        </h2>
      </div>

      {vue.avertissements.map((a) => (
        <div key={a} style={styles.avertissement}>
          {a}
        </div>
      ))}

      <div style={styles.badges}>
        <span style={styles.badge}>Biais : {vue.verdict.biais || "—"}</span>
        <span style={styles.badge}>Conviction : {vue.verdict.conviction || "—"}</span>
        <span style={styles.badge}>Cap : {vue.verdict.cap || "—"}</span>
      </div>
      {vue.precedent && (
        <p style={styles.petit}>
          Précédemment : {[vue.precedent.biais, vue.precedent.conviction, vue.precedent.cap].filter(Boolean).join(" · ")}
          {vue.precedent.date ? ` (${vue.precedent.date})` : ""}
        </p>
      )}

      {vue.position.length > 0 && (
        <Bloc titre="Position actuelle">
          <Champs liste={vue.position} />
        </Bloc>
      )}
      {vue.reactions.length > 0 && (
        <Bloc titre="Réaction future">
          <Champs liste={vue.reactions} />
        </Bloc>
      )}
      {vue.dernierSignal && (
        <Bloc titre="Dernier signal">
          <p style={styles.texte}>{vue.dernierSignal}</p>
        </Bloc>
      )}
      {vue.evolution && (
        <Bloc titre="Évolution depuis l'état précédent">
          <p style={styles.texte}>{vue.evolution}</p>
        </Bloc>
      )}

      <Preuves titre="Preuves du biais (statement et conférence de presse)" liste={vue.preuvesEtablies} />
      <Preuves titre="Preuves de la dernière analyse" liste={vue.preuvesAnalyse} />

      <div style={styles.pied}>
        <p style={styles.petit}>
          {m.dateAnalyse ? `Analyse du ${m.dateAnalyse}` : "Analyse"}
          {m.misAJourLe ? ` · mise à jour le ${m.misAJourLe} (heure de Madagascar)` : ""}
          {m.verification && m.verification.total != null ? ` · preuves vérifiées ${m.verification.verifiees}/${m.verification.total}` : ""}
          {m.referenceLe ? ` · statement de référence du ${m.referenceLe}` : ""}
        </p>
        {nouvelleMajA && (
          <p style={{ ...styles.petit, color: "var(--accent)", fontWeight: 700 }}>
            Nouvelle mise à jour détectée à {nouvelleMajA.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
          </p>
        )}
        {verifieA && (
          <p style={styles.petit}>
            Dernière vérification du site : {verifieA.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} (actualisation automatique)
          </p>
        )}
      </div>
    </section>
  );
}

export default function EtatBanqueCentrale({ banque = "Fed" }) {
  const [reponse, setReponse] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [absent, setAbsent] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [verifieA, setVerifieA] = useState(null);
  const [nouvelleMajA, setNouvelleMajA] = useState(null);
  const [echecAnalyse, setEchecAnalyse] = useState(null);
  const updatedAtAffiche = useRef(null);

  useEffect(() => {
    let annule = false;

    // Affichage immediat du dernier etat conserve sur l'appareil
    const cache = lireCache(banque);
    if (cache) {
      updatedAtAffiche.current = cache.updatedAt;
      setReponse({ success: true, banque, updatedAt: cache.updatedAt, vue: cache.vue });
      setChargement(false);
    }

    async function charger() {
      try {
        const res = await fetch(`/api/bc-state/lecture?banque=${encodeURIComponent(banque)}`, { cache: "no-store" });
        const json = await res.json();
        if (annule) return;
        if (json.success) {
          setAbsent(false);
          setErreur(null);
          setEchecAnalyse(json.analyseEnEchec || null);
          // Le contenu ne change que si une nouvelle ecriture du state a eu lieu
          if (json.updatedAt !== updatedAtAffiche.current) {
            if (updatedAtAffiche.current) setNouvelleMajA(new Date());
            updatedAtAffiche.current = json.updatedAt;
            setReponse(json);
            ecrireCache(banque, json.updatedAt, json.vue);
          }
        } else if (res.status === 404) {
          setAbsent(true);
        } else {
          setErreur(json.error || `Erreur HTTP ${res.status}`);
        }
      } catch (err) {
        if (!annule) setErreur(err.message);
      } finally {
        if (!annule) {
          setChargement(false);
          setVerifieA(new Date());
        }
      }
    }

    charger();
    const minuteur = setInterval(() => {
      if (document.visibilityState === "visible") charger();
    }, INTERVALLE_MS);
    const auRetour = () => {
      if (document.visibilityState === "visible") charger();
    };
    document.addEventListener("visibilitychange", auRetour);

    return () => {
      annule = true;
      clearInterval(minuteur);
      document.removeEventListener("visibilitychange", auRetour);
    };
  }, [banque]);

  if (chargement && !reponse) {
    return (
      <section style={styles.carte}>
        <p style={styles.petit}>Chargement de l'état {banque}…</p>
      </section>
    );
  }
  if (absent && !reponse) {
    return (
      <section style={styles.carte}>
        <p style={styles.petit}>Aucun état enregistré pour {banque} pour le moment.</p>
      </section>
    );
  }
  if (erreur && !reponse) {
    return (
      <section style={{ ...styles.carte, borderColor: "#e5484d" }}>
        <p style={{ ...styles.petit, color: "#e5484d" }}>Impossible de charger l'état {banque} : {erreur}</p>
      </section>
    );
  }
  if (!reponse) return null;

  return (
    <>
      {erreur && <div style={styles.avertissement}>Actualisation impossible ({erreur}) : dernier état connu affiché.</div>}
      {echecAnalyse && (
        <div style={styles.echecAnalyse}>
          La dernière analyse a échoué ({echecAnalyse.tentatives} tentative{echecAnalyse.tentatives > 1 ? "s" : ""}
          {echecAnalyse.dernierEssaiLe ? `, dernier essai le ${echecAnalyse.dernierEssaiLe}` : ""}). Le contenu ci-dessous est le dernier état
          valide ; l'analyse sera retentée automatiquement.
        </div>
      )}
      <VueEtatBc vue={reponse.vue} verifieA={verifieA} nouvelleMajA={nouvelleMajA} />
    </>
  );
}
