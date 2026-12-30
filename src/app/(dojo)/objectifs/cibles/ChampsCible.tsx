"use client";
import { useState } from "react";
import { Champ } from "@/components/Formulaire";
import { enTemps, PERIODES, SOURCES, type Cible, type Source } from "@/domain/productivite/cibles";
import { Choix } from "../../projets/Champs";

export function ChampsCible({ cible: c }: { cible?: Pick<Cible, "nom" | "periode" | "source" | "unite" | "cible"> }) {
  const [source, setSource] = useState<Source>(c?.source ?? "manuel"), temps = enTemps(source);
  return (
    <>
      <Champ nom="nom" label="Nom de la cible" placeholder="Lire davantage" defaultValue={c?.nom} maxLength={120} required />
      {c ? <p className="text-sm text-doux">Ce qui est compté : {SOURCES[source].toLowerCase()}.</p> : <Choix nom="source" label="Qu'est-ce qu'on compte ?" options={SOURCES} value={source} onChange={(e) => setSource(e.target.value as Source)} />}
      {!c && <p className="-mt-2 text-sm text-doux">{source === "manuel" ? "Pages, kilomètres, ventes… Tu notes chaque avancée toi-même." : "L'app compte toute seule, d'après ce que tu fais ici."}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Champ nom="cible" label={temps ? "Nombre d'heures à atteindre" : "Nombre à atteindre"} inputMode="decimal" placeholder={temps ? "5" : "20"} defaultValue={c ? String(temps ? Math.round((c.cible / 60) * 100) / 100 : c.cible).replace(".", ",") : ""} required />
        {source === "manuel" && <Champ nom="unite" label="Unité (facultatif)" placeholder="pages" defaultValue={c?.unite} maxLength={30} />}
        <Choix nom="periode" label="À atteindre" options={PERIODES} defaultValue={c?.periode ?? "semaine"} />
      </div>
    </>
  );
}
