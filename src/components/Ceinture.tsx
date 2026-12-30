import { duree } from "@/domain/dates";
import { calculerCeinture, CEINTURES } from "@/domain/progression/ceintures";

export const nomCeinture = (niveau: number, barrettes = 0) => `Ceinture ${CEINTURES[niveau].nom}${barrettes ? `, ${barrettes} ${barrettes > 1 ? "barrettes" : "barrette"}` : ""}`;

/** Ceinture nouée : le nœud avance avec le programme. */
export function Ceinture({ niveau, barrettes = 0, pct }: { niveau: number; barrettes?: number; pct: number }) {
  const c = CEINTURES[niveau].couleur, place = Math.min(97, Math.max(3, pct));
  return (
    <div role="progressbar" aria-label="Avancement du programme" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="relative my-4 h-4 rounded bg-trait">
      <div className="h-full rounded-l border border-r-0 border-doux" style={{ width: `${place}%`, background: c }} />
      <span className="absolute -top-1.5 h-7 w-5 -translate-x-1/2 rounded-md border-2 border-encre" style={{ left: `${place}%`, background: c }} />
      {Array.from({ length: barrettes }, (_, i) => <span key={i} className="absolute inset-y-0 w-1 border-x border-encre bg-carte" style={{ left: 8 + i * 9 }} />)}
    </div>
  );
}

/** Ce qu'il reste à faire pour la prochaine ceinture, en une phrase. */
export function Prochaine({ etat }: { etat: ReturnType<typeof calculerCeinture> }) {
  const p = etat.prochaine;
  if (!p) return <p>Tu as toutes les ceintures de cet objectif. Respect !</p>;
  const quoi = p.niveau === etat.niveau ? "ta barrette" : `la ceinture ${CEINTURES[p.niveau].nom}`;
  if (p.validee) return <p>Critère validé ! Encore {duree(p.manque)} de missions de l'étape «&nbsp;{p.titre}&nbsp;» pour {quoi}.</p>;
  return <p>Pour {quoi} : réussis l'étape «&nbsp;{p.titre}&nbsp;»{p.manque > 0 && <> et termine encore {duree(p.manque)} de ses missions</>}.</p>;
}
