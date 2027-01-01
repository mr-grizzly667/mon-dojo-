"use client";
import { nettoyerActions } from "@/domain/objectif/idees";

const MAX = 10;

/** Les actions d'une étape : une ligne vide attend toujours la suivante, et rien n'est à valider en plus. */
export function ActionsEtape({ nom, taches, changer, idees = [] }: { nom: string; taches: string[]; changer: (t: string[]) => void; idees?: string[] }) {
  const lignes = taches.length < MAX ? [...taches, ""] : taches, prises = nettoyerActions(taches), libres = taches.length < MAX ? idees.filter((x) => !prises.includes(x)) : [];
  const ecrire = (i: number, v: string) => changer(i < taches.length ? taches.map((x, k) => (k === i ? v : x)) : [...taches, v]);
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="etiquette">Actions concrètes</legend>
      {lignes.map((t, i) => (
        <div key={i} className="flex items-center gap-2">
          <textarea rows={1} className="champ field-sizing-content min-w-0 flex-1 resize-none" aria-label={`Action ${i + 1}, ${nom}`} maxLength={200} value={t} placeholder={i ? "Une autre action" : "Par exemple : faire 5 exercices"}
            onChange={(e) => ecrire(i, e.target.value.replace(/\n+/g, " "))} />
          {i < taches.length && <button type="button" className="grid size-12 shrink-0 place-items-center rounded-2xl text-lg text-doux" aria-label={`Retirer l'action ${i + 1}, ${nom}`} onClick={() => changer(taches.filter((_, k) => k !== i))}>✕</button>}
        </div>))}
      {(prises.length === 1 || prises.length === 2) && <p className="text-sm text-doux">Avec 3 actions ou plus, tes journées varient davantage.</p>}
      {libres.length > 0 && <div><p className="mb-2 text-sm text-doux">Des idées, à toucher pour les ajouter :</p>
        <div className="flex flex-col gap-2">{libres.map((x) => <button key={x} type="button" className="min-h-12 rounded-2xl border border-dashed border-doux px-4 py-2 text-left" onClick={() => changer([...taches.filter((t) => t.trim()), x])}><span aria-hidden="true" className="font-bold text-vent">+ </span>{x}</button>)}</div></div>}
    </fieldset>
  );
}
