import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FeteCeinture } from "@/components/FeteCeinture";
import { GarderPages } from "@/components/HorsLigne";
import { MotDuSensei } from "@/components/Kaze";
import { dire, duree, ecartJours, jourSemaine } from "@/domain/dates";
import { motDuSensei, type Contexte } from "@/domain/motivation/messages";
import { bilanSemaine, ceintures, missionsDuJour, nonLus, objectif } from "@/server/lecture";
import { calculerRattrapage } from "@/server/rattrapage";
import { moi } from "@/server/supabase";
import { LigneMission, MoinsDeTemps, Rattrapage } from "./Missions";

export default async function Aujourdhui() {
  const { profil, jour } = await moi();
  const [{ tous, actifs, retard, aFaire, faites, prochaine, raison }, { aFeter }, courrier, revue] = await Promise.all([missionsDuJour(), ceintures(), nonLus(), [7, 1].includes(jourSemaine(jour)) ? bilanSemaine() : null]);
  const invite = (await cookies()).has("invitation");
  if (!tous.length) redirect("/demarrage");

  const rattrapages = (await Promise.all([...new Set(retard.map((m) => m.goal_id))].map(objectif))).filter((o) => o !== null).map((o) => {
    const r = calculerRattrapage(o, jour);
    return { id: o.id, objectif: o.nom, nombre: r.nombre, fin: r.fin, finDecalage: r.finDecalage, finRepartition: r.finRepartition,
      // Trois jours sans séance : on propose de revenir par une toute petite mission.
      absence: ecartJours([...o.missions.flatMap((m) => m.faite_date ?? [])].sort().at(-1) ?? o.missions.map((m) => m.date).sort()[0], jour) >= 3 };
  });
  const nom = (id: string) => actifs.find((o) => o.id === id)!;
  const reste = aFaire.reduce((t, m) => t + m.minutes, 0);
  const total = reste + faites.reduce((t, m) => t + m.minutes, 0);
  const contexte: Contexte = !aFaire.length && faites.length ? "fini" : retard.length ? "retour" : aFaire.length ? (faites.length ? "milieu" : jourSemaine(jour) === 1 ? "lundi" : "a_faire") : faites.length ? "fini" : "repos";
  const titre = !actifs.length ? "Aucun objectif actif"
    : aFaire.length ? (faites.length ? <>Encore {duree(reste)} et c'est gagné</> : <>{duree(reste)} pour avancer aujourd'hui</>)
    : faites.length ? `Journée réussie, ${profil.prenom} !` : retard.length ? "On reprend ?" : "Rien de prévu aujourd'hui";

  return (
    <>
      <GarderPages adresses={["/", ...aFaire.map((m) => `/seance/${m.id}`), ...(prochaine ? [`/seance/${prochaine.id}`] : []), "/evolution", "/objectifs"]} etat={`${jour}-${faites.length}`} />
      <header>
        <p className="text-doux first-letter:uppercase">{dire(jour)}</p>
        <h1>{titre}</h1>
      </header>
      {tous.filter((o) => aFeter.has(o.id)).map((o) => <FeteCeinture key={o.id} id={o.id} objectif={o.nom} niveau={aFeter.get(o.id)!} lien />)}
      {invite && <Link className="btn-bord" href="/binome">Voir l'invitation reçue</Link>}
      {courrier && <Link className="carte block border-indigo" href="/binome"><span className="text-sm text-doux">{courrier.prenom} t'a écrit{courrier.nombre > 1 && ` ${courrier.nombre} messages`}</span><span className="block font-bold wrap-anywhere">« {courrier.dernier} »</span></Link>}
      {actifs.length > 0 && <MotDuSensei>{motDuSensei(contexte, ecartJours("2026-01-01", jour), raison)}</MotDuSensei>}
      {revue && !revue.note && revue.bilan.minutes > 0 && <Link className="btn-bord" href="/bilan">Voir mon bilan de la semaine</Link>}
      {rattrapages.map((r) => <Rattrapage key={r.id} {...r} />)}
      {(aFaire.length > 0 || faites.length > 0) && (
        <section className="flex flex-col gap-3" aria-label="Missions du jour">
          <p className="text-sm text-doux">Terminées : {faites.length} sur {faites.length + aFaire.length} · {duree(total)} prévues</p>
          <ul className="flex flex-col gap-3">
            {[...aFaire, ...faites].map((m, i) => {
              const o = nom(m.goal_id);
              return <LigneMission key={m.id} mission={m} objectif={`${o.icone} ${o.nom}`} unite={o.unite} premiere={i === 0 && m.statut === "a_faire"} />;
            })}
          </ul>
        </section>
      )}
      {aFaire.length > 0 && <MoinsDeTemps missions={aFaire.map(({ id, titre, minutes }) => ({ id, titre, minutes }))} />}
      {!aFaire.length && prochaine && (
        <section className="carte flex flex-col gap-3">
          <div><p className="text-sm text-doux">Prochaine mission, {dire(prochaine.date)}</p><h2>{prochaine.titre}</h2></div>
          <Link className="btn-bord" href={`/seance/${prochaine.id}`}>Prendre de l'avance</Link>
        </section>
      )}
      {!actifs.length && <><p>Tes objectifs sont en pause ou terminés. Ta progression est bien gardée.</p><Link className="btn" href="/objectifs">Voir mes objectifs</Link></>}
      {actifs.length > 0 && !aFaire.length && !prochaine && !retard.length && (
        <section className="carte flex flex-col gap-3"><h2>Toutes tes missions sont faites</h2><p>Valide tes étapes, ou choisis une nouvelle date pour continuer.</p><Link className="btn" href="/objectifs">Voir mes objectifs</Link></section>
      )}
    </>
  );
}
