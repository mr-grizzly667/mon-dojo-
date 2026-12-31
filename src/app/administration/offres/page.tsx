import type { Metadata } from "next";
import Link from "next/link";
import { Champ, Formulaire } from "@/components/Formulaire";
import { direPrix, type Offre } from "@/domain/offre";
import { modifierOffre, regler } from "@/server/administration";
import { admin, reglagesAdmin } from "@/server/lecture-administration";
import { offres } from "@/server/lecture-offre";

export const metadata: Metadata = { title: "Offres et réglages" };
function Case({ nom, label, coche }: { nom: string; label: string; coche: boolean }) {
  return <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" name={nom} value="oui" defaultChecked={coche} className="size-6 shrink-0 accent-(--vent)" />{label}</label>;
}
function Modifier({ o }: { o: Offre }) {
  const id = (n: string) => ({ nom: n, id: `${o.code}-${n}` }), nombre = { type: "number", inputMode: "numeric", required: true } as const;
  return (
    <details className="carte"><summary><strong>{o.nom}</strong> · {direPrix(o)}</summary><div className="mt-4"><Formulaire action={modifierOffre.bind(null, o.code)} bouton="Enregistrer">
      <Champ {...id("nom")} label="Nom" defaultValue={o.nom} maxLength={30} required />
      {o.code === "gratuit" ? <input type="hidden" name="prix" value="0" /> : <Champ {...id("prix")} label={`Prix en FCFA par ${o.par_membre ? "personne et par mois" : "mois"}`} {...nombre} min={0} max={10000000} defaultValue={o.prix} />}
      <div className="grid gap-4 sm:grid-cols-2"><Champ {...id("projets")} label="Projets actifs par espace" {...nombre} min={1} max={200} defaultValue={o.projets_max} /><Champ {...id("ia")} label="Demandes à l'IA par mois" {...nombre} min={0} max={10000} defaultValue={o.ia_mois} />
        <Champ {...id("equipes")} label="Équipes à créer" {...nombre} min={0} max={20} defaultValue={o.equipes_max} /><Champ {...id("membres")} label="Personnes par équipe" {...nombre} min={1} max={50} defaultValue={o.membres_max} /></div>
      <Case nom="stats" label="Statistiques sur 12 mois" coche={o.stats_longues} /><Case nom="suivi" label="Suivi du travail de chaque membre" coche={o.suivi_equipe} /></Formulaire></div></details>
  );
}

export default async function Offres() {
  await admin();
  const [liste, r] = await Promise.all([offres(), reglagesAdmin()]);
  return (
    <>
      <h1>Offres et réglages</h1>
      <p className="max-w-2xl text-doux">Un changement est visible tout de suite, sur la page <Link className="font-semibold text-vent underline underline-offset-4" href="/tarifs">Tarifs</Link> et pour toutes les personnes qui ont l'offre. Baisser une limite n'efface rien.</p>
      {liste.map((o) => <Modifier key={JSON.stringify(o)} o={o} />)}
      <section className="carte flex flex-col gap-4"><h2>Réglages du site</h2><Formulaire key={JSON.stringify(r)} action={regler} bouton="Enregistrer les réglages">
        <Case nom="actif" label="L'IA répond aux questions" coche={r.actif} />
        <Champ nom="plafond" label="Dépense maximale de l'IA par mois, en dollars" type="number" inputMode="decimal" step="0.01" min={0} max={1000} defaultValue={r.plafond / 1e6} aide={`Pour tout le site. Modèle utilisé : ${r.modele}.`} required />
        <div><label className="etiquette" htmlFor="consignes">Comment payer</label><textarea id="consignes" name="consignes" className="champ min-h-32" maxLength={600} defaultValue={r.consignes} aria-describedby="consignes-aide" /><p id="consignes-aide" className="mt-1 text-sm text-doux">Montré à chaque personne qui a envoyé une demande. Par exemple : le numéro Mobile Money et ce qu'il faut écrire dans le message. N'écris jamais de code secret ici.</p></div></Formulaire></section>
    </>
  );
}
