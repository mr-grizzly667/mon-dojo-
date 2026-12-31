"use client";
import { useActionState, useEffect, useRef, useState, startTransition } from "react";
import { Kaze } from "@/components/Kaze";
import { Message } from "@/components/Message";
import { lignes, NOMS_TYPES, type Proposition } from "@/domain/assistant/propositions";
import { accorderIA, confirmerPropositions, demander } from "@/server/assistant";
import type { Echange } from "@/server/lecture-assistant";
import type { Retour } from "@/server/types";
import { useAction } from "../projets/Actions";

const PANNE: Retour = { erreur: "Pas de réponse. Vérifie ta connexion, puis recharge la page avant de réessayer." };
const IDEES = ["Explique-moi mes priorités du jour", "Propose-moi un planning pour la semaine", "Quels projets risquent un retard, et que faire ?", "Fais mon bilan de la semaine", "Fais mon bilan du mois"];

export function Demande({ conversation, tache, depart = "", reste }: { conversation?: string; tache?: string; depart?: string; reste: number }) {
  const zone = useRef<HTMLTextAreaElement>(null);
  const [retour, envoyer, occupe] = useActionState(async (e: Retour, f: FormData) => {
    try { return await demander(e, f); } catch (x) { if ((x as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) throw x; return PANNE; }
  }, {});
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => envoyer(f)); }}>
      {conversation && <input type="hidden" name="conversation" value={conversation} />}{tache && <input type="hidden" name="tache" value={tache} />}
      {!conversation && <ul className="flex flex-wrap gap-2" aria-label="Idées de questions">{IDEES.map((i) => <li key={i}><button type="button" disabled={occupe} className="min-h-11 rounded-2xl border border-doux bg-plein px-4 py-2 text-left text-sm font-semibold" onClick={() => { zone.current!.value = i; zone.current!.focus(); }}>{i}</button></li>)}</ul>}
      <div><label className="etiquette" htmlFor="question">{conversation ? "Continuer la conversation" : "Ta question"}</label>
        <textarea ref={zone} id="question" name="question" className="champ" rows={3} maxLength={1000} required defaultValue={depart} readOnly={occupe} /></div>
      <Message retour={retour} />
      <button className="btn" disabled={occupe}>{occupe ? "Sensei Kaze réfléchit…" : "Demander"}</button>
      <p className="text-sm text-doux" aria-live="polite">{occupe ? "La réponse arrive en général en moins d'une minute." : reste > 1 ? `Il te reste ${reste} demandes ce mois-ci.` : "Il te reste 1 demande ce mois-ci."}</p>
    </form>
  );
}

function Ligne({ p, children }: { p: Proposition; children?: React.ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-bold text-vent">{NOMS_TYPES[p.type]}</span><span className="block font-semibold wrap-anywhere">{p.titre}</span>
      {p.dans && <span className="block text-sm text-doux wrap-anywhere">{p.dans}</span>}
      {lignes(p).map((l) => <span key={l.nom} className="block text-sm">{l.nom} : {l.avant !== null && <><span className="text-doux">{l.avant}</span> <span aria-hidden="true">→</span><span className="sr-only">devient</span> </>}<strong>{l.apres}</strong></span>)}
      {p.equipe && <span className="block text-sm font-semibold">Visible par l'équipe {p.equipe}</span>}
      {p.pourquoi && <span className="block text-sm text-doux wrap-anywhere">{p.pourquoi}</span>}{children}
    </span>
  );
}

function Propositions({ e }: { e: Echange }) {
  const [choix, setChoix] = useState<number[]>([]), [occupe, setOccupe] = useState(false), [retour, setRetour] = useState<Retour>({});
  const repondre = (l: number[]) => { setOccupe(true); startTransition(async () => { const r = await confirmerPropositions(e.id, l).catch(() => PANNE); setOccupe(false); setRetour(r); }); };
  if (e.etat !== "attente") return (
    <div className="carte flex flex-col gap-2"><p className="font-semibold">{e.etat === "appliquee" ? `✓ ${e.choix!.length > 1 ? `${e.choix!.length} changements enregistrés` : "1 changement enregistré"}` : "Tu n'as rien changé."}</p>
      {e.etat === "appliquee" && <ul className="divide-y divide-trait">{e.propositions.map((p, i) => e.choix!.includes(i) && <li key={i} className="flex py-3"><Ligne p={p} /></li>)}</ul>}</div>
  );
  const tout = choix.length === e.propositions.length, n = choix.length;
  return (
    <fieldset className="carte flex min-w-0 flex-col gap-3" disabled={occupe} aria-labelledby={`choix-${e.id}`}><p id={`choix-${e.id}`} className="font-bold">Coche ce que tu acceptes</p>
      <p className="text-sm text-doux">Rien n'est modifié avant ta confirmation.</p>
      <ul className="divide-y divide-trait">{e.propositions.map((p, i) => (
        <li key={i}><label className="flex cursor-pointer items-start gap-3 py-3"><input type="checkbox" className="mt-1 size-6 shrink-0 accent-(--vent)" checked={choix.includes(i)} onChange={(x) => setChoix(x.target.checked ? [...choix, i] : choix.filter((c) => c !== i))} /><Ligne p={p} /></label></li>))}</ul>
      {e.propositions.length > 1 && <button type="button" className="btn-texte self-start px-0" onClick={() => setChoix(tout ? [] : e.propositions.map((_, i) => i))}>{tout ? "Tout décocher" : "Tout cocher"}</button>}
      <Message retour={retour} />
      <div className="flex flex-wrap gap-2"><button type="button" className="btn" disabled={!n || occupe} onClick={() => repondre(choix)}>{occupe ? "Un instant…" : n > 1 ? `Enregistrer ces ${n} changements` : n ? "Enregistrer ce changement" : "Enregistrer mes choix"}</button>
        <button type="button" className="btn-bord" onClick={() => repondre([])}>Non merci</button></div>
    </fieldset>
  );
}

export function Fil({ liste }: { liste: Echange[] }) {
  const fin = useRef<HTMLLIElement>(null), dernier = liste.at(-1)?.id;
  // Amène à la dernière réponse, surtout sur un petit écran.
  useEffect(() => { fin.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [dernier]);
  return (
    <ol className="flex flex-col gap-4" aria-label="Conversation">{liste.map((e) => (
      <li key={e.id} ref={e.id === dernier ? fin : undefined} className="scroll-mt-4">{e.auteur === "moi"
        ? <p className="ml-10 rounded-3xl rounded-br-md border border-trait bg-plein px-5 py-3 whitespace-pre-line wrap-anywhere"><span className="sr-only">Toi : </span>{e.texte}</p>
        : <div className="flex flex-col gap-4"><div className="flex items-start gap-3"><Kaze className="size-12" /><p className="min-w-0 flex-1 rounded-3xl rounded-tl-md bg-teinte px-5 py-4 whitespace-pre-line wrap-anywhere"><span className="sr-only">Sensei Kaze : </span>{e.texte}</p></div>{e.etat && <Propositions key={e.etat} e={e} />}</div>}</li>))}</ol>
  );
}

export function Activer() {
  const { occupe, erreur, faire } = useAction();
  return <><button className="btn" disabled={occupe} onClick={() => faire(() => accorderIA(true))}>{occupe ? "Un instant…" : "Activer l'IA"}</button>{erreur && <Message retour={{ erreur }} />}</>;
}
