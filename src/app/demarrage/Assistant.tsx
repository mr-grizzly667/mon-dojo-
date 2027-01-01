"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { ActionsEtape } from "@/components/ActionsEtape";
import { Noeud } from "@/components/BarreCeinture";
import { nomCeinture } from "@/components/Ceinture";
import { ChoixApparence, ChoixRythme } from "@/components/ChampsObjectif";
import { EditeurEtapes, type EtapeSaisie } from "@/components/EditeurEtapes";
import { MotDuSensei } from "@/components/Kaze";
import { Message } from "@/components/Message";
import { ajouterJours, dire, duree } from "@/domain/dates";
import { BROUILLON, effacerBrouillons, garderBrouillon, lireBrouillon } from "@/domain/objectif/brouillon";
import { ideesParEtape, nettoyerActions } from "@/domain/objectif/idees";
import { estMesurable, estVague, suggererModele } from "@/domain/objectif/precision";
import { SUIVIS, type Creation } from "@/domain/objectif/schema";
import { faisabilite } from "@/domain/planification/faisabilite";
import { niveauEtape } from "@/domain/progression/ceintures";
import { creerObjectif } from "@/server/actions";
import type { Modele } from "@/server/types";

type Saisie = Omit<Creation, "etapes"> & { etapes: EtapeSaisie[]; pret: boolean; auto: string };

const VIDE: Saisie = {
  nom: "", raison: "", resultat: "", date_cible: null, jours: [1, 2, 3, 4, 5], minutes: 30, icone: "🎯", couleur: "indigo",
  template_id: null, heures_estimees: null, suivi: "tache", unite: null, quantite_seance: null,
  premiere: { titre: "", minutes: 10 }, etapes: [], pret: false, auto: "",
};
const PREMIERE = "Préparer ce qu'il me faut et faire un premier essai";
const EXEMPLES = ["Réussir mon examen", "Parler anglais", "Courir 10 km", "Lire 12 livres", "Lancer mon projet"];

export function Assistant({ qui, modeles, jour, premier, complet }: { qui: string; modeles: Modele[]; jour: string; premier: boolean; complet: boolean }) {
  const [d, setD] = useState(VIDE);
  const [page, setPage] = useState(0);
  const [erreur, setErreur] = useState<string>();
  const [ouvert, setOuvert] = useState(false); // les réglages, si l'un d'eux est refusé
  const [occupe, demarrer] = useTransition();
  const titre = useRef<HTMLHeadingElement>(null);
  const maj = (m: Partial<Saisie>) => { setErreur(undefined); setD((x) => ({ ...x, ...m })); };

  // Garde la saisie si le téléphone recharge la page.
  useEffect(() => {
    const s = lireBrouillon<{ d: Saisie; page: number }>(qui, BROUILLON.objectif);
    if (s) { setD({ ...VIDE, ...s.d }); setPage(s.page); }
  }, [qui]);
  useEffect(() => { if (d !== VIDE || page) garderBrouillon(qui, BROUILLON.objectif, { d, page }); }, [qui, d, page]);

  function aller(p: number) {
    setErreur(undefined); setPage(p); window.scrollTo(0, 0);
    requestAnimationFrame(() => titre.current?.focus());
  }

  function suivant() {
    const souci = [
      d.nom.trim().length < 3 && "Écris ton objectif, même en quelques mots.",
      !d.raison.trim() && "Écris une raison, même courte. Elle t'aidera les jours difficiles.",
      !d.resultat.trim() && "Écris le résultat que tu veux voir.",
      d.date_cible !== null && d.date_cible <= jour && "Choisis une date dans le futur.",
      !d.jours.length ? "Choisis au moins un jour." : !(d.minutes >= 5 && d.minutes <= 600) && "Choisis entre 5 minutes et 10 heures par jour.",
    ][page];
    if (souci) setErreur(souci); else aller(page + 1);
  }

  function proposer(m: Modele | null) {
    const etapes: EtapeSaisie[] = m ? m.etapes.map((e) => ({ ...e })) : [
      { titre: "Poser les bases", critere: "J'ai terminé mes 5 premières séances", taches: [] },
      { titre: "Arriver à mi-chemin", critere: "J'ai fait la moitié du chemin vers mon résultat", taches: [] },
      { titre: "Atteindre mon objectif", critere: "", taches: [] },
    ];
    etapes[etapes.length - 1].critere = d.resultat; // la dernière étape, c'est le résultat voulu
    maj({
      etapes, pret: true, template_id: m?.id ?? null, icone: m?.icone ?? "🎯", couleur: m?.couleur ?? "indigo",
      suivi: m?.suivi ?? "tache", unite: m?.unite ?? null, quantite_seance: m?.quantite_seance ?? null, heures_estimees: m?.heures_indicatives ?? null,
      premiere: { titre: m?.premiere_mission ?? PREMIERE, minutes: 10 }, auto: m ? "" : PREMIERE,
    });
    aller(6);
  }

  function garderActions() {
    const etapes = d.etapes.map((e) => ({ ...e, taches: nettoyerActions(e.taches) })), action = etapes[0].taches[0] ?? PREMIERE;
    // Sans modèle, la première mission est la première action, sauf si la personne l'a déjà réécrite.
    maj({ etapes, ...(d.auto && d.premiere.titre === d.auto ? { premiere: { ...d.premiere, titre: action }, auto: action } : {}) });
    aller(7);
  }

  function valider() {
    demarrer(async () => {
      const { pret: _, auto: __, ...o } = d;
      effacerBrouillons(); // la réussite quitte la page
      const r = await creerObjectif({ ...o, etapes: o.etapes.map(({ titre, critere, taches }) => ({ titre, critere, taches: nettoyerActions(taches) })) });
      if (r?.erreur) { setErreur(r.erreur); setOuvert(true); garderBrouillon(qui, BROUILLON.objectif, { d, page }); }
    });
  }

  const horaire = d.jours.map((j) => ({ jour: j, minutes: d.minutes }));
  const f = page === 7 && d.date_cible && d.heures_estimees && horaire.length && d.minutes >= 5
    ? faisabilite({ besoin: d.heures_estimees * 60, horaire, debut: jour, fin: d.date_cible }) : null;
  const conseil = page === 5 ? suggererModele(`${d.nom} ${d.resultat}`, modeles) : null;
  const idees = page === 6 ? ideesParEtape(`${d.nom} ${d.resultat}`, modeles, d.template_id, d.etapes.length) : [];
  const tries = conseil ? [conseil, ...modeles.filter((m) => m !== conseil)] : modeles;

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col gap-5 p-5 pb-8">
      <div className="flex items-center justify-between">
        {page > 0 ? <button className="btn-texte -ml-3" onClick={() => aller(page - 1)}>Retour</button> : <span className="min-h-12" />}
        {!premier && <Link className="btn-texte -mr-3" href="/objectifs" onClick={effacerBrouillons}>Annuler</Link>}
      </div>
      {page < 6 && (
        <div>
          <div className="grid grid-cols-6 gap-1.5" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={`h-1.5 rounded ${i <= page ? "bg-vent" : "bg-trait"}`} />)}</div>
          <p className="mt-2 text-sm text-doux">Question {page + 1} sur 6</p>
        </div>
      )}
      <h1 ref={titre} tabIndex={-1} id="question" className="outline-none">
        {["Quel objectif veux\u2011tu atteindre\u00a0?", "Pourquoi est-ce important pour toi\u00a0?", "Comment sauras-tu que tu as réussi\u00a0?", "Pour quelle date\u00a0?", "Combien de temps par jour, et quels jours\u00a0?", "As-tu déjà un programme\u00a0?", "Que vas-tu faire, concrètement\u00a0?", "Voici ton chemin"][page]}
      </h1>

      {page === 0 && <>
        {premier && <MotDuSensei>Bienvenue ! Je suis Sensei Kaze. Je souffle fort, mais toujours dans ton dos.</MotDuSensei>}
        <textarea aria-labelledby="question" className="champ" rows={2} maxLength={120} value={d.nom} onChange={(e) => maj({ nom: e.target.value })} />
        <div><p className="mb-2 text-sm text-doux">Ou pars d'un exemple :</p>
          <div className="flex flex-wrap gap-2">{EXEMPLES.map((x) => <button key={x} className="min-h-12 rounded-2xl border border-doux bg-plein px-4" onClick={() => maj({ nom: x })}>{x}</button>)}</div></div>
        {premier && <Link className="btn-texte self-start px-0 text-left" href="/projets">Commencer plutôt par un projet</Link>}
        {d.nom.trim().length >= 3 && estVague(d.nom) &&
          <p className="rounded-2xl bg-teinte px-4 py-3">Bonne direction ! Pour bien viser, dis <strong>quoi</strong> exactement. Par exemple : « Courir 5 km sans m'arrêter » plutôt que « Être en forme ».</p>}
        {complet && <p className="rounded-2xl bg-teinte px-4 py-3">Tu as déjà 3 objectifs actifs. Celui-ci sera créé en pause, prêt à démarrer quand tu veux.</p>}
      </>}

      {page === 1 && <>
        <textarea aria-labelledby="question" className="champ" rows={4} maxLength={500} value={d.raison} onChange={(e) => maj({ raison: e.target.value })} />
        <p className="text-doux">Personne d'autre ne verra cette réponse. Sensei Kaze te la rappellera les jours difficiles.</p>
      </>}

      {page === 2 && <>
        <textarea aria-labelledby="question" className="champ" rows={3} maxLength={300} value={d.resultat} onChange={(e) => maj({ resultat: e.target.value })} />
        <p className="text-doux">Par exemple : « Avoir au moins 12/20 » ou « Parler 5 minutes sans aide ».</p>
        {d.resultat.trim().length > 5 && !estMesurable(d.resultat) &&
          <p className="rounded-2xl bg-teinte px-4 py-3">Peux-tu ajouter un chiffre ou une preuve ? Tu sauras alors sans hésiter que c'est gagné. Tu peux aussi continuer comme ça.</p>}
      </>}

      {page === 3 && <>
        <input aria-labelledby="question" type="date" className="champ" min={ajouterJours(jour, 1)} value={d.date_cible ?? ""} onChange={(e) => maj({ date_cible: e.target.value || null })} />
        <p className="text-doux">Pas de date ? Laisse vide. On préparera les 12 prochaines semaines.</p>
      </>}

      {page === 4 && <ChoixRythme jours={d.jours} minutes={d.minutes} changer={maj} />}

      {page === 5 && <>
        <Link className="btn" href="/import">Oui, importer mon programme</Link>
        <h2>Non, je choisis un modèle</h2>
        <ul className="flex flex-col gap-2">{tries.map((m) => (
          <li key={m.id}><button className={`carte flex w-full items-center gap-4 text-left ${m === conseil ? "border-2 border-vent" : ""}`} onClick={() => proposer(m)}>
            <span className="text-3xl" aria-hidden="true">{m.icone}</span>
            <span><strong className="block">{m.nom}</strong><span className="text-sm text-doux">{m === conseil ? "Conseillé pour ton objectif" : m.description}</span></span>
          </button></li>))}
        </ul>
        <button className="btn-bord" onClick={() => proposer(null)}>Partir de zéro</button>
      </>}

      {page === 6 && d.pret && <>
        <p>Écris de petites actions, que tu peux finir en {duree(d.minutes)}. Chaque jour, l'app t'en donne une.</p>
        {d.etapes.map((e, i) => {
          const n = nettoyerActions(e.taches).length, champ = <ActionsEtape nom={`étape ${i + 1}`} taches={e.taches} idees={idees[i]} changer={(taches) => maj({ etapes: d.etapes.map((x, k) => (k === i ? { ...x, taches } : x)) })} />;
          return i ? <details key={i} className="carte"><summary className="min-h-11 content-center font-bold wrap-anywhere">Étape {i + 1} : {e.titre} <span className="font-normal text-doux">· {n ? `${n} ${n > 1 ? "actions" : "action"}` : "à remplir maintenant ou plus tard"}</span></summary><div className="mt-3">{champ}</div></details>
            : <section key={i} className="carte flex flex-col gap-3"><h2 className="wrap-anywhere">Étape 1 : {e.titre}</h2>{champ}</section>;
        })}
      </>}

      {page === 7 && d.pret && <>
        <p>C'est prêt. Relis, change ce que tu veux, puis lance-toi.</p>
        {f && !f.ok && (
          <section className="carte flex flex-col gap-3 border-2 border-vent">
            <h2>Le temps risque de manquer</h2>
            <p>Il faut environ {duree(f.besoin)} et tu as {duree(f.disponible)} d'ici ta date. Ce n'est pas grave, on ajuste :</p>
            {f.minutesParJour && <button className="btn-bord" onClick={() => maj({ minutes: f.minutesParJour! })}>Passer à {duree(f.minutesParJour)} par jour</button>}
            {f.dateProposee && <button className="btn-bord" onClick={() => maj({ date_cible: f.dateProposee })}>Viser le {dire(f.dateProposee, true)}</button>}
            {d.etapes.length > 1 && <button className="btn-bord" onClick={() => maj({ resultat: d.etapes[0].critere, heures_estimees: Math.max(1, Math.round(d.heures_estimees! / d.etapes.length)), etapes: d.etapes.slice(0, 1) })}>Viser d'abord l'étape 1</button>}
            <p className="text-sm text-doux">Tu peux aussi garder ton choix et valider.</p>
          </section>
        )}
        <section className="carte flex flex-col gap-3 bg-teinte">
          <h2>Ta première mission</h2>
          <label><span className="sr-only">Première mission</span><textarea className="champ" rows={2} maxLength={200} value={d.premiere.titre} onChange={(e) => maj({ premiere: { ...d.premiere, titre: e.target.value } })} /></label>
          <p>{d.premiere.minutes} minutes, pas une de plus.</p>
        </section>
        <section className="carte"><h2>Tes étapes</h2>
          <ol className="mt-3 flex flex-col gap-4">{d.etapes.map((e, i) => { const n = niveauEtape(i + 1, d.etapes.length); return (
            <li key={i} className="flex items-center gap-4"><Noeud niveau={n} className="w-12 shrink-0" />
              <div className="min-w-0 wrap-anywhere"><p className="text-sm text-doux">{nomCeinture(n)}</p><p className="font-semibold">{e.titre || `Étape ${i + 1}`}</p>{e.critere && <p className="text-sm text-doux">{e.critere}</p>}</div></li>); })}</ol>
          <details open={ouvert || undefined} className="mt-3 border-t border-trait pt-2"><summary className="min-h-11 content-center font-semibold text-vent">Modifier les étapes</summary>
            <div className="mt-3"><EditeurEtapes etapes={d.etapes} changer={(etapes) => maj({ etapes })} /></div></details>
        </section>
        <section className="carte"><h2>Ton objectif</h2>
          <p className="mt-3 flex items-center gap-4"><span aria-hidden="true" className="w-12 shrink-0 text-center text-3xl">{d.icone}</span><span className="min-w-0 wrap-anywhere"><strong className="block">{d.nom}</strong>
            <span className="text-sm text-doux">{duree(d.minutes)} par jour, {d.jours.length} {d.jours.length > 1 ? "jours" : "jour"} par semaine · {d.date_cible ? `pour le ${dire(d.date_cible, true)}` : "sans date"}</span></span></p>
          <details open={ouvert || undefined} className="mt-3 border-t border-trait pt-2"><summary className="min-h-11 content-center font-semibold text-vent">Modifier l'objectif</summary><div className="mt-3 flex flex-col gap-5">
        <label><span className="etiquette">Nom</span><input className="champ" maxLength={120} value={d.nom} onChange={(e) => maj({ nom: e.target.value })} /></label>
        <ChoixApparence icone={d.icone} couleur={d.couleur} changer={maj} />
        <fieldset><legend className="etiquette">Comment suivre tes progrès ?</legend>
          <div className="grid grid-cols-2 gap-2">{Object.entries(SUIVIS).map(([k, n]) =>
            <label key={k} className="choix"><input type="radio" name="suivi" className="sr-only" checked={d.suivi === k} onChange={() => maj({ suivi: k as Saisie["suivi"] })} />{n}</label>)}</div>
        </fieldset>
        {d.suivi === "quantite" && <div className="grid grid-cols-2 gap-2">
          <label><span className="etiquette">Par séance</span><input className="champ" type="number" inputMode="decimal" min={0} value={d.quantite_seance ?? ""} onChange={(e) => maj({ quantite_seance: Number(e.target.value) || null })} /></label>
          <label><span className="etiquette">Unité</span><input className="champ" placeholder="pages, km…" maxLength={30} value={d.unite ?? ""} onChange={(e) => maj({ unite: e.target.value || null })} /></label></div>}
        <label><span className="etiquette">Temps total nécessaire, en heures (facultatif)</span>
          <input className="champ" type="number" inputMode="numeric" min={1} value={d.heures_estimees ?? ""} onChange={(e) => maj({ heures_estimees: Number(e.target.value) || null })} />
          <span className="mt-1 block text-sm text-doux">C'est une estimation. Elle sert à vérifier que ta date est réaliste.</span></label>
          </div></details></section>
        <p className="text-center text-sm text-doux">Rien n'est enregistré avant ta validation.</p>
      </>}

      <div className="mt-auto flex flex-col gap-3">
        <Message retour={{ erreur }} />
        {page < 5 && <button className="btn" onClick={suivant}>{page === 3 && !d.date_cible ? "Continuer sans date" : "Continuer"}</button>}
        {page === 6 && <button className="btn" onClick={garderActions}>{d.etapes[0]?.taches.some((t) => t.trim()) ? "Continuer" : "Continuer sans actions"}</button>}
        {page === 7 && <button className="btn" disabled={occupe} onClick={valider}>{occupe ? "Un instant…" : "Valider et commencer"}</button>}
      </div>
    </main>
  );
}
