"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Message } from "@/components/Message";
import { ENCOURAGEMENTS } from "@/domain/motivation/encouragements";
import { accepter, annulerInvitation, copierProgramme, debloquer, ecrire, encourager, inviter, marquerLu, partager, quitter, signaler } from "@/server/binome";
import type { Retour } from "@/server/types";

function useAction() {
  const [occupe, demarrer] = useTransition();
  const [retour, setRetour] = useState<Retour>({});
  const lancer = (a: () => Promise<Retour>, fin?: () => void) => demarrer(async () => {
    try { const r = await a(); setRetour(r ?? {}); if (!r?.erreur) fin?.(); }
    catch (e) { if ((e as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw e; setRetour({ erreur: "Pas de connexion. Réessaie dans un instant." }); }
  });
  return { occupe, retour, lancer };
}
const oublierInvitation = () => { document.cookie = "invitation=; max-age=0; path=/"; };

export function Inviter({ invitation }: { invitation: { code: string; fin: string } | null }) {
  const { occupe, retour, lancer } = useAction();
  const [info, setInfo] = useState("");
  if (!invitation) return <><Message retour={retour} /><button className="btn" disabled={occupe} onClick={() => lancer(inviter)}>Créer une invitation</button></>;
  const lien = () => `${location.origin}/invitation/${invitation.code}`;
  const copier = async () => { try { await navigator.clipboard.writeText(lien()); setInfo("Lien copié. Colle-le dans un message."); } catch { setInfo(`Copie ce lien : ${lien()}`); } };
  const envoyer = async () => {
    if (!navigator.share) return copier();
    try { await navigator.share({ title: "Mon Dojo", text: "Rejoins-moi sur Mon Dojo pour avancer à deux !", url: lien() }); } catch (e) { if ((e as Error).name !== "AbortError") copier(); }
  };
  return (
    <>
      <p>Ton code, valable jusqu'au {invitation.fin} :</p>
      <p className="rounded-xl bg-teinte py-3 text-center text-2xl font-extrabold tracking-widest">{invitation.code.slice(0, 5)}-{invitation.code.slice(5)}</p>
      <button className="btn" onClick={envoyer}>Envoyer le lien</button>
      <button className="btn-bord" onClick={copier}>Copier le lien</button>
      {info && <p role="status" className="wrap-anywhere">{info}</p>}
      <Message retour={retour} />
      <button className="btn-texte" disabled={occupe} onClick={() => lancer(annulerInvitation)}>Annuler cette invitation</button>
    </>
  );
}

export function Accepter({ code, prenom }: { code: string; prenom: string }) {
  const { occupe, retour, lancer } = useAction(), router = useRouter();
  const fermer = () => { oublierInvitation(); router.replace("/binome"); router.refresh(); };
  return (
    <section className="carte arrive flex flex-col gap-3 border-2 border-indigo">
      <h2>{prenom} t'invite à avancer à deux</h2>
      <p>Vous verrez seulement les objectifs que chacun choisit de partager. Rien n'est partagé au départ.</p>
      <Message retour={retour} />
      <button className="btn" disabled={occupe} onClick={() => lancer(() => accepter(code), fermer)}>Accepter</button>
      <button className="btn-bord" onClick={fermer}>Non merci</button>
    </section>
  );
}

/** L'invitation gardée n'est plus valable : on l'oublie pour ne plus la proposer. */
export function OublierInvitation() { useEffect(oublierInvitation, []); return null; }

export function EntrerCode() {
  const router = useRouter();
  const [code, setCode] = useState("");
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); router.push(`/binome?code=${encodeURIComponent(code)}`); }}>
      <div><label className="etiquette" htmlFor="code">Code reçu</label><input id="code" className="champ tracking-widest uppercase" value={code} onChange={(e) => setCode(e.target.value)} maxLength={20} autoComplete="off" autoCapitalize="characters" required /></div>
      <button className="btn-bord">Voir l'invitation</button>
    </form>
  );
}

/** Rafraîchit la page toutes les 20 secondes, seulement quand elle est affichée. */
export function Actualiser({ dernier }: { dernier?: string }) {
  const router = useRouter();
  useEffect(() => { marquerLu().catch(() => {}); }, [dernier]);
  useEffect(() => {
    const voir = () => { if (document.visibilityState === "visible" && navigator.onLine) router.refresh(); };
    const t = setInterval(voir, 20_000);
    document.addEventListener("visibilitychange", voir);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", voir); };
  }, [router]);
  return null;
}

export function Discussion({ prenom }: { prenom: string }) {
  const { occupe, retour, lancer } = useAction();
  const [texte, setTexte] = useState("");
  const [envoye, setEnvoye] = useState("");
  return (
    <>
      <div className="flex flex-col gap-2" role="group" aria-label={`Encourager ${prenom}`}>{ENCOURAGEMENTS.map((e, i) => (
        <button key={e} className="btn-bord justify-start text-left" disabled={occupe} onClick={() => lancer(() => encourager(i), () => setEnvoye(e))}>{e}</button>))}</div>
      <p role="status" className="sr-only">{envoye && `Envoyé : ${envoye}`}</p>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); lancer(() => ecrire(texte), () => setTexte("")); }}>
        <div><label className="etiquette" htmlFor="texte">Ou écris un petit mot</label><textarea id="texte" className="champ" rows={2} maxLength={200} value={texte} onChange={(e) => setTexte(e.target.value)} required /></div>
        <Message retour={retour} />
        <button className="btn" disabled={occupe}>Envoyer</button>
      </form>
    </>
  );
}

export function Partage({ id, nom, partage, programme, prenom }: { id: string; nom: string; partage: boolean; programme: boolean; prenom: string }) {
  const { occupe, retour, lancer } = useAction();
  const ligne = "flex min-h-12 cursor-pointer items-center gap-3";
  return (
    <li className="py-2">
      <label className={`${ligne} font-semibold`}><input type="checkbox" className="size-6 shrink-0 accent-indigo" checked={partage} disabled={occupe} onChange={(e) => { const v = e.target.checked; lancer(() => partager(id, v, false)); }} /><span className="wrap-anywhere">{nom}</span></label>
      {partage && <label className={`${ligne} pl-9 text-sm`}><input type="checkbox" className="size-6 shrink-0 accent-indigo" checked={programme} disabled={occupe} onChange={(e) => { const v = e.target.checked; lancer(() => partager(id, true, v)); }} />{prenom} peut copier mon programme</label>}
      <Message retour={retour} />
    </li>
  );
}

export function Copier({ id, nom }: { id: string; nom: string }) {
  const { occupe, retour, lancer } = useAction();
  const [ouvert, setOuvert] = useState(false), [raison, setRaison] = useState("");
  if (!ouvert) return <button className="btn-bord" onClick={() => setOuvert(true)}>Suivre aussi « {nom} »</button>;
  return (
    <form className="carte flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); lancer(() => copierProgramme(id, raison)); }}>
      <h3>Suivre aussi « {nom} »</h3>
      <p>Tu auras les mêmes étapes et les mêmes missions, à partir d'aujourd'hui.</p>
      <div><label className="etiquette" htmlFor={`raison-${id}`}>Pourquoi c'est important pour toi ?</label><textarea id={`raison-${id}`} className="champ" rows={2} maxLength={500} value={raison} onChange={(e) => setRaison(e.target.value)} required /><p className="mt-1 text-sm text-doux">Ta raison reste privée.</p></div>
      <Message retour={retour} />
      <button className="btn" disabled={occupe}>Créer mon objectif</button>
      <button type="button" className="btn-texte" onClick={() => setOuvert(false)}>Annuler</button>
    </form>
  );
}

export function Gerer({ prenom }: { prenom: string }) {
  const { occupe, retour, lancer } = useAction();
  const [vue, setVue] = useState<"" | "quitter" | "bloquer" | "signaler">(""), [motif, setMotif] = useState("");
  const bloquer = useRef<HTMLInputElement>(null);
  return (
    <details className="carte"><summary className="font-bold">Gérer mon binôme</summary>
      <div className="mt-3 flex flex-col gap-3">
        <Message retour={retour} />
        {vue === "" && <>
          <button className="btn-bord" onClick={() => setVue("quitter")}>Quitter le binôme</button>
          <button className="btn-bord" onClick={() => setVue("bloquer")}>Bloquer {prenom}</button>
          <button className="btn-texte" onClick={() => setVue("signaler")}>Signaler un problème</button></>}
        {(vue === "quitter" || vue === "bloquer") && <>
          <p>{vue === "quitter" ? "Vos messages seront effacés et plus rien ne sera partagé. Tes objectifs ne changent pas." : `Vous ne serez plus en binôme et ${prenom} ne pourra plus t'inviter. Vos messages seront effacés.`}</p>
          <button className="btn" disabled={occupe} onClick={() => lancer(() => quitter(vue === "bloquer"))}>{vue === "quitter" ? "Quitter le binôme" : `Bloquer ${prenom}`}</button>
          <button className="btn-bord" onClick={() => setVue("")}>Annuler</button></>}
        {vue === "signaler" && <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); const b = bloquer.current!.checked; lancer(() => signaler(motif, b), () => { setMotif(""); setVue(""); }); }}>
          <div><label className="etiquette" htmlFor="motif">Que s'est-il passé ?</label><textarea id="motif" className="champ" rows={3} maxLength={500} value={motif} onChange={(e) => setMotif(e.target.value)} required /></div>
          <p className="text-sm text-doux">Le responsable de l'app recevra ton texte et vos 30 derniers messages. {prenom} n'en saura rien.</p>
          <label className="flex min-h-12 items-center gap-3"><input ref={bloquer} type="checkbox" className="size-6 accent-indigo" />Bloquer aussi {prenom}</label>
          <button className="btn" disabled={occupe}>Envoyer le signalement</button>
          <button type="button" className="btn-bord" onClick={() => setVue("")}>Annuler</button></form>}
      </div>
    </details>
  );
}

export function Debloquer({ id, prenom }: { id: string; prenom: string }) {
  const { occupe, retour, lancer } = useAction();
  return <li className="flex flex-wrap items-center justify-between gap-2 py-1"><span>{prenom}</span><button className="btn-texte" disabled={occupe} onClick={() => lancer(() => debloquer(id))}>Débloquer</button><Message retour={retour} /></li>;
}
