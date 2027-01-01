"use client";
import Link from "next/link";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { Message } from "@/components/Message";
import { dire, duree, type Jour } from "@/domain/dates";
import { conflits, heure, trier, type Element, type TypeElement, type Vue } from "@/domain/productivite/calendrier";
import { deplacerElement } from "@/server/productivite";
import type { Retour } from "@/server/types";

const TYPES: Record<TypeElement, { nom: string; signe: string }> = {
  evenement: { nom: "Événement", signe: "◆" }, mission: { nom: "Mission", signe: "●" }, tache: { nom: "Tâche", signe: "■" }, jalon: { nom: "Jalon", signe: "⚑" }, projet: { nom: "Fin de projet", signe: "▶" },
};
type Suite = { elements: Element[]; aujourdhui: Jour; genes: Map<string, string[]>; deplacer: (e: Element, date: Jour) => void; occupe: boolean };

export function Planning({ vue, jours, jour, aujourdhui, elements }: { vue: Vue; jours: Jour[]; jour: Jour; aujourdhui: Jour; elements: Element[] }) {
  const [liste, bouger] = useOptimistic(elements, (l, x: { e: Element; date: Jour }) => l.map((e) => (e.id === x.e.id && e.type === x.e.type ? { ...e, date: x.date } : e)));
  const [retour, setRetour] = useState<Retour>({}), [occupe, demarrer] = useTransition(), [survol, setSurvol] = useState<Jour>(), prise = useRef<Element>(undefined);
  const deplacer = (e: Element, date: Jour) => {
    if (e.date === date) return;
    demarrer(async () => { bouger({ e, date }); const r = await deplacerElement(e.type, e.id, date).catch(() => ({ erreur: "Pas de connexion. Réessaie dans un instant." }) as Retour); setRetour(r.erreur ? r : { ok: `« ${e.titre} » est maintenant prévu ${dire(date)}.` }); });
  };
  const duJour = (j: Jour) => trier(liste.filter((e) => e.date === j)), genes = conflits(liste);
  const commun = { aujourdhui, genes, deplacer, occupe };
  /** À la souris, on glisse un élément vers un autre jour. Ailleurs, « Déplacer » fait la même chose. */
  const cible = (j: Jour) => ({
    onDragOver: (e: React.DragEvent) => { if (prise.current) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setSurvol(j); } },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setSurvol(undefined); },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setSurvol(undefined); if (prise.current) deplacer(prise.current, j); prise.current = undefined; },
  });
  const puce = (e: Element) => (
    <li key={e.type + e.id}><Link href={e.href} draggable={e.deplacable} title={`${TYPES[e.type].nom} : ${e.titre}${e.detail ? ` (${e.detail})` : ""}`}
      onDragStart={(x) => { prise.current = e; x.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => { prise.current = undefined; setSurvol(undefined); }}
      className={`block rounded-lg bg-teinte px-2 py-1 text-xs leading-snug ${e.fait ? "text-doux line-through" : retard(e, aujourdhui) || genes.has(e.id) ? "text-alerte" : ""} ${e.deplacable ? "cursor-grab" : ""}`}>
      <span aria-hidden="true">{TYPES[e.type].signe} </span><span className="sr-only">{TYPES[e.type].nom} : </span>{e.debut && <strong>{heure(e.debut)} </strong>}<span className={vue === "mois" ? "" : "wrap-anywhere"}>{e.titre}</span></Link></li>
  );
  const enListe = (j: Jour) => { const l = duJour(j); return (
    <li key={j} className="flex flex-col gap-2"><TitreJour j={j} aujourdhui={aujourdhui} />{l.length ? <Liste {...commun} elements={l} vide="" /> : <p className="text-sm text-doux">Rien de prévu.</p>}</li>); };
  const passes = jours.includes(aujourdhui) ? jours.filter((j) => j < aujourdhui) : [], oublis = liste.filter((e) => passes.includes(e.date) && retard(e, aujourdhui)).length;

  return (
    <>
      <Message retour={retour} />
      {vue === "jour" && <Liste {...commun} elements={duJour(jour)} vide="Rien de prévu ce jour-là." />}

      {vue === "semaine" && <>
        {/* Sur téléphone, la semaine en cours s'ouvre sur aujourd'hui. */}
        <div className="flex flex-col gap-4 lg:hidden">
          {passes.length > 0 && <details><summary className="btn-texte w-full">Jours passés{oublis > 0 && ` (en retard : ${oublis})`}</summary><ol className="mt-2 flex flex-col gap-4">{passes.map(enListe)}</ol></details>}
          <ol className="flex flex-col gap-4">{jours.filter((j) => !passes.includes(j)).map(enListe)}</ol>
        </div>
        <ol className="hidden grid-cols-7 gap-2 lg:grid">{jours.map((j) => { const l = duJour(j); return (
          <li key={j} {...cible(j)} className={`flex min-h-72 min-w-0 flex-col gap-2 rounded-2xl border p-2 ${survol === j ? "border-vent bg-teinte" : "border-trait bg-carte"}`}>
            <TitreJour j={j} aujourdhui={aujourdhui} court />{l.length ? <ul className="flex flex-col gap-1.5">{l.map(puce)}</ul> : <p className="px-1 text-xs text-doux">Libre</p>}</li>); })}</ol>
      </>}

      {vue === "mois" && <>
        <div>
          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-sm text-doux" aria-hidden="true">{["lun", "mar", "mer", "jeu", "ven", "sam", "dim"].map((x) => <span key={x}>{x}</span>)}</div>
          <ol className="grid grid-cols-7 gap-1">{jours.map((j) => { const l = duJour(j), dehors = j.slice(0, 7) !== jour.slice(0, 7), ici = j === jour; return (
            <li key={j} {...cible(j)} className={`relative flex min-h-14 min-w-0 flex-col gap-1 overflow-hidden rounded-xl border p-1 lg:min-h-28 lg:p-1.5 ${survol === j ? "border-vent bg-teinte" : ici ? "border-2 border-vent bg-plein" : "border-trait bg-carte"} ${dehors ? "opacity-60" : ""}`}>
              <Link scroll={false} href={`/calendrier?vue=mois&jour=${j}`} aria-current={ici ? "date" : undefined} aria-label={`${dire(j)}${j === aujourdhui ? ", aujourd'hui" : ""} : ${l.length ? `${l.length} ${l.length > 1 ? "éléments" : "élément"}` : "rien de prévu"}`}
                className="flex items-center justify-center text-sm after:absolute after:inset-0 lg:justify-start"><span className={`grid size-7 place-items-center rounded-full tabular-nums ${j === aujourdhui ? "bg-vent font-bold text-sur" : ""}`}>{Number(j.slice(8))}</span></Link>
              {l.length > 0 && <span aria-hidden="true" className="flex justify-center gap-0.5 lg:hidden">{l.slice(0, 3).map((e) => <span key={e.type + e.id} className={`size-1.5 rounded-full ${e.fait ? "bg-doux" : retard(e, aujourdhui) ? "bg-alerte" : "bg-vent"}`} />)}</span>}
              <ul className="relative z-1 hidden flex-col gap-1 lg:flex [&_a]:truncate">{l.slice(0, 3).map(puce)}</ul>
              {l.length > 3 && <span className="hidden px-1 text-xs text-doux lg:block">et {l.length - 3} de plus</span>}
            </li>); })}</ol>
        </div>
        <section className="flex flex-col gap-2"><TitreJour j={jour} aujourdhui={aujourdhui} /><Liste {...commun} elements={duJour(jour)} vide="Rien de prévu ce jour-là." /></section>
      </>}
      {liste.length > 0 && <ul aria-label="Légende" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-doux">{(Object.keys(TYPES) as TypeElement[]).filter((t) => liste.some((e) => e.type === t)).map((t) => <li key={t}>{TYPES[t].signe} {TYPES[t].nom}</li>)}</ul>}
    </>
  );
}

const retard = (e: Element, aujourdhui: Jour) => !e.fait && e.date < aujourdhui && e.type !== "evenement";

function TitreJour({ j, aujourdhui, court }: { j: Jour; aujourdhui: Jour; court?: boolean }) {
  const ici = j === aujourdhui;
  return <h3 className={`first-letter:uppercase ${court ? "px-1 text-sm" : ""}`}><Link href={`/calendrier?vue=jour&jour=${j}`} className={ici ? "text-vent" : ""}>{court ? <>{dire(j).slice(0, 3)}. {Number(j.slice(8))}<span className="sr-only"> {dire(j)}</span></> : dire(j)}{ici && <span className={court ? "sr-only" : ""}> · aujourd'hui</span>}</Link></h3>;
}

function Liste({ elements, vide, ...suite }: Suite & { vide: string }) {
  if (!elements.length) return vide ? <p>{vide}</p> : null;
  return <ul className="carte divide-y divide-trait py-1">{elements.map((e) => <Ligne key={e.type + e.id} e={e} {...suite} />)}</ul>;
}

function Ligne({ e, aujourdhui, genes, deplacer, occupe }: Omit<Suite, "elements"> & { e: Element }) {
  const [date, setDate] = useState(e.date), gene = genes.get(e.id), enRetard = retard(e, aujourdhui);
  return (
    <li className="flex flex-wrap items-center gap-x-3 py-2">
      <Link href={e.href} className="flex min-w-0 flex-1 gap-3 py-1">
        <span aria-hidden="true" className="w-4 text-center text-vent">{TYPES[e.type].signe}</span>
        <span className="min-w-0 flex-1"><span className="sr-only">{TYPES[e.type].nom} : </span><span className={`block font-semibold wrap-anywhere ${e.fait ? "text-doux line-through" : ""}`}>{e.titre}</span>
          <span className="flex flex-wrap gap-x-2 text-sm text-doux">{e.debut && e.fin && <span className="font-bold text-encre">{heure(e.debut)} à {heure(e.fin)}</span>}{e.detail && <span className="wrap-anywhere">{e.detail}</span>}{e.minutes && <span>{duree(e.minutes)}</span>}{enRetard && <span className="font-bold text-alerte">En retard</span>}</span>
          {gene && <span className="block text-sm font-bold text-alerte">En même temps que : {gene.join(", ")}</span>}</span>
      </Link>
      {e.deplacable && <details className="open:basis-full"><summary className="min-h-11 content-center text-sm font-semibold text-vent" aria-label={`Déplacer : ${e.titre}`}>Déplacer</summary>
        <div className="flex flex-wrap items-end gap-2 pb-2"><label className="min-w-40 flex-1"><span className="etiquette text-sm">Nouveau jour</span><input type="date" className="champ" value={date} min={e.type === "mission" ? aujourdhui : undefined} onChange={(x) => setDate(x.target.value)} /></label>
          <button className="btn-bord" disabled={occupe || !date || date === e.date} onClick={() => deplacer(e, date)}>Déplacer</button></div></details>}
    </li>
  );
}
