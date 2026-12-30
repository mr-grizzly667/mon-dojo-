"use client";
import { useState } from "react";

export type Barre = { cle: string; court: string; long: string; valeurs: [number, number] };

/** Barres empilées à deux séries. Toucher ou survoler une barre donne ses chiffres ; le tableau les donne tous. */
export function Barres({ titre, series, barres, vide, dire }: { titre: string; series: [string, string]; barres: Barre[]; vide: string; dire: Record<number, string> }) {
  const [choisie, setChoisie] = useState(barres.length - 1), total = (b: Barre) => b.valeurs[0] + b.valeurs[1], max = Math.max(...barres.map(total)), b = barres[choisie];
  const carre = (i: 0 | 1) => <span aria-hidden="true" className="mr-1.5 inline-block size-3 rounded-sm align-[-1px]" style={{ background: `var(--serie${i + 1})` }} />;
  return (
    <section className="carte flex min-w-0 flex-col gap-3"><h2>{titre}</h2>
      {!max ? <p>{vide}</p> : <>
        <div aria-live="polite" className="text-sm"><p className="font-bold first-letter:uppercase">{b.long} : {dire[total(b)]}</p>
          <p className="flex flex-wrap gap-x-4 text-doux">{series.map((s, i) => <span key={s}>{carre(i as 0 | 1)}{s} : {dire[b.valeurs[i]]}</span>)}</p></div>
        <div className="flex h-44 items-stretch gap-0.5 border-b border-doux">{barres.map((x, i) => (
          <button key={x.cle} aria-pressed={i === choisie} aria-label={`${x.long} : ${dire[total(x)]}`} onClick={() => setChoisie(i)} onMouseEnter={() => setChoisie(i)} onFocus={() => setChoisie(i)}
            className={`flex min-w-0 flex-1 flex-col items-center justify-end gap-0.5 rounded-t-lg ${i === choisie ? "bg-teinte" : ""}`}>
            {([1, 0] as const).map((n) => x.valeurs[n] > 0 && <span key={n} className={`w-3/5 max-w-7 ${n === 1 || !x.valeurs[1] ? "rounded-t" : ""}`} style={{ height: `${Math.max(2, (x.valeurs[n] / max) * 92)}%`, background: `var(--serie${n + 1})` }} />)}</button>))}</div>
        <div className="-mt-2 flex gap-0.5 text-xs text-doux" aria-hidden="true">{barres.map((x) => <span key={x.cle} className="min-w-0 flex-1 text-center">{x.court}</span>)}</div>
        <details><summary className="btn-texte px-0">Voir les chiffres</summary><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="py-1">Période</th>{series.map((s) => <th key={s} className="pl-3 text-right">{s}</th>)}</tr></thead>
          <tbody>{[...barres].reverse().map((x) => <tr key={x.cle} className="border-t border-trait"><td className="py-1 first-letter:uppercase">{x.long}</td>{x.valeurs.map((v, i) => <td key={i} className="pl-3 text-right whitespace-nowrap">{dire[v]}</td>)}</tr>)}</tbody></table></div></details>
      </>}
    </section>
  );
}
