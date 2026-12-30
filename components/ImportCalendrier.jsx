"use client";

import { useState } from "react";

export default function ImportCalendrier() {
  const [fichier, setFichier] = useState(null);
  const [message, setMessage] = useState("");
  const [enCours, setEnCours] = useState(false);

  async function importer() {
    setEnCours(true);
    setMessage("Import en cours...");
    try {
      let corps = await fichier.text();
      if (!fichier.name.toLowerCase().endsWith(".json")) {
        const doc = new DOMParser().parseFromString(corps, "text/html");
        // Seules les tables du calendrier sont envoyées (limite Vercel : 4,5 Mo).
        const tables = [...doc.querySelectorAll("table")].filter(
          (t) => t.querySelector("tr[data-event]") && !t.parentElement.closest("table")
        );
        if (tables.length === 0) throw new Error("Aucun événement dans ce fichier (choisir « Page Web complète »).");
        corps = tables.map((t) => t.outerHTML).join("");
      }
      const res = await fetch("/api/central-bank-calendar/import", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: corps,
      });
      const j = await res.json();
      if (!j.success) throw new Error(j.error || `HTTP ${res.status}`);
      setMessage(
        `${j.importes} événements lus (${j.du} → ${j.au}) : ${j.archive.ajoutes} ajoutés, ${j.archive.misAJour} mis à jour, ` +
          `${j.archive.count} dans l'archive. Impact non vérifié : ${j.stats.impactInconnu}. Ignorés car jour déjà couvert : ${j.stats.dejaCouverts}.`
      );
    } catch (e) {
      setMessage(`Erreur : ${e.message}`);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div style={{ padding: "0 1.5rem 1.5rem", fontFamily: "sans-serif" }}>
      <h3>Importer un calendrier (TradingEconomics HTML ou ForexFactory JSON)</h3>
      <input type="file" accept=".html,.htm,.json" onChange={(e) => setFichier(e.target.files[0] || null)} />
      <button onClick={importer} disabled={!fichier || enCours} style={{ padding: "0.5rem 1rem" }}>
        Importer dans l'archive
      </button>
      {message && <p>{message}</p>}
    </div>
  );
}
