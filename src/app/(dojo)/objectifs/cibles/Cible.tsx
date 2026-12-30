import { dire } from "@/domain/dates";
import type { CibleSuivie } from "@/server/lecture-productivite";
import { direValeur, EN_COURS } from "./afficher";

export function EtatCible({ c }: { c: CibleSuivie }) {
  const e = c.etat, pct = Math.floor(e.part * 100);
  return (
    <div className="flex flex-col gap-2">
      <p><span className="text-2xl font-bold tabular-nums">{direValeur(c, e.valeur, true)}</span> <span className="text-doux">sur {direValeur(c, c.cible)}</span></p>
      <div className="flex items-center gap-3"><div role="progressbar" aria-label={`Avancement : ${c.nom}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-2.5 flex-1 overflow-hidden rounded-full bg-trait"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--brise)" }} /></div><span className="text-sm font-bold tabular-nums">{pct} %</span></div>
      <p className="text-sm text-doux">{e.atteinte ? <span className="font-bold text-vent">✓ Cible atteinte</span> : <>{EN_COURS[c.periode]}, il reste {direValeur(c, e.reste)}</>}{c.periode !== "jour" && ` · jusqu'au ${dire(e.fin, true)}`}</p>
    </div>
  );
}
