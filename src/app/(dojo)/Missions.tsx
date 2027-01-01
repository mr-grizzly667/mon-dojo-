"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { retirerAttente, terminerOuGarder, useAttente } from "@/components/attente";
import { Message } from "@/components/Message";
import { Petales } from "@/components/Petales";
import { dire, duree } from "@/domain/dates";
import { guider, titreVague } from "@/domain/motivation/guide";
import { presenter } from "@/domain/motivation/titre";
import { CEINTURES } from "@/domain/progression/ceintures";
import { alleger } from "@/domain/planification/alleger";
import { annulerMission, rattraper, reporter, reprendreDoucement } from "@/server/actions";
import type { Mission } from "@/server/types";

export type LigneDuJour = { mission: Mission; objectif: string; icone: string; unite: string | null; etape: { rang: number; total: number; titre: string; critere: string } | null };

const estFinie = (l: LigneDuJour, attente: { id: string }[]) => l.mission.statut === "faite" || attente.some((x) => x.id === l.mission.id);

/** Coche ou décoche une mission, même sans réseau. */
function useCocher(m: Mission) {
  const [occupe, demarrer] = useTransition(), [erreur, setErreur] = useState<string>();
  const enAttente = useAttente().some((x) => x.id === m.id), faite = m.statut === "faite" || enAttente;
  const cocher = (reussi?: () => void) => demarrer(async () => {
    if (enAttente && m.statut !== "faite") return retirerAttente([m.id]);
    const r = faite ? await annulerMission(m.id).catch(() => ({ erreur: "Pas de connexion. Réessaie dans un instant." })) : await terminerOuGarder({ id: m.id, minutes: m.minutes, quantite: m.quantite, difficulte: null, note: "" });
    setErreur(r.erreur);
    if (!r.erreur && !faite) reussi?.();
  });
  return { occupe, erreur, faite, cocher };
}

/** La seule chose à faire maintenant : un titre, un bouton, une méthode. */
export function MissionVedette({ lignes }: { lignes: LigneDuJour[] }) {
  const attente = useAttente(), [fete, setFete] = useState(false), restent = lignes.filter((l) => !estFinie(l, attente));
  if (!restent.length) return fete ? <Petales /> : null;
  return <Vedette key={restent[0].mission.id} {...restent[0]} finir={() => { if (restent.length === 1) setFete(true); }} />;
}

function Vedette({ mission: m, objectif, icone, unite, etape, finir }: LigneDuJour & { finir: () => void }) {
  const { occupe, erreur, cocher } = useCocher(m), { titre, detail } = presenter(m.titre), vague = titreVague(m.titre);
  // Un but écrit par la personne vaut d'être rappelé ; celui rempli tout seul à l'import n'apprend rien.
  const but = etape?.critere && !etape.critere.startsWith("J'ai terminé et compris") ? etape.critere : null;
  return (
    <section className="carte arrive grid gap-6 border-2 border-vent p-6 lg:grid-cols-[1.45fr_1fr] lg:gap-10 lg:p-8" aria-labelledby="mission-du-jour">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex items-center justify-between gap-3"><p className="font-bold text-vent">Ta mission</p><p className="rounded-full bg-teinte px-4 py-1.5 font-bold whitespace-nowrap tabular-nums">{duree(m.minutes)}</p></div>
        <div className="flex flex-col gap-2">
          <h2 id="mission-du-jour" className="text-2xl leading-tight text-balance wrap-anywhere lg:text-[2rem]">{titre}</h2>
          {detail && <p className="line-clamp-2 text-doux wrap-anywhere">{detail}</p>}
          <p className="text-sm text-doux wrap-anywhere">{icone} {objectif}{etape && ` · Étape ${etape.rang} sur ${etape.total}`}{m.quantite && ` · ${m.quantite} ${unite ?? ""}`}</p>
          {(vague || detail) && <p className="text-sm">{vague ? "Ce titre ne dit pas encore quoi faire." : "Ce texte est long pour une mission."} <Link className="font-semibold underline underline-offset-4" href={`/seance/${m.id}?modifier=1`}>{vague ? "Le préciser" : "Le raccourcir"}</Link></p>}
        </div>
        <div className="mt-auto flex flex-col gap-2 sm:flex-row sm:items-center">
          <Link href={`/seance/${m.id}`} className="btn min-h-15 text-lg sm:px-10">Commencer</Link>
          <button className="btn-texte" disabled={occupe} onClick={() => cocher(finir)}>{occupe ? "Un instant…" : "C'est déjà fait"}</button>
        </div>
        {erreur && <Message retour={{ erreur }} />}
      </div>
      <div className="min-w-0 border-t border-trait pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
        <h3 className="mb-4">Comment t'y prendre</h3>
        <ol>{guider(m.titre, m.minutes, icone).map((t, i, l) => (
          <li key={i} className={`relative flex gap-4 ${i < l.length - 1 ? "pb-5" : ""}`}>
            {i < l.length - 1 && <span className="absolute top-7 bottom-0 left-3.5 w-px bg-vent opacity-40" aria-hidden="true" />}
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-teinte text-sm font-bold text-vent" aria-hidden="true">{i + 1}</span>
            <span><span className="block text-sm font-bold text-vent">{duree(t.minutes)}</span>{t.texte}</span></li>))}</ol>
        {but && <p className="mt-5 text-sm text-doux wrap-anywhere">Ton but : {but}</p>}
      </div>
    </section>
  );
}

/** Le reste de la journée : ce qui vient ensuite, puis ce qui est fini. */
export function MissionsDuJour({ lignes }: { lignes: LigneDuJour[] }) {
  const attente = useAttente(), ensuite = lignes.filter((l) => !estFinie(l, attente)).slice(1), finies = lignes.filter((l) => estFinie(l, attente));
  return (
    <>
      {ensuite.length > 0 && <section className="flex flex-col gap-2"><h2>Ensuite</h2><ul className="flex flex-col gap-3">{ensuite.map((l) => <LigneMission key={l.mission.id} {...l} />)}</ul></section>}
      {finies.length > 0 && <section className="flex flex-col gap-2"><h2>C'est fait</h2><ul className="flex flex-col gap-3">{finies.map((l) => <LigneMission key={l.mission.id} {...l} />)}</ul></section>}
    </>
  );
}

function LigneMission({ mission: m, objectif, icone, unite }: LigneDuJour) {
  const { occupe, erreur, faite, cocher } = useCocher(m), { titre } = presenter(m.titre);
  const cochee = occupe ? !faite : faite; // pendant l'envoi, la case montre déjà le résultat attendu
  return (
    <li className="carte flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <button onClick={() => cocher()} disabled={occupe} aria-pressed={cochee} aria-label={`${cochee ? "Décocher" : "Cocher"} : ${titre}`}
          className="-m-2 grid size-14 shrink-0 place-items-center disabled:opacity-100">
          <span className={`grid size-9 place-items-center rounded-full border-2 text-lg font-extrabold ${cochee ? "arrive border-vent bg-vent text-sur" : "border-doux"}`}>{cochee && "✓"}</span>
        </button>
        <Link href={`/seance/${m.id}`} className="min-w-0 flex-1 py-1">
          <h3 className={`wrap-anywhere ${cochee ? "text-doux line-through" : ""}`}>{titre}</h3>
          <p className="text-sm text-doux">{icone} {objectif} · {duree(m.minutes)}{m.quantite && ` · ${m.quantite} ${unite ?? ""}`}</p>
        </Link>
      </div>
      {erreur && <Message retour={{ erreur }} />}
    </li>
  );
}

type Retard = { id: string; objectif: string; nombre: number; fin: string; finDecalage: string; finRepartition: string | null; premiere?: { id: string; titre: string; minutes: number } };

/** Les deux façons de remettre les dates en ordre, avec leur effet écrit avant le clic. */
function ChangerDates({ id, fin, finDecalage, finRepartition, occupe, lancer }: Pick<Retard, "id" | "fin" | "finDecalage" | "finRepartition"> & { occupe: boolean; lancer: (id: string, mode: "decaler" | "repartir") => void }) {
  return (
    <>
      <button className="btn-bord" disabled={occupe} onClick={() => lancer(id, "decaler")}>Décaler la suite</button>
      <p className="text-sm text-doux">{finDecalage > fin ? `Ton programme finira le ${dire(finDecalage, true)}, au lieu du ${dire(fin, true)}.` : "La date de fin ne change pas."}</p>
      {finRepartition ? <>
        <button className="btn-bord" disabled={occupe} onClick={() => lancer(id, "repartir")}>Répartir le retard</button>
        <p className="text-sm text-doux">Le retard se glisse dans tes places libres jusqu'au {dire(finRepartition, true)}. Le reste ne bouge pas.</p>
      </> : <p className="text-sm text-doux">Tes prochains jours sont déjà remplis : répartir le retard dépasserait ton temps par jour.</p>}
    </>
  );
}

function useReprise() {
  const [occupe, demarrer] = useTransition(), [erreur, setErreur] = useState<string>(), router = useRouter();
  const RESEAU = { erreur: "Pas de connexion. Réessaie dans un instant." };
  return { occupe, erreur,
    lancer: (id: string, mode: "decaler" | "repartir") => demarrer(async () => setErreur((await rattraper(id, mode).catch(() => RESEAU)).erreur)),
    // Un seul geste : la petite mission est créée et s'ouvre aussitôt.
    reprendre: (id: string, autres: string[] = []) => demarrer(async () => { const r: { erreur?: string; mission?: string } = await reprendreDoucement(id, autres).catch(() => RESEAU); setErreur(r.erreur); if (r.mission) router.push(`/seance/${r.mission}`); }) };
}

/** De retour après une pause : un choix, un bouton, et rien qui compte les jours manqués. */
export function Retrouvailles({ pauses, acquis, jour }: { pauses: Retard[]; acquis: { missions: number; ceinture: number }; jour: LigneDuJour[] }) {
  const { occupe, erreur, lancer, reprendre } = useReprise(), [choix, setChoix] = useState(pauses[0].id);
  const ici = pauses.find((p) => p.id === choix) ?? pauses[0], plusieurs = pauses.length > 1, n = acquis.missions;
  return (
    <section className="carte arrive flex flex-col gap-4 border-2 border-vent p-6 lg:p-8" aria-labelledby="retour">
      <h2 id="retour" className="text-2xl leading-tight lg:text-[2rem]">12 minutes, et c'est reparti</h2>
      {n > 0 && <p>{n > 1 ? `Tes ${n} missions faites` : "Ta mission faite"}, tes points et ta ceinture {CEINTURES[acquis.ceinture].nom} sont toujours là.</p>}
      {plusieurs && <fieldset><legend className="etiquette">Par quoi veux-tu recommencer ?</legend>
        <div className="grid gap-2 sm:grid-cols-2">{pauses.map((p) => <label key={p.id} className="choix wrap-anywhere"><input type="radio" name="reprise" className="sr-only" checked={p.id === ici.id} onChange={() => setChoix(p.id)} />{p.objectif}</label>)}</div></fieldset>}
      {ici.premiere && <p className="wrap-anywhere"><span className="block text-sm text-doux">{plusieurs ? "Ta petite mission" : ici.objectif}</span><span className="font-semibold">{presenter(ici.premiere.titre).titre}</span></p>}
      <button className="btn min-h-15 text-lg sm:self-start sm:px-10" disabled={occupe} onClick={() => reprendre(ici.id, pauses.map((p) => p.id))}>{occupe ? "Un instant…" : "Reprendre avec 12 minutes"}</button>
      <p className="text-sm text-doux">Rien d'autre aujourd'hui. Le reste se décale tout seul aux prochains jours prévus{pauses.some((p) => p.finDecalage > p.fin) && ", donc la fin de ton programme recule aussi"}.</p>
      {erreur && <Message retour={{ erreur }} />}
      <details className="border-t border-trait pt-2"><summary className="min-h-11 content-center font-semibold text-vent">Reprendre autrement</summary>
        <div className="flex flex-col gap-5 pt-2">
          {jour.length > 0 && <div className="flex flex-col gap-2"><h3>Prévu aujourd'hui</h3>{jour.map(({ mission: m, objectif }) => <Link key={m.id} className="btn-bord" href={`/seance/${m.id}`}><span className="line-clamp-2">{plusieurs && `${objectif} · `}{presenter(m.titre).titre} · {duree(m.minutes)}</span></Link>)}</div>}
          {pauses.map((p) => <div key={p.id} className="flex flex-col gap-3"><h3 className="wrap-anywhere">{plusieurs ? p.objectif : "Remettre les dates en ordre"}</h3>
            <p className="text-sm text-doux">{p.nombre > 1 ? `${p.nombre} missions attendent une nouvelle date.` : "Une mission attend une nouvelle date."}</p>
            {p.premiere && <Link className="btn-bord" href={`/seance/${p.premiere.id}`}><span className="line-clamp-2">Faire la première en entier · {duree(p.premiere.minutes)}</span></Link>}
            <ChangerDates {...p} occupe={occupe} lancer={lancer} /></div>)}
        </div></details>
    </section>
  );
}

export function Rattrapage({ id, objectif, nombre, fin, finDecalage, finRepartition, absence, discret, premiere }: Retard & { absence: boolean; discret?: boolean }) {
  const { occupe, erreur, lancer, reprendre } = useReprise();
  const faire = premiere && <Link className={absence || discret ? "btn-bord" : "btn"} href={`/seance/${premiere.id}`}><span className="line-clamp-2">La faire maintenant : {presenter(premiere.titre).titre} · {duree(premiere.minutes)}</span></Link>;
  return (
    <section className={`carte flex flex-col gap-3 ${discret ? "" : "border-2 border-vent"}`}>
      <div><p className="text-sm text-doux">{objectif}</p><h2>{nombre > 1 ? `${nombre} missions t'attendent` : "Une mission t'attend"}</h2></div>
      {absence ? <>
        <button className="btn sm:self-start sm:px-10" disabled={occupe} onClick={() => reprendre(id)}>Reprendre avec 12 minutes</button>
        <p className="text-sm text-doux">Une seule petite mission aujourd'hui. Ton programme reprend au prochain jour prévu.</p></> : faire}
      {/* Un seul geste en avant. Les autres choix restent à portée, sans encombrer. */}
      <details><summary className="min-h-11 content-center font-semibold text-vent">{absence ? "Reprendre autrement" : "Changer les dates"}</summary>
        <div className="flex flex-col gap-3 pt-2">{absence && faire}<ChangerDates {...{ id, fin, finDecalage, finRepartition, occupe, lancer }} /></div></details>
      {erreur && <Message retour={{ erreur }} />}
    </section>
  );
}

export function MoinsDeTemps({ missions }: { missions: { id: string; titre: string; minutes: number }[] }) {
  const [ouvert, setOuvert] = useState(false);
  const [minutes, setMinutes] = useState<number>();
  const [occupe, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string>();
  if (!ouvert) return <button className="btn-bord" onClick={() => setOuvert(true)}>J'ai moins de temps aujourd'hui</button>;
  const choix = minutes === undefined ? null : alleger(missions, minutes);
  return (
    <section className="carte flex flex-col gap-3">
      <fieldset><legend className="etiquette">Combien de temps as-tu ?</legend>
        <div className="grid grid-cols-4 gap-2">{[0, 10, 20, 30, 45, 60, 90, 120].map((m) =>
          <label key={m} className="choix px-1"><input type="radio" name="dispo" className="sr-only" checked={minutes === m} onChange={() => setMinutes(m)} />{m ? duree(m) : "Aucun"}</label>)}</div>
      </fieldset>
      {choix && (choix.reporter.length ? <>
        <div><h3>À reporter</h3><ul className="list-disc pl-5">{choix.reporter.map((m) => <li key={m.id}>{presenter(m.titre).titre} ({duree(m.minutes)})</li>)}</ul></div>
        {choix.garder.length > 0 && <div><h3>À garder</h3><ul className="list-disc pl-5">{choix.garder.map((m) => <li key={m.id}>{presenter(m.titre).titre} ({duree(m.minutes)})</li>)}</ul></div>}
        <button className="btn" disabled={occupe} onClick={() => demarrer(async () => { const r = await reporter(minutes!); if (r.erreur) setErreur(r.erreur); else { setOuvert(false); setMinutes(undefined); } })}>{occupe ? "Un instant…" : "Reporter au prochain jour prévu"}</button>
      </> : <p>Tout tient dans ce temps. Rien à reporter !</p>)}
      <Message retour={{ erreur }} />
      <button className="btn-texte" onClick={() => setOuvert(false)}>Fermer</button>
    </section>
  );
}
