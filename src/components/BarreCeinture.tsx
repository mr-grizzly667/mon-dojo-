import { Kaze } from "@/components/Kaze";
import { CEINTURES } from "@/domain/progression/ceintures";

/** Une ceinture nouée, à la couleur du niveau. Pâle tant qu'elle n'est pas gagnée. */
export function Noeud({ niveau, gagnee = true, className = "w-14" }: { niveau: number; gagnee?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 64 40" className={`shrink-0 ${className}`} aria-hidden="true" strokeWidth="2" strokeLinejoin="round" style={{ fill: CEINTURES[niveau].couleur, stroke: "var(--doux)" }} strokeDasharray={gagnee ? undefined : "3 3"} fillOpacity={gagnee ? 1 : .75}>
      <path d="M27 18 17 36l8 2 9-17ZM37 18l10 18-8 2-9-17Z" /><rect x="2" y="8" width="60" height="12" rx="3" /><rect x="25" y="5" width="14" height="18" rx="4" />
    </svg>
  );
}

/** Kaze court en tête de la barre. Au début et à la fin, il reste dans le cadre. `depart` : d'où il s'élance. */
export function BarreCeinture({ de, vers, part, depart, nom }: { de: number; vers: number; part: number; depart?: number; nom: string }) {
  const pct = Math.floor(part * 100), place = (n: number) => `${Math.min(90, Math.max(10, n))}%`;
  return (
    <div className="flex items-center gap-2 pt-6">
      <Noeud niveau={de} />
      <div role="progressbar" aria-label={nom} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="relative h-4 min-w-0 flex-1 rounded-full bg-trait">
        <div className="courant piste absolute inset-0 rounded-full" />
        <div className="avance absolute inset-y-0 left-0" style={{ width: place(pct), ...(depart === undefined ? {} : { "--de": place(depart * 100) }) } as React.CSSProperties}>
          <div className="courant h-full rounded-full" style={{ marginRight: !pct ? "100%" : pct < 10 ? "50%" : pct > 90 ? "-11%" : 0 }} />
          <span className="absolute right-0 bottom-1 translate-x-1/2"><Kaze className="size-10" /></span></div></div>
      <span className="appel rounded-2xl"><Noeud niveau={vers} gagnee={false} /></span>
    </div>
  );
}
