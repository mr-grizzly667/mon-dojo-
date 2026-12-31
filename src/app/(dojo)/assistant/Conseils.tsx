import Link from "next/link";
import { DUREES, type bilanDe, type Conseil, type Duree, type Risque } from "@/domain/assistant/regles";
import { duree } from "@/domain/dates";

export function Priorites({ liste }: { liste: Conseil[] }) {
  return (
    <section className="carte flex flex-col gap-2"><h2>Commence par</h2>
      {liste.length ? <ol className="divide-y divide-trait">{liste.map((c, i) => (
        <li key={c.id}><Link href={c.href} className="flex items-start gap-3 py-3">
          <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-teinte text-sm font-bold">{i + 1}</span>
          <span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{c.titre}</span><span className="block text-sm wrap-anywhere">{c.raisons.join(" · ")}</span><span className="block text-sm text-doux wrap-anywhere">{c.type === "mission" ? "Mission" : "Tâche"} · {c.dans}</span></span></Link></li>))}</ol>
        : <p>Rien ne presse aujourd'hui. Tu peux prendre de l'avance, ou souffler un peu.</p>}</section>
  );
}

export function Risques({ liste, titre = "À surveiller" }: { liste: Risque[]; titre?: string }) {
  return (
    <section className="carte flex flex-col gap-2"><h2>{titre}</h2>
      {liste.length ? <ul className="divide-y divide-trait">{liste.map((r) => (
        <li key={r.id}><Link href={r.href} className="block py-3">
          <span className="flex flex-wrap items-center gap-2"><span className={`rounded-full border px-2 py-0.5 text-xs font-bold ${r.niveau === "retard" ? "border-alerte text-alerte" : "border-doux"}`}>{r.niveau === "retard" ? "En retard" : "En danger"}</span><span className="min-w-0 font-semibold wrap-anywhere">{r.titre}</span></span>
          {r.dans && <span className="block text-sm text-doux wrap-anywhere">Jalon · {r.dans}</span>}
          {r.raisons.map((x) => <span key={x} className="block text-sm">{x}.</span>)}</Link></li>))}</ul>
        : <p>Aucun retard en vue sur tes projets et tes jalons datés.</p>}</section>
  );
}

const ecart = (a: number, b: number, dit: (n: number) => string = String) => (a === b ? "Pareil qu'avant" : `${a > b ? "+" : "−"} ${dit(Math.abs(a - b))} par rapport aux jours d'avant`);

export function BilanCalcule({ b, quoi, garder }: { b: ReturnType<typeof bilanDe>; quoi: Duree; garder?: string }) {
  const lien = (d: Duree) => { const p = new URLSearchParams({ ...(garder && { c: garder }), ...(d === "mois" && { bilan: d }) }).toString(); return `/assistant${p ? `?${p}` : ""}`; };
  const chiffres: [string, string, string][] = [
    ["Travail", duree(b.minutes), ecart(b.minutes, b.avant.minutes, duree)], ["Missions terminées", String(b.missions), ecart(b.missions, b.avant.missions)], ["Tâches terminées", String(b.taches), ecart(b.taches, b.avant.taches)],
    ["Jours actifs", `${b.actifs} sur ${DUREES[quoi].jours}`, ecart(b.actifs, b.avant.actifs)],
  ];
  return (
    <section className="carte flex flex-col gap-3"><h2>Mon bilan</h2>
      <nav aria-label="Durée du bilan"><ul className="flex flex-wrap gap-2">{(Object.keys(DUREES) as Duree[]).map((d) => <li key={d}><Link scroll={false} href={lien(d)} aria-current={d === quoi ? "true" : undefined} className={`flex min-h-11 items-center rounded-2xl border px-4 ${d === quoi ? "border-vent bg-vent font-bold text-sur" : "border-doux bg-plein"}`}>{DUREES[d].nom}</Link></li>)}</ul></nav>
      <dl className="divide-y divide-trait">{chiffres.map(([nom, v, detail]) => <div key={nom} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2"><dt>{nom}</dt><dd className="font-bold">{v}</dd><dd className="basis-full text-sm text-doux">{detail}</dd></div>)}</dl>
      {b.prevues > 0 && <p>Tu as fait {b.tenues} des {b.prevues} choses prévues avant aujourd'hui.</p>}</section>
  );
}
