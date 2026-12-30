"use client";
import { useRef } from "react";
import { commenter, supprimerCommentaire } from "@/server/equipes";
import type { Commentaire } from "@/server/lecture-equipes";
import { Ajout, Confirmer } from "./Actions";

type Props = { tache: string; liste: Commentaire[]; noms: Record<string, string>; moi: string; fuseau: string; ecrire: boolean; moderer: boolean; citer: string[] };

export function Commentaires({ tache, liste, noms, moi, fuseau, ecrire, moderer, citer }: Props) {
  const zone = useRef<HTMLTextAreaElement>(null);
  const quand = new Intl.DateTimeFormat("fr", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: fuseau });
  const ajouter = (prenom: string) => {
    const z = zone.current!, avant = z.value && !/\s$/.test(z.value) ? " " : "";
    z.value += `${avant}@${prenom} `; z.focus();
  };
  return (
    <section className="carte flex flex-col gap-3"><h2>Commentaires</h2>
      {liste.length ? <ul className="divide-y divide-trait">{liste.map((c) => (
        <li key={c.id} className="flex flex-col gap-1 py-3"><p className="text-sm"><strong className="wrap-anywhere">{(c.auteur_id && noms[c.auteur_id]) ?? "Ancien membre"}</strong><span className="text-doux"> · {quand.format(new Date(c.cree_le))}</span></p>
          <p className="whitespace-pre-line wrap-anywhere">{c.texte}</p>
          {(moderer || c.auteur_id === moi) && <div className="self-start text-sm"><Confirmer bouton="Supprimer" question="Supprimer ce commentaire pour toujours ?" action={supprimerCommentaire.bind(null, c.id)} /></div>}</li>))}</ul>
        : <p className="text-doux">{ecrire ? "Pose une question ou donne des nouvelles de cette tâche." : "Aucun commentaire pour le moment."}</p>}
      {ecrire && <Ajout action={commenter.bind(null, tache)} bouton="Envoyer le commentaire">
        <div><label className="etiquette" htmlFor="commentaire">Ton commentaire</label><textarea ref={zone} id="commentaire" name="texte" className="champ" rows={3} maxLength={2000} required /></div>
        {citer.length > 0 && <div className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Prévenir quelqu'un"><span className="text-doux">Prévenir :</span>{citer.map((p) => <button key={p} type="button" className="min-h-11 rounded-full border border-trait bg-plein px-4 font-semibold wrap-anywhere" onClick={() => ajouter(p)}>@{p}</button>)}</div>}
      </Ajout>}
    </section>
  );
}
