import { dire } from "@/domain/dates";
import { PRIORITES, type Priorite } from "@/domain/projet/schema";

/** Seules les priorités qui demandent une attention s'affichent. */
export function Urgence({ priorite }: { priorite: Priorite }) {
  if (priorite === "normale" || priorite === "basse") return null;
  return <span className={`rounded-full border px-2 py-0.5 text-xs font-bold ${priorite === "urgente" ? "border-alerte text-alerte" : "border-doux"}`}><span className="sr-only">Priorité </span>{PRIORITES[priorite]}</span>;
}

export function Echeance({ date, jour, finie }: { date: string | null; jour: string; finie?: boolean }) {
  if (!date) return null;
  const retard = !finie && date < jour;
  return <span className={retard ? "font-bold text-alerte" : ""}>{retard ? `En retard, prévu le ${dire(date, true)}` : date === jour ? "Aujourd'hui" : `Pour le ${dire(date, true)}`}</span>;
}

export function Avancement({ part, nom }: { part: number; nom: string }) {
  return (
    <div className="flex items-center gap-3">
      <div role="progressbar" aria-label={`Avancement : ${nom}`} aria-valuenow={part} aria-valuemin={0} aria-valuemax={100} className="h-2.5 flex-1 overflow-hidden rounded-full bg-trait">
        <div className="h-full rounded-full" style={{ width: `${part}%`, background: "var(--brise)" }} /></div>
      <span className="text-sm font-bold tabular-nums">{part} %</span>
    </div>
  );
}
