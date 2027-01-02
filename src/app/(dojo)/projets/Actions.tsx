"use client";
import Link from "next/link";
import { useActionState, useOptimistic, useRef, useState, useTransition } from "react";
import { Message } from "@/components/Message";
import { duree } from "@/domain/dates";
import { PRIORITES, STATUTS_TACHE, type StatutProjet, type StatutTache } from "@/domain/projet/schema";
import { atteindreJalon, changerStatutProjet, cocherSousTache, deplacerTache, supprimerJalon, supprimerSousTache } from "@/server/projets";
import type { Jalon, Retour, Tache } from "@/server/types";
import { Echeance, Urgence } from "./Etiquettes";

const PANNE: Retour = { erreur: "Pas de connexion. Réessaie dans un instant." };

/** Lance une action et garde son message d'erreur. */
export function useAction() {
  const [occupe, demarrer] = useTransition(), [erreur, setErreur] = useState<string>();
  // Une redirection passe par une exception : elle ne doit pas ressembler à une panne.
  const panne = (e: unknown) => { if ((e as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) throw e; return PANNE; };
  return { occupe, erreur, faire: (f: () => Promise<Retour>, avant?: () => void) => demarrer(async () => { avant?.(); setErreur((await f().catch(panne))?.erreur); }) };
}

/** Petit formulaire d'ajout : il se vide après chaque réussite, pour enchaîner. */
export function Ajout({ action, bouton, children }: { action: (e: Retour, f: FormData) => Promise<Retour>; bouton: string; children: React.ReactNode }) {
  const forme = useRef<HTMLFormElement>(null), [, demarrer] = useTransition();
  const [retour, envoyer, occupe] = useActionState(async (e: Retour, f: FormData) => {
    const r = await action(e, f).catch(() => PANNE);
    if (r.ok) { forme.current?.reset(); forme.current?.querySelector<HTMLElement>("input:not([type=hidden]), textarea")?.focus(); }
    return r;
  }, {});
  return (
    <form ref={forme} className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); demarrer(() => envoyer(f)); }}>
      {children}
      <button className="btn-bord" disabled={occupe}>{occupe ? "Un instant…" : bouton}</button>
      <Message retour={retour} />
    </form>
  );
}

/** Terminer, mettre en pause ou reprendre, sans passer par le formulaire. */
export function BoutonsProjet({ id, statut, fini }: { id: string; statut: StatutProjet; fini: boolean }) {
  const { occupe, erreur, faire } = useAction(), bouton = (s: StatutProjet, nom: string, style = "btn-bord") => <button key={nom} className={style} disabled={occupe} onClick={() => faire(() => changerStatutProjet(id, s))}>{nom}</button>;
  return (
    <div className="flex flex-col gap-3">
      {fini && statut === "actif" && <p className="rounded-2xl bg-teinte px-4 py-3">Toutes les tâches sont faites. Si le projet est fini, termine-le ici.</p>}
      <div className="flex flex-wrap gap-2">
        {statut === "actif" && <>{bouton("termine", "Terminer le projet", fini ? "btn" : "btn-bord")}{bouton("pause", "Mettre en pause")}</>}
        {statut === "pause" && <>{bouton("actif", "Reprendre le projet", "btn")}{bouton("termine", "Terminer le projet")}</>}
        {(statut === "termine" || statut === "archive") && bouton("actif", "Rouvrir le projet")}
      </div>
      {erreur && <p role="alert" className="font-semibold text-alerte">{erreur}</p>}
    </div>
  );
}

export function CaseTache({ tache: t }: { tache: Pick<Tache, "id" | "titre" | "statut"> }) {
  const { occupe, erreur, faire } = useAction(), finie = t.statut === "terminee", cochee = occupe ? !finie : finie;
  return (
    <>
      <button disabled={occupe} aria-pressed={cochee} aria-label={`${cochee ? "Rouvrir" : "Terminer"} : ${t.titre}`} onClick={() => faire(() => deplacerTache(t.id, finie ? "a_faire" : "terminee"))}
        className="-m-1.5 grid size-12 shrink-0 place-items-center disabled:opacity-100">
        <span className={`grid size-7 place-items-center rounded-full border-2 text-sm font-extrabold ${cochee ? "border-vent bg-vent text-sur" : "border-doux"}`}>{cochee && "✓"}</span>
      </button>
      {erreur && <span role="alert" className="order-last basis-full text-sm font-semibold text-alerte">{erreur}</span>}
    </>
  );
}

/** Le prénom du responsable, seulement dans un projet d'équipe. */
type Noms = Record<string, string> | undefined;

function Details({ t, jour, noms }: { t: Tache; jour: string; noms: Noms }) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-doux">
      <Urgence priorite={t.priorite} /><Echeance date={t.echeance} jour={jour} finie={t.statut === "terminee"} />
      {t.sous_total > 0 && <span>Sous-tâches : {t.sous_faites} sur {t.sous_total}</span>}{t.minutes_estimees && <span>{duree(t.minutes_estimees)}</span>}
      {noms && <span className="wrap-anywhere">{t.responsable_id ? noms[t.responsable_id] ?? "Ancien membre" : "Sans responsable"}</span>}
      {t.commentaires > 0 && <span>{t.commentaires > 1 ? `${t.commentaires} commentaires` : "1 commentaire"}</span>}
    </span>
  );
}

export function ListeTaches({ taches, jour, modifiable, noms }: { taches: Tache[]; jour: string; modifiable: boolean; noms: Noms }) {
  return (
    <ul className="carte divide-y divide-trait py-1">{taches.map((t) => (
      <li key={t.id} className="flex flex-wrap items-center gap-3 py-3">
        {modifiable && <CaseTache tache={t} />}
        <Link href={`/projets/${t.project_id}/taches/${t.id}`} className="min-w-0 flex-1">
          <span className={`block font-semibold wrap-anywhere ${t.statut === "terminee" ? "text-doux line-through" : ""}`}>{t.titre}</span>
          {(t.statut === "en_cours" || t.statut === "en_revision") && <span className="mr-2 text-sm font-bold text-vent">{STATUTS_TACHE[t.statut]}</span>}
          <Details t={t} jour={jour} noms={noms} />
        </Link>
      </li>))}</ul>
  );
}

const COLONNES = Object.entries(STATUTS_TACHE) as [StatutTache, string][];

/** À la souris, on glisse une carte. Au doigt ou au clavier, on choisit la colonne dans la carte. */
export function Kanban({ taches, jour, modifiable, noms }: { taches: Tache[]; jour: string; modifiable: boolean; noms: Noms }) {
  const [liste, bouger] = useOptimistic(taches, (l, x: { id: string; statut: StatutTache }) => l.map((t) => (t.id === x.id ? { ...t, statut: x.statut } : t)));
  const { erreur, faire } = useAction(), [survol, setSurvol] = useState<StatutTache>(), prise = useRef<string>(undefined);
  const vers = (id: string, statut: StatutTache) => { if (liste.find((t) => t.id === id)?.statut !== statut) faire(() => deplacerTache(id, statut), () => bouger({ id, statut })); };
  return (
    <div className="flex flex-col gap-3">
      {erreur && <Message retour={{ erreur }} />}
      <div className="relative -mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-3 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">{COLONNES.map(([statut, nom]) => {
        const colonne = liste.filter((t) => t.statut === statut);
        return (
          <section key={statut} aria-label={`${nom} : ${colonne.length}`} className={`flex w-[82%] shrink-0 snap-start flex-col gap-3 rounded-3xl border p-3 sm:w-72 lg:w-auto ${survol === statut ? "border-vent bg-teinte" : "border-trait bg-carte"}`}
            onDragOver={(e) => { if (prise.current) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setSurvol(statut); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setSurvol(undefined); }}
            onDrop={(e) => { e.preventDefault(); setSurvol(undefined); if (prise.current) vers(prise.current, statut); prise.current = undefined; }}>
            <h3 className="flex justify-between px-1"><span>{nom}</span><span className="text-doux tabular-nums" aria-hidden="true">{colonne.length}</span></h3>
            {!colonne.length && <p className="px-1 pb-2 text-sm text-doux">Rien ici.</p>}
            <ul className="flex flex-col gap-3">{colonne.map((t) => (
              <li key={t.id} draggable={modifiable} onDragStart={(e) => { prise.current = t.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", t.titre); }} onDragEnd={() => { prise.current = undefined; setSurvol(undefined); }}
                className={`flex flex-col gap-2 rounded-2xl border border-trait bg-plein p-3 ${modifiable ? "lg:cursor-grab" : ""}`}>
                <Link draggable={false} href={`/projets/${t.project_id}/taches/${t.id}`} className="flex flex-col gap-1"><span className="font-semibold wrap-anywhere">{t.titre}</span><Details t={t} jour={jour} noms={noms} /></Link>
                {modifiable && <label className="text-sm"><span className="sr-only">Colonne de {t.titre}</span>
                  <select className="min-h-11 w-full rounded-xl border border-trait bg-carte px-2" value={t.statut} onChange={(e) => vers(t.id, e.target.value as StatutTache)}>{COLONNES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>}
              </li>))}</ul>
          </section>);
      })}</div>
    </div>
  );
}

export function LigneJalon({ jalon: j, jour, faites, total, modifiable }: { jalon: Jalon; jour: string; faites: number; total: number; modifiable: boolean }) {
  const { occupe, erreur, faire } = useAction();
  return (
    <li className="flex flex-col gap-2 py-4">
      <div><h3 className="wrap-anywhere">{j.atteint_le && <><span className="text-vent">✓</span><span className="sr-only"> Atteint : </span> </>}{j.titre}</h3>
        <p className="flex flex-wrap gap-x-2 text-sm text-doux"><Echeance date={j.date} jour={jour} finie={!!j.atteint_le} /><span>{total ? `Tâches terminées : ${faites} sur ${total}` : "Aucune tâche liée"}</span></p></div>
      {modifiable && <div className="flex flex-wrap gap-2">
        <button className="btn-bord" disabled={occupe} onClick={() => faire(() => atteindreJalon(j.id, !j.atteint_le))}>{j.atteint_le ? "Rouvrir" : "Marquer comme atteint"}</button>
        <Confirmer bouton="Supprimer" question="Supprimer ce jalon ? Ses tâches restent." action={() => supprimerJalon(j.id)} /></div>}
      {erreur && <Message retour={{ erreur }} />}
    </li>
  );
}

export function SousTaches({ liste, modifiable }: { liste: { id: string; titre: string; faite: boolean }[]; modifiable: boolean }) {
  const { occupe, erreur, faire } = useAction();
  const [vue, changer] = useOptimistic(liste, (l, id: string) => l.map((s) => (s.id === id ? { ...s, faite: !s.faite } : s)));
  return (
    <>
      <ul className="divide-y divide-trait">{vue.map((s) => (
        <li key={s.id} className="flex items-center gap-3">
          <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
            <input type="checkbox" className="size-6 shrink-0 accent-(--vent)" checked={s.faite} disabled={!modifiable} onChange={(e) => { const v = e.target.checked; faire(() => cocherSousTache(s.id, v), () => changer(s.id)); }} />
            <span className={`wrap-anywhere ${s.faite ? "text-doux line-through" : ""}`}>{s.titre}</span></label>
          {modifiable && <button className="grid size-11 shrink-0 place-items-center text-xl text-doux" disabled={occupe} aria-label={`Supprimer : ${s.titre}`} onClick={() => faire(() => supprimerSousTache(s.id))}>×</button>}
        </li>))}</ul>
      {erreur && <Message retour={{ erreur }} />}
    </>
  );
}

/** Retire une petite ligne d'un seul geste. */
export function Retirer({ nom, action }: { nom: string; action: () => Promise<Retour> }) {
  const { occupe, erreur, faire } = useAction();
  return <><button className="grid size-11 shrink-0 place-items-center text-xl text-doux" disabled={occupe} aria-label={`Supprimer : ${nom}`} onClick={() => faire(action)}>×</button>{erreur && <span role="alert" className="text-sm font-semibold text-alerte">{erreur}</span>}</>;
}

/** Deux gestes pour supprimer : le bouton, puis la confirmation. */
export function Confirmer({ bouton, question, action, oui = "Oui, supprimer" }: { bouton: string; question: string; action: () => Promise<Retour>; oui?: string }) {
  const [ouvert, setOuvert] = useState(false), [occupe, demarrer] = useTransition(), [erreur, setErreur] = useState<string>();
  if (!ouvert) return <button className="btn-texte text-alerte" onClick={() => setOuvert(true)}>{bouton}</button>;
  return (
    <div className="flex w-full flex-col gap-3 rounded-2xl border-2 border-alerte p-4" role="group" aria-label={bouton}>
      <p className="font-semibold">{question}</p>
      <div className="flex flex-wrap gap-2">
        {/* Une redirection après suppression passe par une exception : on ne l'attrape pas. */}
        <button className="inline-flex min-h-12 items-center rounded-full border-2 border-alerte px-5 font-bold text-alerte" disabled={occupe} onClick={() => demarrer(async () => { const r = await action(); if (r?.erreur) setErreur(r.erreur); })}>{occupe ? "Un instant…" : oui}</button>
        <button className="btn-bord" autoFocus onClick={() => setOuvert(false)}>{oui === "Oui, supprimer" ? "Garder" : "Non"}</button></div>
      {erreur && <Message retour={{ erreur }} />}
    </div>
  );
}
