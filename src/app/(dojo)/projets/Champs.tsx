import { ICONES_PROJET, PRIORITES, STATUTS_PROJET } from "@/domain/projet/schema";
import { Champ } from "@/components/Formulaire";
import type { Projet } from "@/server/types";

export function Zone({ nom, label, ...reste }: { nom: string; label: string } & React.ComponentProps<"textarea">) {
  return <div><label className="etiquette" htmlFor={nom}>{label}</label><textarea id={nom} name={nom} className="champ" rows={3} {...reste} /></div>;
}

export function Choix({ nom, label, options, ...reste }: { nom: string; label: string; options: Record<string, string> } & React.ComponentProps<"select">) {
  return (
    <div><label className="etiquette" htmlFor={nom}>{label}</label>
      <select id={nom} name={nom} className="champ" {...reste}>{Object.entries(options).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></div>
  );
}

export function ChampsProjet({ projet: p }: { projet?: Projet }) {
  return (
    <>
      <Champ nom="nom" label="Nom du projet" placeholder="Ouvrir ma boutique en ligne" defaultValue={p?.nom} maxLength={120} required />
      <fieldset><legend className="etiquette">Icône</legend>
        <div className="grid grid-cols-6 gap-2">{ICONES_PROJET.map((i) => (
          <label key={i} className="choix px-1 text-2xl"><input type="radio" name="icone" value={i} className="sr-only" defaultChecked={i === (p?.icone ?? ICONES_PROJET[0])} />{i}</label>))}</div>
      </fieldset>
      <Zone nom="description" label="Description (facultatif)" defaultValue={p?.description} maxLength={2000} />
      <Champ nom="categorie" label="Catégorie (facultatif)" placeholder="Travail, études, maison…" defaultValue={p?.categorie} maxLength={40} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Champ nom="debut" label="Début (facultatif)" type="date" defaultValue={p?.debut ?? ""} />
        <Champ nom="echeance" label="Échéance (facultatif)" type="date" defaultValue={p?.echeance ?? ""} />
        <Choix nom="priorite" label="Priorité" options={PRIORITES} defaultValue={p?.priorite ?? "normale"} />
        {p && <Choix nom="statut" label="Statut" options={STATUTS_PROJET} defaultValue={p.statut} />}
      </div>
    </>
  );
}
