"use client";
import { ActionsEtape } from "./ActionsEtape";

export type EtapeSaisie = { id?: string; titre: string; critere: string; taches: string[]; validee?: boolean };

export function EditeurEtapes({ etapes, changer, actions = false }: { etapes: EtapeSaisie[]; changer: (e: EtapeSaisie[]) => void; actions?: boolean }) {
  const maj = (i: number, m: Partial<EtapeSaisie>) => changer(etapes.map((e, k) => (k === i ? { ...e, ...m } : e)));
  return (
    <div className="flex flex-col gap-3">
      {etapes.map((e, i) => (
        <fieldset key={e.id ?? i} className="carte flex flex-col gap-3">
          <legend className="sr-only">Étape {i + 1}</legend>
          <label><span className="etiquette">Étape {i + 1}{e.validee && ", déjà validée"}</span>
            <input className="champ" value={e.titre} maxLength={120} onChange={(x) => maj(i, { titre: x.target.value })} /></label>
          <label><span className="etiquette">Elle est réussie quand…</span>
            <textarea className="champ" rows={2} value={e.critere} maxLength={300} onChange={(x) => maj(i, { critere: x.target.value })} /></label>
          {actions && !e.validee && <ActionsEtape nom={`étape ${i + 1}`} taches={e.taches} changer={(taches) => maj(i, { taches })} />}
          {etapes.length > 1 && !e.validee &&
            <button type="button" className="btn-texte self-start" onClick={() => changer(etapes.filter((_, k) => k !== i))}>Retirer l'étape {i + 1}</button>}
        </fieldset>
      ))}
      {etapes.length < 12 &&
        <button type="button" className="btn-bord" onClick={() => changer([...etapes, { titre: "", critere: "", taches: [] }])}>Ajouter une étape</button>}
    </div>
  );
}
