import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { FeteCeinture } from "@/components/FeteCeinture";
import { GarderPages } from "@/components/HorsLigne";
import { MotDuSensei } from "@/components/Kaze";
import { dire, duree, ecartJours, jourSemaine, momentDuJour } from "@/domain/dates";
import { motDuSensei, type Contexte } from "@/domain/motivation/messages";
import { bilanSemaine, ceintures, missionsDuJour, nonLus, objectif, semaine, tableauProjets } from "@/server/lecture";
import { CEINTURES } from "@/domain/progression/ceintures";
import { lireCodeEquipe } from "@/domain/equipe/schema";
import { equipes, prenoms } from "@/server/lecture-equipes";
import { calendrier, cibles } from "@/server/lecture-productivite";
import { calculerRattrapage } from "@/server/rattrapage";
import { moi } from "@/server/supabase";
import { MissionsDuJour, MoinsDeTemps, Rattrapage } from "./Missions";
import { ResumeCibles, RendezVous } from "./Productivite";
import { ConseilsDuJour } from "./Conseils";
import { ResumeProjets, TachesDuJour } from "./Projets";
import { CadranDuJour, Semaine } from "./Tableau";

export default async function Aujourdhui() {
  const { profil, jour } = await moi();
  const [{ tous, actifs, retard, aFaire, faites, prochaine, raison, etapes }, { aFeter, niveau }, courrier, revue, jours, projets, elements, mesCibles, mesEquipes, noms] = await Promise.all([missionsDuJour(), ceintures(), nonLus(), [7, 1].includes(jourSemaine(jour)) ? bilanSemaine() : null, semaine(), tableauProjets(), calendrier(jour, jour), cibles(), equipes(), prenoms()]);
  const garde = (await cookies()).get("invitation")?.value, invite = garde && (lireCodeEquipe(garde) ? "/equipes/rejoindre" : "/binome");
  const rendezVous = elements.filter((e) => e.type === "evenement");
  if (!tous.length && !projets.projets && !mesEquipes.length && lireCodeEquipe(garde ?? "")) redirect("/equipes/rejoindre");
  if (!tous.length && !projets.projets && !mesEquipes.length && !rendezVous.length && !mesCibles.length) redirect("/demarrage");
  const taches = projets.taches, nTaches = taches.length > 1 ? `${taches.length} tâches t'attendent` : "Une tâche t'attend";

  const rattrapages = (await Promise.all([...new Set(retard.map((m) => m.goal_id))].map(objectif))).filter((o) => o !== null).map((o) => {
    const r = calculerRattrapage(o, jour);
    const premiere = retard.find((m) => m.goal_id === o.id);
    return { id: o.id, objectif: o.nom, premiere: premiere && { id: premiere.id, titre: premiere.titre, minutes: premiere.minutes }, nombre: r.nombre, fin: r.fin, finDecalage: r.finDecalage, finRepartition: r.finRepartition,
      // Trois jours sans séance : on propose de revenir par une toute petite mission.
      absence: ecartJours([...o.missions.flatMap((m) => m.faite_date ?? [])].sort().at(-1) ?? o.missions.map((m) => m.date).sort()[0], jour) >= 3 };
  });
  const nom = (id: string) => actifs.find((o) => o.id === id)!;
  const reste = aFaire.reduce((t, m) => t + m.minutes, 0);
  const total = reste + faites.reduce((t, m) => t + m.minutes, 0);
  const contexte: Contexte = !aFaire.length && faites.length ? "fini" : retard.length ? "retour" : aFaire.length ? (faites.length ? "milieu" : jourSemaine(jour) === 1 ? "lundi" : "a_faire") : faites.length ? "fini" : "repos";
  const mot = motDuSensei(contexte, ecartJours("2026-01-01", jour), raison);
  const titre = !actifs.length ? (taches.length ? nTaches : tous.length ? "Aucun objectif actif" : "Rien de prévu aujourd'hui")
    : aFaire.length ? (faites.length ? <>Encore {duree(reste)} et c'est gagné</> : <>{aFaire.length > 1 ? `${aFaire.length} missions` : "Une mission"} aujourd'hui, {duree(reste)}{aFaire.length > 1 && " en tout"}</>)
    : faites.length ? `Journée réussie, ${profil.prenom} !` : retard.length ? "On reprend ?" : taches.length ? nTaches : "Rien de prévu aujourd'hui";

  const salut = { matin: "Bonjour", jour: "Bonjour", soir: "Bonsoir", nuit: "Bonsoir" }[momentDuJour(profil.fuseau)];
  const lignes = [...aFaire, ...faites].map((m) => {
    const o = nom(m.goal_id), liste = etapes.filter((e) => e.goal_id === m.goal_id), i = liste.findIndex((e) => e.id === m.step_id);
    return { mission: m, objectif: o.nom, icone: o.icone, unite: o.unite, etape: i < 0 ? null : { rang: i + 1, total: liste.length, titre: liste[i].titre, critere: liste[i].critere } };
  });
  const jourEnCours = aFaire.length > 0 || faites.length > 0;
  const cadran = <CadranDuJour missions={[...faites, ...aFaire].map((m) => ({ id: m.id, minutes: m.minutes, faite: m.statut === "faite" }))}><p>{mot}</p><p className="text-sm font-bold text-vent">Sensei Kaze</p></CadranDuJour>;

  return (
    <div className="large flex flex-col gap-4 lg:grid lg:grid-cols-[1.25fr_1fr] lg:items-start lg:gap-6">
      <GarderPages adresses={["/", ...[...aFaire, ...retard.slice(0, 2)].map((m) => `/seance/${m.id}`), ...(prochaine ? [`/seance/${prochaine.id}`] : []), "/evolution", "/objectifs"]} etat={`${jour}-${faites.length}`} />
      <header className="lg:col-span-2">
        <p className="text-doux">{salut} {profil.prenom} · {dire(jour)}</p>
        <h1 className="lg:text-4xl">{titre}</h1>
      </header>
      <div className="flex min-w-0 flex-col gap-4">
        {tous.filter((o) => aFeter.has(o.id)).map((o) => <FeteCeinture key={o.id} id={o.id} objectif={o.nom} niveau={aFeter.get(o.id)!} lien />)}
        {invite && <Link className="btn-bord" href={invite}>Voir l'invitation reçue</Link>}
        {courrier && <Link className="carte block border-vent" href="/binome"><span className="text-sm text-doux">{courrier.prenom} t'a écrit{courrier.nombre > 1 && ` ${courrier.nombre} messages`}</span><span className="block font-bold wrap-anywhere">« {courrier.dernier} »</span></Link>}
        {actifs.length > 0 && !aFaire.length && (jourEnCours ? cadran : <MotDuSensei>{mot}</MotDuSensei>)}
        {revue && !revue.note && revue.bilan.minutes > 0 && <Link className="btn-bord" href="/bilan">Voir mon bilan de la semaine</Link>}
        {rattrapages.filter((r) => r.absence).map((r) => <Rattrapage key={r.id} {...r} />)}
        {jourEnCours && <MissionsDuJour lignes={lignes} />}
        {aFaire.length > 0 && <MoinsDeTemps missions={aFaire.map(({ id, titre, minutes }) => ({ id, titre, minutes }))} />}
        {/* La mission reste la première chose à faire ; les tâches de projet suivent. */}
        {taches.length > 0 && <TachesDuJour taches={taches} jour={jour} titre={aFaire.length ? "Tes tâches de projet" : "À faire maintenant"} />}
        {rendezVous.length > 0 && <RendezVous liste={rendezVous} />}
        {/* La mission du jour passe avant le rattrapage, sauf après une longue absence. */}
        {rattrapages.filter((r) => !r.absence).map((r) => <Rattrapage key={r.id} {...r} discret={aFaire.length > 0} />)}
        {!aFaire.length && prochaine && (
          <section className="carte flex flex-col gap-3">
            <div><p className="text-sm text-doux">Prochaine mission, {dire(prochaine.date)}</p><h2>{prochaine.titre}</h2></div>
            <Link className="btn-bord" href={`/seance/${prochaine.id}`}>Prendre de l'avance</Link>
          </section>
        )}
        {!tous.length && <section className="carte flex flex-col gap-3"><h2>Tu n'as pas encore d'objectif</h2><p>Un objectif te donne une petite mission par jour, en plus de tes projets.</p><Link className="btn-bord self-start" href="/demarrage">Créer un objectif</Link></section>}
        {tous.length > 0 && !actifs.length && <><p>Tes objectifs sont en pause ou terminés. Ta progression est bien gardée.</p><Link className="btn" href="/objectifs">Voir mes objectifs</Link></>}
        {actifs.length > 0 && !aFaire.length && !prochaine && !retard.length && (
          <section className="carte flex flex-col gap-3"><h2>Toutes tes missions sont faites</h2><p>Valide tes étapes, ou choisis une nouvelle date pour continuer.</p><Link className="btn" href="/objectifs">Voir mes objectifs</Link></section>
        )}
      </div>
      {(actifs.length > 0 || projets.projets > 0 || mesCibles.length > 0) && (
        <div className="flex min-w-0 flex-col gap-4">
          {/* Tant qu'il reste une mission, la consigne passe avant l'avancement. */}
          {aFaire.length > 0 && cadran}
          {projets.projets > 0 && <ResumeProjets t={projets} fuseau={profil.fuseau} noms={noms} />}
          {/* Arrive après le reste : ce calcul ne ralentit pas l'accueil. */}
          {projets.actifs > 0 && <Suspense><ConseilsDuJour /></Suspense>}
          {mesCibles.length > 0 && <ResumeCibles liste={mesCibles} />}
          {actifs.length > 0 && <><Semaine jours={jours} aujourdhui={jour} />
          <section className="carte"><h2>Mes ceintures</h2>
            <ul className="divide-y divide-trait">{actifs.map((o) => {
              const c = CEINTURES[niveau.get(o.id) ?? 0];
              return <li key={o.id}><Link href={`/evolution?objectif=${o.id}`} className="flex min-h-14 items-center gap-3 py-2">
                <span className="h-3 w-10 shrink-0 rounded-sm border border-doux" style={{ background: c.couleur }} aria-hidden="true" />
                <span className="min-w-0 flex-1"><span className="line-clamp-1 font-semibold">{o.nom}</span><span className="block text-sm text-doux">Ceinture {c.nom}</span></span><span aria-hidden="true" className="text-doux">→</span></Link></li>;
            })}</ul></section></>}
        </div>
      )}
    </div>
  );
}
