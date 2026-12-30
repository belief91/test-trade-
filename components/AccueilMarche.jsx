"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Globe from "./design/Globe";
import Cerveau from "./design/Cerveau";
import { DEVISE_TO_BANQUE } from "../lib/central-bank-keywords";

// Accueil marché : uniquement des données déjà produites par la plateforme (lecture seule).
// Source absente ou en erreur : on le dit, on n'affiche jamais de valeur de remplacement.
function useLecture(url) {
  const [etat, setEtat] = useState({ chargement: true, json: null });
  useEffect(() => {
    const abandon = new AbortController();
    fetch(url, { cache: "no-store", signal: abandon.signal })
      .then((r) => r.json())
      .then((json) => setEtat({ chargement: false, json: json.success ? json : null }))
      .catch((e) => { if (e.name !== "AbortError") setEtat({ chargement: false, json: null }); });
    return () => abandon.abort();
  }, [url]);
  return etat;
}

const attente = (chargement, texte) => <p className="vide">{chargement ? "Chargement…" : texte}</p>;

function Devise({ devise, banque }) {
  const { chargement, json } = useLecture(`/api/bc-state/lecture?banque=${banque}`);
  const verdict = json?.vue?.verdict;
  return (
    <Link href="/bank-central" className="devise">
      <span className="devise__code">{devise}</span>
      <span className="devise__banque">{banque}</span>
      <p className={`devise__biais${verdict?.biais ? "" : " vide"}`}>{verdict?.biais || (chargement ? "…" : "Indisponible")}</p>
      <p className="devise__detail">
        {verdict ? [verdict.conviction && `Conviction : ${verdict.conviction}`, verdict.cap && `Cap : ${verdict.cap}`].filter(Boolean).join(" · ") : "\u00a0"}
      </p>
    </Link>
  );
}

export default function AccueilMarche() {
  const synthese = useLecture("/api/synthese/derniere");
  const calendrier = useLecture("/api/central-bank-calendar?lecture=1");
  const actus = useLecture("/api/geopolitics-news?lecture=1");

  const maintenant = Date.now() / 1000;
  const prochains = (calendrier.json?.data || []).filter((e) => e.ts >= maintenant).sort((a, b) => a.ts - b.ts).slice(0, 6);
  const jour = (ts) => new Date(ts * 1000).toLocaleDateString("fr-FR", { timeZone: "Indian/Antananarivo", day: "2-digit", month: "2-digit" });
  const heure = (d) => new Date(d).toLocaleTimeString("fr-FR", { timeZone: "Indian/Antananarivo", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="accueil">
      <section className="bloc une">
        <Cerveau className="une__cerveau" />
        <div>
          <h1>Synthèse finale de <span>BELIEFX</span></h1>
          {synthese.json ? (
            <>
              <p className="devise__detail">{synthese.json.periode === "hebdomadaire" ? "Résumé hebdomadaire" : "Synthèse quotidienne"} — {synthese.json.dateTexte}</p>
              <p className="une__texte">{synthese.json.texte}</p>
              <Link href="/synthese" className="lien-or">Lire la synthèse complète →</Link>
            </>
          ) : attente(synthese.chargement, "Aucune synthèse disponible pour le moment.")}
        </div>
        <Globe className="une__globe" />
      </section>

      <section className="bloc">
        <div className="bloc__tete"><h2>Les 8 devises — biais des banques centrales</h2><Link href="/bank-central">Voir les analyses →</Link></div>
        <div className="devises">
          {Object.entries(DEVISE_TO_BANQUE).map(([devise, banque]) => <Devise key={devise} devise={devise} banque={banque} />)}
        </div>
      </section>

      <div className="duo">
        <section className="bloc">
          <div className="bloc__tete"><h2>Prochaines échéances</h2><Link href="/central-bank-calendar">Voir tout →</Link></div>
          {prochains.length ? prochains.map((e) => (
            <div className="ligne" key={`${e.ts}-${e.devise}-${e.evenement}`}>
              <span className="ligne__heure">{jour(e.ts)} {e.heureGmt3}</span>
              <b>{e.devise}</b>
              <span>{e.evenement}</span>
              <span title={e.impact} style={{ color: e.impact.startsWith("Fort") ? "var(--loss)" : "var(--accent)" }}>{e.impact.startsWith("Fort") ? "●●●" : "●●"}</span>
            </div>
          )) : attente(calendrier.chargement, "Calendrier indisponible.")}
        </section>

        <section className="bloc">
          <div className="bloc__tete"><h2>Actualités géopolitiques</h2><Link href="/actu-geopolitique">Voir toutes →</Link></div>
          {actus.json?.data.length ? actus.json.data.map((a) => (
            <a className="ligne ligne--news" key={a.url} href={a.url} target="_blank" rel="noopener noreferrer">
              <span className="ligne__heure">{heure(a.publieLe)}</span>
              <span>{a.titre}</span>
            </a>
          )) : attente(actus.chargement, actus.json ? "Aucun article sur les dernières 24 h." : "Actualités indisponibles.")}
        </section>
      </div>
    </div>
  );
}
