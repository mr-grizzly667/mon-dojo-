import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { momentDuJour } from "@/domain/dates";
import { presenter } from "@/domain/motivation/titre";
import { COL_MISSION, defiDeLaMission, derniereNote, lu, missionsDuJour } from "@/server/lecture";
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
  const [o, note, duJour, defi, derniere] = await Promise.all([
    sb.from("goals").select("nom,icone,unite").eq("id", m.goal_id).single(),
    sb.from("mission_notes").select("note").eq("mission_id", id).maybeSingle(),
    missionsDuJour(),
    defiDeLaMission(id),
    m.statut === "a_faire" ? derniereNote(m.goal_id) : null,
  ]);
  const objectif = lu<{ nom: string; icone: string; unite: string | null }>(o);
  const { titre, detail } = presenter(m.titre);
  return (
    <main data-moment={momentDuJour(profil.fuseau)} className="mx-auto flex min-h-dvh max-w-lg flex-col gap-5 p-5 pb-8">
      <Link className="btn-texte -ml-3 self-start" href="/">Retour</Link>
      <header><p className="text-doux">{objectif.icone} {objectif.nom}</p><h1 className="wrap-anywhere">{titre}</h1>{detail && <details className="mt-2"><summary className="min-h-11 content-center font-semibold text-vent">Lire le texte complet</summary><p className="wrap-anywhere">{m.titre}</p></details>}</header>
      <Seance mission={m} titre={titre} defi={defi} unite={objectif.unite} icone={objectif.icone} modifier={(await searchParams).modifier === "1"} note={lu<{ note: string } | null>(note)?.note ?? ""} derniere={derniere} jour={jour}
        faites={duJour.faites.filter((x) => x.id !== id).length + 1} suivantes={duJour.aFaire.filter((x) => x.id !== id).map((x) => ({ id: x.id, titre: x.titre, minutes: x.minutes }))} />
    </main>
  );
}
