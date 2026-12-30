import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { AIDE_ROLES, lireCodeEquipe, ROLES } from "@/domain/equipe/schema";
import { apercuEquipe } from "@/server/lecture-equipes";
import { OublierInvitation, Rejoindre } from "../Actions";

export const metadata: Metadata = { title: "Rejoindre une équipe" };

export default async function PageRejoindre({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const q = (await searchParams).code, code = lireCodeEquipe((typeof q === "string" ? q : (await cookies()).get("invitation")?.value ?? "").slice(0, 200));
  const a = code ? await apercuEquipe(code) : null;
  if (a === "trop") return <><h1>Attends un peu</h1><p>Tu as ouvert beaucoup d'invitations en peu de temps. Réessaie dans une heure.</p><Link className="btn-bord" href="/">Retour à l'accueil</Link></>;
  if (!a || !code) return <><OublierInvitation /><h1>Cette invitation ne marche plus</h1><p>Elle a déjà servi, elle a été annulée ou elle a expiré. Demande un nouveau lien à la personne qui t'invite.</p><Link className="btn-bord" href="/equipes">Voir mes équipes</Link></>;
  if (a.deja) return <><OublierInvitation /><h1>Tu fais déjà partie de l'équipe {a.equipe}</h1><p>Le lien reste valable pour quelqu'un d'autre.</p><Link className="btn" href={`/equipes/${a.deja}`}>Ouvrir l'équipe</Link></>;
  return (
    <>
      <h1 className="wrap-anywhere">{a.par} t'invite dans l'équipe {a.equipe}</h1>
      <section className="carte flex flex-col gap-3">
        <p><strong>Ton rôle : {ROLES[a.role]}.</strong> {AIDE_ROLES[a.role]}</p>
        <p>L'équipe verra ton prénom et ce que tu fais dans ses projets. Tes objectifs, tes notes et tes projets personnels restent privés.</p>
        <Rejoindre code={code} />
      </section>
    </>
  );
}
