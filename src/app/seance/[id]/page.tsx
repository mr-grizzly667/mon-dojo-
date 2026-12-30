import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { momentDuJour } from "@/domain/dates";
import { COL_MISSION, lu, missionsDuJour } from "@/server/lecture";
import { moi } from "@/server/supabase";
import type { Mission } from "@/server/types";
import { Seance } from "./Seance";

export const metadata: Metadata = { title: "Séance" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ modifier?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { sb, jour, profil } = await moi();
  const m = lu<Mission | null>(await sb.from("missions").select(COL_MISSION).eq("id", id).maybeSingle());
  if (!m) notFound();
  const [o, note, duJour] = await Promise.all([
    sb.from("goals").select("nom,icone,unite").eq("id", m.goal_id).single(),
    sb.from("mission_notes").select("note").eq("mission_id", id).maybeSingle(),
    missionsDuJour(),
  ]);
  const objectif = lu<{ nom: string; icone: string; unite: string | null }>(o);
  return (
    <main data-moment={momentDuJour(profil.fuseau)} className="mx-auto flex min-h-dvh max-w-lg flex-col gap-5 p-5 pb-8">
      <Link className="btn-texte -ml-3 self-start" href="/">Retour</Link>
      <header><p className="text-doux">{objectif.icone} {objectif.nom}</p><h1>{m.titre}</h1></header>
      <Seance mission={m} unite={objectif.unite} icone={objectif.icone} modifier={(await searchParams).modifier === "1"} note={lu<{ note: string } | null>(note)?.note ?? ""} jour={jour}
        faites={duJour.faites.filter((x) => x.id !== id).length + 1} suivantes={duJour.aFaire.filter((x) => x.id !== id).map((x) => ({ id: x.id, titre: x.titre, minutes: x.minutes }))} />
    </main>
  );
}
