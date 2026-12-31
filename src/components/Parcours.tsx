import Link from "next/link";
import { dire, duree, type Jour } from "@/domain/dates";
import { CEINTURES, prevoir, type EtatCeinture, type LigneCeinture } from "@/domain/progression/ceintures";

type AFaire = Parameters<typeof prevoir>[1];
const nomDe = (l: LigneCeinture, etat: EtatCeinture) => (l.niveau === etat.niveau ? "ta barrette" : `la ceinture ${CEINTURES[l.niveau].nom}`);

/** Une ceinture nouée, à la couleur du niveau. Pâle tant qu'elle n'est pas gagnée. */
export function Noeud({ niveau, gagnee = true, className = "w-14" }: { niveau: number; gagnee?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 64 40" className={`shrink-0 ${className}`} aria-hidden="true" strokeWidth="2" strokeLinejoin="round" style={{ fill: CEINTURES[niveau].couleur, stroke: "var(--doux)" }} strokeDasharray={gagnee ? undefined : "3 3"} fillOpacity={gagnee ? 1 : .75}>
      <path d="M27 18 17 36l8 2 9-17ZM37 18l10 18-8 2-9-17Z" /><rect x="2" y="8" width="60" height="12" rx="3" /><rect x="25" y="5" width="14" height="18" rx="4" />
    </svg>
  );
}

/** De la ceinture portée à la suivante : ce qui est fait, et exactement ce qui reste. */
export function VersCeinture({ etat, missions, jour, objectif, actif = true }: { etat: EtatCeinture; missions: AFaire; jour: Jour; objectif: string; actif?: boolean }) {
  const p = etat.prochaine;
  if (!p) return <div className="flex items-center gap-4"><Noeud niveau={etat.niveau} className="w-20" /><p className="font-semibold">Tu as toutes les ceintures de cet objectif. Respect !</p></div>;
  const quoi = nomDe(p, etat), pct = Math.floor(p.part * 100), v = prevoir(p, missions);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-lg leading-snug font-bold wrap-anywhere">{p.manque ? <>Encore <span className="text-vent">{duree(p.manque)}</span> de missions pour {quoi}</> : <>Plus qu'à valider l'étape pour {quoi}&nbsp;!</>}</p>
      <div className="flex items-center gap-2">
        <Noeud niveau={etat.niveau} />
        <div role="progressbar" aria-label={`Missions faites pour ${quoi}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-trait">
          <div className="pousse h-full min-w-2 rounded-full" style={{ width: `${pct}%`, background: "var(--brise)" }} /></div>
        <span className="appel rounded-2xl"><Noeud niveau={p.niveau} gagnee={false} /></span>
      </div>
      <ul className="flex flex-col gap-1.5 text-sm wrap-anywhere">
        {p.requis > 0 && <Condition fait={!p.manque}>{duree(Math.min(p.faites, p.requis))} de missions sur {duree(p.requis)}{actif && v.nombre > 0 && <span className="text-doux"> · {v.nombre > 1 ? `encore ${v.nombre} missions` : "encore 1 mission"}{v.date && v.date >= jour && `, prévu pour le ${dire(v.date)}`}</span>}</Condition>}
        <Condition fait={p.validee}>{p.validee ? "Étape validée" : "Réussir l'étape"} «&nbsp;{p.titre}&nbsp;»</Condition>
      </ul>
      {!p.manque && actif && <Link className="btn-bord" href={`/objectifs/${objectif}`}>Valider mon étape</Link>}
    </div>
  );
}
function Condition({ fait, children }: { fait: boolean; children: React.ReactNode }) {
  return <li className="flex gap-2.5"><span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full border-2 text-xs font-bold ${fait ? "border-vent bg-vent text-sur" : "border-doux"}`}>{fait && "✓"}</span><span><span className="sr-only">{fait ? "Fait : " : "À faire : "}</span>{children}</span></li>;
}

/** Toutes les couleurs de l'objectif, en une ligne. */
export function Couleurs({ etat }: { etat: EtatCeinture }) {
  const niveaux = [...new Set([0, etat.niveau, ...etat.lignes.map((l) => l.niveau)])].sort((a, b) => a - b);
  return (
    <ol className="flex items-center" aria-label="Les ceintures de cet objectif">{niveaux.map((n, i) => {
      const acquise = n <= etat.niveau, ici = n === etat.niveau;
      return <li key={n} className={`flex items-center ${i ? "flex-1" : ""}`}>
        {i > 0 && <span aria-hidden="true" className={`h-0.5 flex-1 ${acquise ? "bg-vent" : "bg-trait"}`} />}
        <span aria-hidden="true" className={`grid place-items-center rounded-full border-2 text-xs font-bold ${ici ? "size-8 border-vent" : `size-6 ${acquise ? "border-encre" : "border-dashed border-doux"}`}`} style={{ background: acquise ? CEINTURES[n].couleur : `color-mix(in srgb, ${CEINTURES[n].couleur} 75%, transparent)` }} />
        <span className="sr-only">{CEINTURES[n].nom} : {ici ? "tu es ici" : acquise ? "gagnée" : "à gagner"}</span></li>;
    })}</ol>
  );
}

/** Le chemin complet : ce qui est gagné, où on en est, et ce qui attend. */
export function Parcours({ etat, missions, jour, obtenues, actif }: { etat: EtatCeinture; missions: AFaire; jour: Jour; obtenues: { niveau: number; obtenue_le: string }[]; actif: boolean }) {
  const i = etat.prochaine ? etat.lignes.indexOf(etat.prochaine) : etat.lignes.length, visibles = Math.max(6, i + 3);
  const ligne = (l: LigneCeinture, k: number) => {
    const ici = l === etat.prochaine, v = l.gagnee ? null : prevoir(l, missions), premiere = l.niveau > 0 && etat.lignes.findIndex((x) => x.niveau === l.niveau) === k;
    const date = l.gagnee && premiere ? obtenues.find((o) => o.niveau === l.niveau)?.obtenue_le : undefined;
    return (
      <li key={l.id} aria-current={ici ? "step" : undefined} className={`relative flex gap-4 rounded-2xl p-3 ${ici ? "bg-teinte" : ""}`}>
        <Noeud niveau={l.niveau} gagnee={l.gagnee} className="mt-0.5 w-12" />
        <div className="min-w-0 flex-1 wrap-anywhere">
          <p className="text-sm text-doux">{premiere ? `Ceinture ${CEINTURES[l.niveau].nom}` : "Barrette"}{l.gagnee ? ` · gagnée${date ? ` le ${dire(date)}` : ""}` : ici ? " · tu es ici" : ""}</p>
          <h3>{l.titre}</h3>
          {!l.gagnee && l.requis > 0 && <>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-trait" aria-hidden="true"><div className="pousse h-full rounded-full bg-vent" style={{ width: `${l.part * 100}%` }} /></div>
            <p className="mt-1 text-sm">{l.manque ? `Encore ${duree(l.manque)} de missions sur ${duree(l.requis)}` : "Missions faites : il reste à valider l'étape"}{actif && l.manque > 0 && v?.date && v.date >= jour && <span className="text-doux">, prévu pour le {dire(v.date)}</span>}</p></>}
          {!l.gagnee && !l.requis && <p className="text-sm">Il faut valider cette étape.</p>}
        </div>
      </li>
    );
  };
  return (
    <section id="parcours" className="carte flex scroll-mt-4 flex-col gap-3">
      <h2>Mon parcours</h2>
      <ol className="flex flex-col gap-1">
        <li className="flex items-center gap-4 p-3"><Noeud niveau={0} className="w-12" /><div><p className="text-sm text-doux">Ceinture blanche</p><h3>Le départ</h3></div></li>
        {etat.lignes.slice(0, visibles).map(ligne)}
      </ol>
      {etat.lignes.length > visibles && <details><summary className="btn-texte px-0">Voir la suite ({etat.lignes.length - visibles})</summary><ol className="flex flex-col gap-1">{etat.lignes.slice(visibles).map((l, k) => ligne(l, k + visibles))}</ol></details>}
    </section>
  );
}
