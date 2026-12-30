"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Message } from "@/components/Message";
import { lireCodeEquipe, ROLES, type Role } from "@/domain/equipe/schema";
import { changerRole, rejoindreEquipe } from "@/server/equipes";
import { useAction } from "../projets/Actions";

const oublier = () => { document.cookie = "invitation=; max-age=0; path=/"; };
/** L'invitation gardée a servi ou ne marche plus : on ne la propose plus. */
export function OublierInvitation() { useEffect(oublier, []); return null; }

export function OuvrirInvitation() {
  const router = useRouter(), [lien, setLien] = useState(""), [erreur, setErreur] = useState<string>();
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); const c = lireCodeEquipe(lien); if (c) router.push(`/equipes/rejoindre?code=${c}`); else setErreur("Ce lien n'est pas une invitation d'équipe. Copie-le en entier."); }}>
      <div><label className="etiquette" htmlFor="lien">Lien reçu</label><input id="lien" className="champ" value={lien} onChange={(e) => { setLien(e.target.value); setErreur(undefined); }} maxLength={300} autoComplete="off" required /></div>
      <Message retour={{ erreur }} />
      <button className="btn-bord">Voir l'invitation</button>
    </form>
  );
}

export function Rejoindre({ code }: { code: string }) {
  const { occupe, erreur, faire } = useAction(), router = useRouter();
  return (
    <>
      {erreur && <Message retour={{ erreur }} />}
      <button className="btn" disabled={occupe} onClick={() => faire(async () => { oublier(); return rejoindreEquipe(code); })}>{occupe ? "Un instant…" : "Rejoindre l'équipe"}</button>
      <button className="btn-bord" onClick={() => { oublier(); router.replace("/equipes"); }}>Non merci</button>
    </>
  );
}

export function RoleMembre({ equipe, membre, prenom, role, choix }: { equipe: string; membre: string; prenom: string; role: Role; choix: Role[] }) {
  const { occupe, erreur, faire } = useAction();
  return (
    <>
      <label className="min-w-40 flex-1"><span className="sr-only">Rôle : {prenom}</span>
        <select key={role} className="champ" defaultValue={role} disabled={occupe} onChange={(e) => { const s = e.target, v = s.value; faire(async () => { const r = await changerRole(equipe, membre, v); if (r.erreur) s.value = role; return r; }); }}>{choix.map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}</select></label>
      {erreur && <div className="basis-full"><Message retour={{ erreur }} /></div>}
    </>
  );
}
