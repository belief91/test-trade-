"use client";

import { useState } from "react";

export default function PageCategoriser() {
  // --- Téléchargement ---
  const [telechargementEnCours, setTelechargementEnCours] = useState(false);
  const [erreurTelechargement, setErreurTelechargement] = useState(null);
  const [sources, setSources] = useState(null);

  async function telecharger() {
    setTelechargementEnCours(true);
    setErreurTelechargement(null);
    setSources(null);

    try {
      const res = await fetch("/api/admin/assembler-json-jour");

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErreurTelechargement(data.error || `Erreur HTTP ${res.status}`);
        return;
      }

      const blob = await res.blob();
      setSources(JSON.parse(await blob.text()).sources || null);
      const nomFichier =
        res.headers.get("Content-Disposition")?.match(/filename="(.+)"/)?.[1] ||
        "beliefx-assemblage.json";

      const url = URL.createObjectURL(blob);
      const lien = document.createElement("a");
      lien.href = url;
      lien.download = nomFichier;
      document.body.appendChild(lien);
      lien.click();
      document.body.removeChild(lien);
      URL.revokeObjectURL(url);
    } catch (err) {
      setErreurTelechargement(err.message);
    } finally {
      setTelechargementEnCours(false);
    }
  }

  // --- Envoi (catégorisation) ---
  const [texteReponse, setTexteReponse] = useState("");
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [resultat, setResultat] = useState(null);
  const [erreurEnvoi, setErreurEnvoi] = useState(null);

  async function envoyer() {
    setEnvoiEnCours(true);
    setResultat(null);
    setErreurEnvoi(null);

    try {
      const res = await fetch("/api/admin/categoriser-reponse-chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ texteReponse }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErreurEnvoi(data.error || `Erreur HTTP ${res.status}`);
      } else {
        setResultat(data);
      }
    } catch (err) {
      setErreurEnvoi(err.message);
    } finally {
      setEnvoiEnCours(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-8">
      {/* ÉTAPE 1 — Téléchargement */}
      <div className="space-y-2 border-t pt-6">
        <h2 className="text-lg font-semibold">1. Télécharger le document du jour</h2>
        <p className="text-sm text-gray-500">
          Génère et télécharge le fichier .json contenant les 5 prompts remplis
          avec les données disponibles (géopolitique, COT, taux, états des 8
          banques centrales, calendrier) + le prompt de fusion.
        </p>
        <button
          onClick={telecharger}
          disabled={telechargementEnCours}
          className="px-4 py-2 rounded bg-black text-white disabled:opacity-40"
        >
          {telechargementEnCours ? "Génération en cours..." : "Télécharger"}
        </button>
        {erreurTelechargement && (
          <div className="p-3 rounded bg-red-50 text-red-700 text-sm">{erreurTelechargement}</div>
        )}
        {sources && (
          <ul className="text-sm space-y-1">
            {[
              ["Géopolitique", sources.geopolitique],
              ["COT", sources.cot],
              ["Taux obligataires", sources.tauxObligataires],
            ].map(([nom, s]) => (
              <li key={nom}>
                {nom} : {s.statut}{s.date ? ` (${s.date})` : ""}
              </li>
            ))}
            {[
              ["Banques centrales", sources.banquesCentrales],
              ["Macro", sources.macro],
            ].map(([nom, parDevise]) => (
              <li key={nom}>
                {nom} : {Object.entries(parDevise).sort().map(([d, s]) => `${d} ${s.statut}`).join(" · ")}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ÉTAPE 2 — Envoi de la réponse Claude chat */}
      <div className="space-y-2 border-t pt-6">
        <h2 className="text-lg font-semibold">2. Envoyer la réponse de Claude chat</h2>
        <p className="text-sm text-gray-500">
          Colle ici la réponse complète obtenue dans Claude.ai après avoir uploadé
          le fichier téléchargé ci-dessus. Les blocs MACRO et BC seront archivés,
          le bloc FUSION sera envoyé au dashboard.
        </p>
        <textarea
          value={texteReponse}
          onChange={(e) => setTexteReponse(e.target.value)}
          rows={20}
          className="w-full border rounded px-3 py-2 font-mono text-sm"
          placeholder="Colle ici toute la réponse (===COT===, ===TAUX===, ..., ===FUSION===)"
        />
        <button
          onClick={envoyer}
          disabled={envoiEnCours || !texteReponse}
          className="px-4 py-2 rounded bg-black text-white disabled:opacity-40"
        >
          {envoiEnCours ? "Envoi en cours..." : "Envoyer"}
        </button>

        {erreurEnvoi && (
          <div className="p-3 rounded bg-red-50 text-red-700 text-sm">{erreurEnvoi}</div>
        )}

        {resultat && (
          <div className="p-3 rounded bg-green-50 text-sm space-y-1">
            <div>Date : {resultat.dateStr}</div>
            <div>
              MACRO : {resultat.macro?.statut}{" "}
              {resultat.macro?.devises ? `(${resultat.macro.devises.join(", ")})` : ""}
            </div>
            <div>
              BC : {resultat.bc?.statut}{" "}
              {resultat.bc?.devises ? `(${resultat.bc.devises.join(", ")})` : ""}
            </div>
            <div>FUSION (dashboard) : {resultat.fusion?.statut}</div>
          </div>
        )}
      </div>
    </div>
  );
}
