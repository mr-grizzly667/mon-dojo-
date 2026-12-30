import Link from "next/link";
import { notFound } from "next/navigation";
import { CarteAPartager } from "@/components/CarteAPartager";
import { Ceinture, nomCeinture, Prochaine } from "@/components/Ceinture";
import { FeteCeinture } from "@/components/FeteCeinture";
import { Kaze } from "@/components/Kaze";
import { dire, duree, NOMS_JOURS } from "@/domain/dates";
import { COULEURS } from "@/domain/objectif/schema";
import { calculerCeinture } from "@/domain/progression/ceintures";
import { objectif } from "@/server/lecture";
import { BoutonsStatut, ProgrammeOrigine, ValiderEtape } from "./Actions";

export default async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const o = await objectif((await params).id);
  if (!o) notFound();
  const validees = o.etapes.filter((e) => e.validee_le).length;
  const courante = o.etapes.find((e) => !e.validee_le);
  const faites = o.missions.filter((m) => m.statut === "faite");
  const prevu = o.missions.reduce((t, m) => t + m.minutes, 0);
  const pct = prevu ? Math.floor((faites.reduce((t, m) => t + m.minutes, 0) / prevu) * 100) : 0;
  const temps = o.seances.reduce((t, s) => t + s.minutes, 0);
  const quantite = o.seances.reduce((t, s) => t + (s.quantite ?? 0), 0);
  const ceinture = calculerCeinture(o.etapes, o.missions, o.ceintures.at(-1)?.niveau), aFeter = o.ceintures.filter((c) => !c.fetee).at(-1);
  const suite = o.missions.filter((m) => m.statut === "a_faire").sort((a, b) => a.date.localeCompare(b.date) || a.position - b.position).slice(0, 5);

  return (
    <>
      <header className="flex items-start gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl text-3xl" style={{ background: COULEURS[o.couleur] }} aria-hidden="true">{o.icone}</span>
        <div><h1>{o.nom}</h1><p className="text-doux">{o.date_cible ? `Pour le ${dire(o.date_cible, true)}` : "Sans date"}</p></div>
      </header>

      {aFeter && <FeteCeinture id={o.id} objectif={o.nom} niveau={aFeter.niveau} />}
      {o.statut === "atteint" && (
        <section className="carte arrive flex flex-col items-center gap-3 bg-teinte text-center">
          <Kaze className="size-28" /><h2>Objectif atteint !</h2>
          <p>Missions : {faites.length}. Travail : {duree(temps)}. Étapes : {validees}. Le vent s'incline devant toi.</p>
          <Link className="btn" href="/demarrage">Choisir mon prochain objectif</Link>
        </section>
      )}
      {o.statut === "pause" && <p className="rounded-xl bg-teinte px-4 py-3">Cet objectif est en pause. Ta progression est gardée, et la suite repartira du jour où tu reprends.</p>}
      {o.statut === "abandonne" && <p className="rounded-xl bg-teinte px-4 py-3">Tu as arrêté cet objectif. Tout ce que tu as appris reste à toi.</p>}

      <section className="carte">
        <h2>{nomCeinture(ceinture.niveau, ceinture.barrettes)}</h2>
        <Ceinture niveau={ceinture.niveau} barrettes={ceinture.barrettes} pct={pct} />
        <Prochaine etat={ceinture} />
        <p className="mt-2 text-doux">{pct} % du programme · Missions faites : {faites.length} sur {o.missions.length} · {duree(temps)}{quantite > 0 && ` · ${quantite} ${o.unite ?? ""}`}</p>
        <Link className="btn-texte -ml-3" href={`/evolution?objectif=${o.id}`}>Voir mon évolution</Link>
      </section>
      {(ceinture.niveau > 0 || o.statut === "atteint") && <CarteAPartager nom={o.nom} niveau={ceinture.niveau} atteint={o.statut === "atteint"} lignes={[`${duree(temps)} de travail`, `Missions terminées : ${faites.length}`]} />}

      <section className="carte flex flex-col gap-3">
        <div><h3>Pourquoi c'est important</h3><p>« {o.raison} »</p></div>
        <div><h3>Résultat attendu</h3><p>{o.resultat}</p></div>
        {o.statut === "actif" && <Link className="btn-texte order-last -ml-3 self-start" href="/rappels">Choisir l'heure du rappel</Link>}
        <div><h3>Rythme</h3><p>{o.horaire.length === 7 ? "Tous les jours" : o.horaire.map((h) => NOMS_JOURS[h.jour - 1].toLowerCase()).join(", ")}, {duree(o.horaire[0]?.minutes ?? 0)} par jour</p></div>
      </section>

      <section className="flex flex-col gap-3">
        <h2>Étapes</h2>
        <ol className="carte divide-y divide-trait py-1">{o.etapes.map((e, i) => (
          <li key={e.id} className="flex gap-3 py-3">
            <span className={`grid size-8 shrink-0 place-items-center rounded-full border-2 font-bold ${e.validee_le ? "border-indigo bg-indigo text-sur" : "border-doux"}`}>{e.validee_le ? "✓" : i + 1}</span>
            <div><h3>{e.titre}{e.validee_le && <span className="sr-only">, validée</span>}</h3><p className="text-sm text-doux">{e.critere}</p></div>
          </li>))}</ol>
        {o.statut === "actif" && courante && <ValiderEtape id={courante.id} titre={courante.titre} critere={courante.critere} />}
      </section>

      {o.statut === "actif" && suite.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2>À venir</h2>
          <ul className="carte divide-y divide-trait py-1">{suite.map((m) => (
            <li key={m.id}><Link className="block py-3" href={`/seance/${m.id}`}><p className="text-sm text-doux first-letter:uppercase">{dire(m.date)} · {duree(m.minutes)}</p><h3>{m.titre}</h3></Link></li>))}</ul>
        </section>
      )}
      {o.programme && <ProgrammeOrigine id={o.programme.id} nom={o.programme.nom_fichier} />}
      {(o.statut === "actif" || o.statut === "pause") && <Link className="btn-bord" href={`/objectifs/${o.id}/modifier`}>Modifier</Link>}
      <BoutonsStatut id={o.id} statut={o.statut} toutValide={!courante} />
    </>
  );
}
