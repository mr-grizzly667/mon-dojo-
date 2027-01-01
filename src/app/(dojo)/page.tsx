import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { FeteCeinture } from "@/components/FeteCeinture";
import { GarderPages } from "@/components/HorsLigne";
import { Kaze } from "@/components/Kaze";
import { absent, aReprendre } from "@/domain/motivation/absence";
import { dire, duree, ecartJours, jourSemaine, momentDuJour } from "@/domain/dates";
import { motDuSensei, type Contexte } from "@/domain/motivation/messages";
import { presenter } from "@/domain/motivation/titre";
import { bilanSemaine, ceintures, missionsDuJour, nonLus, objectif, rappelsSansAppareil, semaine, tableauProjets } from "@/server/lecture";
import { CEINTURES } from "@/domain/progression/ceintures";
import { lireCodeEquipe } from "@/domain/equipe/schema";
import { equipes, prenoms } from "@/server/lecture-equipes";
import { calendrier, cibles } from "@/server/lecture-productivite";
import { calculerRattrapage } from "@/server/rattrapage";
import { clePublique } from "@/server/push";
import { moi } from "@/server/supabase";
import { Elan } from "./Elan";
import { MissionsDuJour, MissionVedette, MoinsDeTemps, Rattrapage, Retrouvailles } from "./Missions";
import { ResumeCibles, RendezVous } from "./Productivite";
import { ConseilsDuJour } from "./Conseils";
import { ResumeProjets, TachesDuJour } from "./Projets";
import { Suite } from "./Suite";
import { CadranDuJour, Semaine } from "./Tableau";

export default async function Aujourdhui() {
  const { profil, jour } = await moi();
  const [{ tous, actifs, retard, aFaire, faites, prochaine, raison, etapes }, { aFeter, niveau }, courrier, revue, jours, projets, elements, mesCibles, mesEquipes, noms, sansAppareil] = await Promise.all([missionsDuJour(), ceintures(), nonLus(), [7, 1].includes(jourSemaine(jour)) ? bilanSemaine() : null, semaine(), tableauProjets(), calendrier(jour, jour), cibles(), equipes(), prenoms(), rappelsSansAppareil()]);
  const garde = (await cookies()).get("invitation")?.value, invite = garde && (lireCodeEquipe(garde) ? "/equipes/rejoindre" : "/binome");
  const rendezVous = elements.filter((e) => e.type === "evenement");
  if (!tous.length && !projets.projets && !mesEquipes.length && lireCodeEquipe(garde ?? "")) redirect("/equipes/rejoindre");
  if (!tous.length && !projets.projets && !mesEquipes.length && !rendezVous.length && !mesCibles.length) redirect("/demarrage");
  const taches = projets.taches, nTaches = taches.length > 1 ? `${taches.length} tâches t'attendent` : "Une tâche t'attend";

  // Le programme complet ne se lit que s'il y a quelque chose à rattraper.
  const suivis = retard.length ? (await Promise.all(actifs.map((o) => objectif(o.id)))).filter((o) => o !== null) : [];
  const rattrapages = suivis.filter((o) => retard.some((m) => m.goal_id === o.id)).map((o) => {
    const r = calculerRattrapage(o, jour);
    const premiere = retard.find((m) => m.goal_id === o.id);
    return { id: o.id, objectif: o.nom, premiere: premiere && { id: premiere.id, titre: premiere.titre, minutes: premiere.minutes }, nombre: r.nombre, fin: r.fin, finDecalage: r.finDecalage, finRepartition: r.finRepartition,
      absence: absent(o.missions, jour) };
  });
  // De retour après une pause : un seul geste, et tout ce qui est déjà gagné. Le reste attend derrière « Reprendre autrement ».
  const pauses = aReprendre(suivis, jour).flatMap((o) => rattrapages.find((r) => r.id === o.id) ?? []), retour = pauses.length > 0;
  const acquis = { missions: suivis.reduce((t, o) => t + o.missions.filter((m) => m.statut === "faite").length, 0), ceinture: Math.max(0, ...suivis.map((o) => niveau.get(o.id) ?? 0)) };
  const nom = (id: string) => actifs.find((o) => o.id === id)!;
  const reste = aFaire.reduce((t, m) => t + m.minutes, 0);
  const contexte: Contexte = !aFaire.length && faites.length ? "fini" : retard.length ? "retour" : aFaire.length ? (faites.length ? "milieu" : jourSemaine(jour) === 1 ? "lundi" : "a_faire") : faites.length ? "fini" : "repos";
  const mot = motDuSensei(contexte, ecartJours("2026-01-01", jour), raison);
  const titre = retour ? `Bon retour, ${profil.prenom} !` : !actifs.length ? (taches.length ? nTaches : tous.length ? "Aucun objectif actif" : "Rien de prévu aujourd'hui")
    : aFaire.length ? (faites.length ? <>Encore {duree(reste)} et c'est gagné</> : <>{duree(reste)} et ta journée est gagnée</>)
    : faites.length ? `Journée réussie, ${profil.prenom} !` : retard.length ? "On reprend ?" : taches.length ? nTaches : "Rien de prévu aujourd'hui";

  const salut = { matin: "Bonjour", jour: "Bonjour", soir: "Bonsoir", nuit: "Bonsoir" }[momentDuJour(profil.fuseau)];
  const lignes = [...aFaire, ...faites].map((m) => {
    const o = nom(m.goal_id), liste = etapes.filter((e) => e.goal_id === m.goal_id), i = liste.findIndex((e) => e.id === m.step_id);
    return { mission: m, objectif: o.nom, icone: o.icone, unite: o.unite, etape: i < 0 ? null : { rang: i + 1, total: liste.length, titre: liste[i].titre, critere: liste[i].critere } };
  });
  const jourEnCours = aFaire.length > 0 || faites.length > 0;

  return (
    <div className="large flex flex-col gap-4 lg:grid lg:grid-cols-[1.25fr_1fr] lg:items-start lg:gap-6">
      <GarderPages adresses={["/", ...[...aFaire, ...retard.slice(0, 2)].map((m) => `/seance/${m.id}`), ...(prochaine ? [`/seance/${prochaine.id}`] : []), "/evolution", "/objectifs"]} etat={`${jour}-${faites.length}`} />
      <header className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 pb-2 lg:col-span-2 lg:gap-x-12 lg:pb-8">
        <p className="col-span-2 text-doux lg:col-span-1">{salut} {profil.prenom} · {dire(jour)}</p>
        <h1 className="min-w-0 text-[2rem] leading-[1.1] lg:text-6xl lg:leading-[1.05]">{titre}</h1>
        <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1">{jourEnCours && !retour ? <CadranDuJour missions={[...faites, ...aFaire].map((m) => ({ id: m.id, minutes: m.minutes, faite: m.statut === "faite" }))} /> : <Kaze className="size-24 lg:size-40" />}</div>
        {actifs.length > 0 && <p className="col-span-2 mt-2 max-w-2xl self-start lg:col-span-1 lg:mt-0 lg:text-xl">{mot} <span className="font-bold whitespace-nowrap text-vent max-lg:block"><span className="max-lg:hidden" aria-hidden="true">· </span>Sensei Kaze</span></p>}
      </header>
      <div className="flex min-w-0 flex-col gap-4 empty:hidden lg:col-span-2">
        {tous.filter((o) => aFeter.has(o.id)).map((o) => <FeteCeinture key={o.id} id={o.id} objectif={o.nom} niveau={aFeter.get(o.id)!} lien />)}
        {invite && <Link className="btn-bord" href={invite}>Voir l'invitation reçue</Link>}
        {retour ? <Retrouvailles pauses={pauses} acquis={acquis} jour={lignes} /> : <>
          {rattrapages.filter((r) => r.absence).map((r) => <Rattrapage key={r.id} {...r} />)}
          {jourEnCours && <MissionVedette lignes={lignes} />}</>}
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        {sansAppareil && actifs.length > 0 && clePublique() && <Link className="carte block" href="/rappels"><span className="block font-bold">Tes rappels ne peuvent pas encore arriver</span><span className="text-sm text-doux">Il reste une étape sur ton appareil. <span className="font-semibold text-vent underline underline-offset-4">La faire</span></span></Link>}
        {courrier && <Link className="carte block border-vent" href="/binome"><span className="text-sm text-doux">{courrier.prenom} t'a écrit{courrier.nombre > 1 && ` ${courrier.nombre} messages`}</span><span className="block font-bold wrap-anywhere">« {courrier.dernier} »</span></Link>}
        {revue && !revue.note && revue.bilan.minutes > 0 && <Link className="btn-bord" href="/bilan">Voir mon bilan de la semaine</Link>}
        {jourEnCours && !retour && <MissionsDuJour lignes={lignes} />}
        {aFaire.length > 0 && !retour && <MoinsDeTemps missions={aFaire.map(({ id, titre, minutes }) => ({ id, titre, minutes }))} />}
        {actifs.length > 0 && aFaire.length > 0 && <Semaine jours={jours} aujourdhui={jour} />}
        {/* La mission reste la première chose à faire ; les tâches de projet suivent. */}
        {taches.length > 0 && <TachesDuJour taches={taches} jour={jour} titre={aFaire.length ? "Tes tâches de projet" : "À faire maintenant"} />}
        {rendezVous.length > 0 && <RendezVous liste={rendezVous} />}
        {/* La mission du jour passe avant le rattrapage, sauf après une longue absence. */}
        {!retour && rattrapages.filter((r) => !r.absence).map((r) => <Rattrapage key={r.id} {...r} discret={aFaire.length > 0} />)}
        {!aFaire.length && prochaine && !retour && (
          <section className="carte flex flex-col gap-3">
            <div><p className="text-sm text-doux">Prochaine mission, {dire(prochaine.date)}</p><h2 className="wrap-anywhere">{presenter(prochaine.titre).titre}</h2></div>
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
          {actifs.length > 0 && <Suspense fallback={<div className="carte h-52 animate-pulse" />}><Elan id={(aFaire[0] ?? faites[0])?.goal_id ?? actifs[0].id} /></Suspense>}
          {!aFaire.length && actifs.length > 0 && <Semaine jours={jours} aujourdhui={jour} />}
          <Suite nom={[projets.projets > 0 && "mes projets", mesCibles.length > 0 && "mes cibles", actifs.length > 1 && "mes ceintures"].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " et $1") || null}>
          {projets.projets > 0 && <ResumeProjets t={projets} fuseau={profil.fuseau} noms={noms} />}
          {/* Arrive après le reste : ce calcul ne ralentit pas l'accueil. */}
          {projets.actifs > 0 && <Suspense><ConseilsDuJour /></Suspense>}
          {mesCibles.length > 0 && <ResumeCibles liste={mesCibles} />}
          {/* Avec un seul objectif, sa ceinture est déjà dans « Ton élan ». */}
          {actifs.length > 1 && <section className="carte"><h2>Mes ceintures</h2>
            <ul className="divide-y divide-trait">{actifs.map((o) => {
              const c = CEINTURES[niveau.get(o.id) ?? 0];
              return <li key={o.id}><Link href={`/evolution?objectif=${o.id}`} className="flex min-h-14 items-center gap-3 py-2">
                <span className="h-3 w-10 shrink-0 rounded-sm border border-doux" style={{ background: c.couleur }} aria-hidden="true" />
                <span className="min-w-0 flex-1"><span className="line-clamp-1 font-semibold">{o.nom}</span><span className="block text-sm text-doux">Ceinture {c.nom}</span></span><span aria-hidden="true" className="text-doux">→</span></Link></li>;
            })}</ul></section>}
          </Suite>
        </div>
      )}
    </div>
  );
}
