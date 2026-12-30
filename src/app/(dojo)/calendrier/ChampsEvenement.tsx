import { Champ } from "@/components/Formulaire";
import type { ChoixTaches } from "@/server/lecture-productivite";
import { RAPPELS } from "@/domain/productivite/schema";
import { Choix, Zone } from "../projets/Champs";

export function ChampsEvenement({ e, choix, endroits }: { e: { titre: string; description: string; date: string; debut: string | null; fin: string | null; task_id: string | null; rappel: number | null }; choix: ChoixTaches; endroits?: Record<string, string> }) {
  const groupes = choix.filter((p) => p.taches.length);
  return (
    <>
      <Champ nom="titre" label="Titre" placeholder="Appeler le fournisseur" defaultValue={e.titre} maxLength={200} required />
      <Champ nom="date" label="Jour" type="date" defaultValue={e.date} required />
      <div className="grid grid-cols-2 gap-4">
        <Champ nom="debut" label="Début" type="time" defaultValue={e.debut?.slice(0, 5) ?? ""} />
        <Champ nom="fin" label="Fin" type="time" defaultValue={e.fin?.slice(0, 5) ?? ""} />
      </div>
      <p className="-mt-2 text-sm text-doux">Sans heure, l'événement dure toute la journée.</p>
      <div><Choix nom="rappel" label="Rappel" options={RAPPELS} defaultValue={e.rappel ?? ""} /><p className="mt-1 text-sm text-doux">Pour une journée entière, le rappel compte à partir de 8 h.</p></div>
      {endroits && Object.keys(endroits).length > 1 && <Choix nom="espace" label="Qui voit cet événement ?" options={endroits} />}
      {groupes.length > 0 && <div><label className="etiquette" htmlFor="task_id">Lier à une tâche (facultatif)</label>
        <select id="task_id" name="task_id" className="champ" defaultValue={e.task_id ?? ""}><option value="">Aucune</option>
          {groupes.map((p) => <optgroup key={p.id} label={p.nom}>{p.taches.map((t) => <option key={t.id} value={t.id}>{t.titre}</option>)}</optgroup>)}</select>{endroits && Object.keys(endroits).length > 1 && <p className="mt-1 text-sm text-doux">Lié à une tâche, l'événement est vu par les mêmes personnes que la tâche.</p>}</div>}
      <Zone nom="description" label="Notes (facultatif)" defaultValue={e.description} maxLength={2000} />
    </>
  );
}
