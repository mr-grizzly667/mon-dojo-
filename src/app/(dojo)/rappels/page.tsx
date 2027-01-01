import type { Metadata } from "next";
import Link from "next/link";
import { lu, objectifs } from "@/server/lecture";
import { clePublique } from "@/server/push";
import { moi } from "@/server/supabase";
import { ReglageAvis } from "../notifications/Actions";
import { CetAppareil, HeureRappel } from "./Reglages";

export const metadata: Metadata = { title: "Rappels" };

export default async function Rappels() {
  const { sb, profil } = await moi();
  const [tous, r, p, a] = await Promise.all([objectifs(), sb.from("goal_reminders").select("goal_id,heure"), sb.from("profiles").select("notif_push").eq("id", profil.id).maybeSingle(), sb.from("push_subscriptions").select("endpoint")]);
  const heures = new Map(lu<{ goal_id: string; heure: string }[]>(r).map((x) => [x.goal_id, x.heure.slice(0, 5)]));
  const actifs = tous.filter((o) => o.statut === "actif");
  const app = { cle: clePublique(), inscrits: lu<{ endpoint: string }[]>(a).map((x) => x.endpoint) };
  return (
    <>
      <header><h1>Rappels</h1><p className="text-doux">Choisis ce qui peut te prévenir, et quand.</p></header>
      <CetAppareil {...app} regles={actifs.some((o) => heures.has(o.id))} />
      <section className="carte"><h2>Mes objectifs</h2>
        <p className="text-sm text-doux">Au plus 3 rappels par jour. Aucun les jours de repos, ni quand tu as déjà fini. Heure de ton fuseau : {profil.fuseau.split("/").at(-1)!.replaceAll("_", " ")}. Des rappels proches arrivent ensemble. Si tu fais une pause, ils s'espacent, puis s'arrêtent après 6 semaines.</p>
        {actifs.length ? <ul className="divide-y divide-trait">{actifs.map((o) => <HeureRappel key={o.id} id={o.id} nom={`${o.icone} ${o.nom}`} heure={heures.get(o.id) ?? null} {...app} />)}</ul> : <p className="mt-3">Active un objectif pour choisir une heure.</p>}
      </section>
      <section className="carte flex flex-col gap-2"><h2>Autres notifications</h2><p>Échéances, événements, équipes et résumé du lundi. Tu les retrouves toujours dans <Link className="font-semibold text-vent underline underline-offset-4" href="/notifications">Notifications</Link>.</p>
        <ReglageAvis actif={lu<{ notif_push: boolean } | null>(p)?.notif_push ?? true} /><p className="text-sm text-doux">Rien entre 21 h 30 et 7 h, sauf un rappel d'événement que tu as choisi.</p></section>
      <Link className="btn-texte" href="/profil">Retour au profil</Link>
    </>
  );
}
