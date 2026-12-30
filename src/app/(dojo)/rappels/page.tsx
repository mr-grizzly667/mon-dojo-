import type { Metadata } from "next";
import Link from "next/link";
import { lu, objectifs } from "@/server/lecture";
import { clePublique } from "@/server/push";
import { moi } from "@/server/supabase";
import { CetAppareil, HeureRappel } from "./Reglages";

export const metadata: Metadata = { title: "Rappels" };

export default async function Rappels() {
  const { sb, profil } = await moi();
  const [tous, r] = await Promise.all([objectifs(), sb.from("goal_reminders").select("goal_id,heure")]);
  const heures = new Map(lu<{ goal_id: string; heure: string }[]>(r).map((x) => [x.goal_id, x.heure.slice(0, 5)]));
  const actifs = tous.filter((o) => o.statut === "actif");
  return (
    <>
      <header><h1>Rappels</h1><p className="text-doux">Au plus 3 par jour. Aucun les jours de repos, ni quand tu as déjà fini.</p></header>
      <CetAppareil cle={clePublique()} />
      <section className="carte"><h2>Mes heures</h2>
        <p className="text-sm text-doux">Heure de ton fuseau : {profil.fuseau.split("/").at(-1)!.replaceAll("_", " ")}. Des rappels proches arrivent ensemble.</p>
        {actifs.length ? <ul className="divide-y divide-trait">{actifs.map((o) => <HeureRappel key={o.id} id={o.id} nom={`${o.icone} ${o.nom}`} heure={heures.get(o.id) ?? null} />)}</ul> : <p className="mt-3">Active un objectif pour choisir une heure.</p>}
      </section>
      <Link className="btn-texte" href="/profil">Retour au profil</Link>
    </>
  );
}
