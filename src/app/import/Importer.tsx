"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ChoixApparence, ChoixRythme } from "@/components/ChampsObjectif";
import { EditeurEtapes, type EtapeSaisie } from "@/components/EditeurEtapes";
import { MotDuSensei } from "@/components/Kaze";
import { Message } from "@/components/Message";
import type { Programme } from "@/domain/analyse/types";
import { dire, duree, NOMS_JOURS } from "@/domain/dates";
import { BROUILLON, effacerBrouillons, garderBrouillon, lireBrouillon } from "@/domain/objectif/brouillon";
import type { COULEURS, Importation } from "@/domain/objectif/schema";
import { debutConseille, etapesDuProgramme, joursDuProgramme, planifier, verifierProgramme, type MissionPlan, type Options } from "@/domain/planification/programme";
import { analyserColle, analyserFichier, importerProgramme, preparerFichier, type RetourAnalyse } from "@/server/actions";
import { Apercu } from "./Apercu";

type Page = "source" | "taches" | "rythme" | "temps" | "apercu" | "objectif";
type Etat = {
  page: Page; texte: string; source: Importation["source"] | null; programme: Programme | null;
  exclues: number[]; durees: Record<number, number>; estimation: number;
  debut: string; fin: string | null; jours: number[]; minutes: number; revision: boolean; garderJournees: boolean; reduire: boolean;
  missions: MissionPlan[]; etapes: (EtapeSaisie & { rang?: number })[];
  nom: string; raison: string; resultat: string; icone: string; couleur: keyof typeof COULEURS;
};
const DEPART: Etat = {
  page: "source", texte: "", source: null, programme: null, exclues: [], durees: {}, estimation: 30, debut: "", fin: null,
  jours: [1, 2, 3, 4, 5], minutes: 30, revision: true, garderJournees: true, reduire: false, missions: [], etapes: [], nom: "", raison: "", resultat: "", icone: "🎯", couleur: "indigo",
};
const GENRE = {
  jour: "Il est organisé par jour. Je garde cette organisation.", semaine: "Il est organisé par semaine. Je répartis chaque semaine sur tes jours.",
  chapitre: "Il est organisé par chapitre. Je le répartis sur tes jours, dans l'ordre.", liste: "C'est une liste de tâches. Je la répartis sur tes jours, dans l'ordre.",
};

const MIMES: Record<string, string> = {
  pdf: "application/pdf", csv: "text/csv", txt: "text/plain",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** Envoi direct au stockage, avec l'avancement : utile quand la connexion est lente. */
function deposer(adresse: string, f: File, ext: string, avancer: (p: number) => void) {
  return new Promise<void>((ok, ko) => {
    const x = new XMLHttpRequest();
    x.open("PUT", adresse);
    x.setRequestHeader("content-type", MIMES[ext]);
    x.upload.onprogress = (e) => e.lengthComputable && avancer(Math.floor((e.loaded / e.total) * 100));
    x.onload = () => (x.status < 300 ? ok() : ko(new Error(String(x.status))));
    x.onerror = () => ko(new Error("réseau"));
    x.send(f);
  });
}

export function Importer({ qui, jour, complet }: { qui: string; jour: string; complet: boolean }) {
  const [e, setE] = useState<Etat>({ ...DEPART, debut: jour });
  const [erreur, setErreur] = useState<string>();
  const [envoi, setEnvoi] = useState<number | null>(null);
  const [occupe, demarrer] = useTransition();
  const titre = useRef<HTMLHeadingElement>(null), pret = useRef(false);
  const maj = (m: Partial<Etat>) => { setErreur(undefined); setE((x) => ({ ...x, ...m })); };

  useEffect(() => {
    const garde = lireBrouillon<Etat>(qui, BROUILLON.import);
    if (garde) setE({ ...DEPART, ...garde });
    else {
      // Reprend les réponses déjà données au démarrage.
      const d = lireBrouillon<{ d: Partial<Etat> & { date_cible?: string | null } }>(qui, BROUILLON.objectif)?.d;
      if (d) setE((x) => ({ ...x, nom: d.nom ?? "", raison: d.raison ?? "", resultat: d.resultat ?? "", fin: d.date_cible ?? null, jours: d.jours?.length ? d.jours : x.jours, minutes: d.minutes || x.minutes }));
    }
  }, [qui, jour]);
  useEffect(() => { if (pret.current) garderBrouillon(qui, BROUILLON.import, e); pret.current = true; }, [qui, e]);

  function aller(page: Page, m: Partial<Etat> = {}) {
    maj({ ...m, page }); window.scrollTo(0, 0);
    requestAnimationFrame(() => titre.current?.focus());
  }

  const gardees = useMemo(() => e.programme?.taches.filter((t) => !e.exclues.includes(t.id)) ?? [], [e.programme, e.exclues]);
  const textes = e.programme?.taches.filter((t) => t.presentation) ?? [];
  const aEstimer = gardees.filter((t) => t.minutes === null && !e.durees[t.id]).length;
  const rythmeValide = e.jours.length > 0 && e.minutes >= 5 && e.minutes <= 600 && e.estimation >= 1 && !!e.debut && e.debut >= jour && gardees.length > 0;
  const options: Options | null = rythmeValide && e.programme ? {
    taches: gardees.map((t) => ({ ...t, minutes: e.durees[t.id] ?? t.minutes ?? e.estimation, estimee: !e.durees[t.id] && (t.minutes === null || t.deduite) })),
    organisation: e.programme.organisation, horaire: e.jours.map((j) => ({ jour: j, minutes: e.minutes })),
    debut: e.debut, fin: e.fin, revision: e.revision, garderJournees: e.garderJournees,
  } : null;
  const calcule = e.page === "temps" || e.page === "taches";
  const bilan = useMemo(() => (calcule && options && e.fin && e.fin >= e.debut ? verifierProgramme({ ...options, fin: e.fin }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [calcule, gardees, e.durees, e.estimation, e.debut, e.fin, e.jours, e.minutes, e.revision, e.garderJournees]);

  async function envoyer(f: File): Promise<RetourAnalyse> {
    const p = await preparerFichier(f.name, f.size);
    if ("erreur" in p) return p;
    setEnvoi(0);
    await deposer(p.adresse, f, p.chemin.split(".").at(-1)!, setEnvoi);
    return analyserFichier(p.chemin, f.name);
  }

  function analyser(quoi: string | File) {
    setErreur(undefined);
    demarrer(async () => {
      const r = await (typeof quoi === "string" ? analyserColle(quoi) : envoyer(quoi)).catch(() => ({ erreur: "L'envoi n'a pas abouti. Vérifie ta connexion et réessaie." }));
      setEnvoi(null);
      if ("erreur" in r) return setErreur(r.erreur);
      const p = r.programme, vraies = p.taches.filter((t) => !t.presentation), jours = joursDuProgramme(vraies);
      aller("taches", {
        programme: p, source: r.source, exclues: p.taches.filter((t) => t.presentation).map((t) => t.id), durees: {}, reduire: false, debut: debutConseille(vraies, jour), nom: e.nom && e.nom !== e.programme?.titre ? e.nom : p.titre ?? "",
        ...(jours ? { jours } : {}), revision: p.organisation !== "jour",
      });
    });
  }

  function decouper(o: Partial<Options> = {}) {
    if (!options) return;
    const x = { ...options, ...o }, p = planifier(x);
    if (!p.complet) return setErreur("Ce programme dure plus de 10 ans à ce rythme. Augmente ton temps par jour ou retire des tâches.");
    const { etapes, etapeDe } = etapesDuProgramme(gardees, e.resultat);
    aller("apercu", { missions: p.missions.map((m) => ({ ...m, tache: etapeDe(m.tache) })), etapes: etapes.map((s, rang) => ({ ...s, rang })), fin: x.fin ?? null, minutes: x.horaire[0].minutes });
  }

  function continuerRythme() {
    if (!e.jours.length) return setErreur("Choisis au moins un jour.");
    if (!(e.minutes >= 5 && e.minutes <= 600)) return setErreur("Choisis entre 5 minutes et 10 heures par jour.");
    if (!e.debut || e.debut < jour) return setErreur("Choisis aujourd'hui ou une date de début à venir.");
    if (e.fin && e.fin < e.debut) return setErreur("La date de fin doit suivre la date de début.");
    if (options && e.fin && !verifierProgramme({ ...options, fin: e.fin }).ok) return aller("temps");
    decouper();
  }

  function valider() {
    demarrer(async () => {
      effacerBrouillons(); // la réussite quitte la page
      const r = await importerProgramme({
        nom: e.nom, raison: e.raison, resultat: e.resultat, icone: e.icone, couleur: e.couleur, date_cible: e.fin, jours: e.jours, minutes: e.minutes,
        etapes: e.etapes.map(({ titre, critere, taches }) => ({ titre, critere, taches })), source: e.source!,
        missions: e.missions.map((m) => { const i = e.etapes.findIndex((s) => s.rang === m.tache); return { etape: i < 0 ? null : i, date: m.date, titre: m.titre, minutes: m.minutes, estimee: m.estimee, type: m.type }; }),
      }).catch((x) => { if (String(x?.digest).startsWith("NEXT_REDIRECT")) throw x; return { erreur: "Ce n'est pas enregistré. Vérifie ta connexion et réessaie." }; });
      if (r?.erreur) { setErreur(r.erreur); garderBrouillon(qui, BROUILLON.import, e); }
    });
  }

  const retour: Record<Page, Page | null> = { source: null, taches: "source", rythme: "taches", temps: "rythme", apercu: "rythme", objectif: "apercu" };
  const avant = retour[e.page];
  const titres: Record<Page, string> = {
    source: "Ajoute ton programme", taches: "Voici ce que j'ai trouvé", rythme: "À quel rythme\u00a0?",
    temps: bilan && !bilan.ok ? "Tout ne tient pas avant ta date" : "Ça tient\u00a0!", apercu: "Ton programme, jour par jour", objectif: "Dernière étape",
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col gap-5 p-5 pb-8">
      <div className="flex items-center justify-between">
        {avant ? <button className="btn-texte -ml-3" onClick={() => aller(avant)}>Retour</button> : <Link className="btn-texte -ml-3" href="/demarrage">Retour</Link>}
      </div>
      <h1 ref={titre} tabIndex={-1} className="outline-none">{titres[e.page]}</h1>

      {e.page === "source" && <>
        <p>Je le découpe en missions, jour par jour. Tu vérifies tout avant de commencer.</p>
        <label><span className="etiquette">Colle ton programme</span>
          <textarea className="champ" rows={9} value={e.texte} onChange={(x) => maj({ texte: x.target.value })} placeholder={"Semaine 1\nLundi : lire le chapitre 1 (45 min)\nMercredi : exercices 1 à 5"} /></label>
        <Message retour={{ erreur }} />
        <button className="btn" disabled={occupe || !e.texte.trim()} onClick={() => analyser(e.texte)}>{occupe ? (envoi !== null && envoi < 100 ? `Envoi : ${envoi} %` : "Lecture en cours…") : "Analyser mon programme"}</button>
        <p className="text-center text-doux">ou</p>
        <label className={`btn-bord cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-soleil ${occupe ? "opacity-55" : ""}`}>Choisir un fichier
          <input type="file" accept={`.pdf,.docx,.xlsx,.csv,.txt,${Object.values(MIMES).join()}`} className="sr-only" disabled={occupe} onChange={(x) => {
            const c = x.target.files?.[0]; x.target.value = "";
            if (c) analyser(c);
          }} /></label>
        <p className="text-sm text-doux">PDF, Word, Excel, CSV ou TXT. 10 Mo maximum. Le fichier est effacé dès qu'il est lu ; seul son texte est gardé, et toi seul peux le voir.</p>
        <section className="carte flex flex-col gap-2"><h2>Pas de fichier prêt ?</h2><p>Remplis notre tableau avec Excel ou Google Sheets, puis importe-le.</p>
          <a className="btn-texte self-start px-0" href="/modele-programme.csv" download>Télécharger le tableau (CSV)</a></section>
      </>}

      {e.page === "taches" && e.programme && <>
        <p>{gardees.length} {gardees.length > 1 ? "tâches" : "tâche"}. {GENRE[e.programme.organisation]}</p>
        {e.programme.avertissements.map((a) => <p key={a} className="rounded-2xl bg-teinte px-4 py-3">{a}</p>)}
        <p className="text-doux">Décoche ce que tu ne veux pas garder. Les durées sont en minutes ; laisse vide si tu ne sais pas.</p>
        {e.reduire && bilan && !bilan.ok && <p aria-live="polite" className="sticky top-2 z-10 rounded-2xl border-2 border-vent bg-plein px-4 py-3 font-semibold">{bilan.enTrop > 0 ? `Encore ${duree(bilan.enTrop)} après ta date` : "La fin dépasse encore ta date"}</p>}
        {e.reduire && bilan?.ok && <p aria-live="polite" className="sticky top-2 z-10 rounded-2xl bg-vent px-4 py-3 font-semibold text-sur">Ça tient avant ta date !</p>}
        <ul className="carte divide-y divide-trait py-1">{e.programme.taches.filter((t) => !t.presentation).map((t, i, liste) => {
          const garde = !e.exclues.includes(t.id), nouvelle = t.section && t.section !== liste[i - 1]?.section;
          return (
            <li key={t.id} className="py-2">
              {nouvelle && <h2 className="pt-2 pb-1 text-base">{t.section}</h2>}
              <div className="flex items-center gap-3">
                <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" className="size-6 shrink-0 accent-vent" checked={garde} onChange={() => maj({ exclues: garde ? [...e.exclues, t.id] : e.exclues.filter((x) => x !== t.id) })} />
                  <span className={`min-w-0 wrap-break-word ${garde ? "" : "text-doux line-through"}`}>{t.titre}
                    {(t.date || t.jourSemaine) && <span className="block text-sm text-doux">{t.date ? dire(t.date) : NOMS_JOURS[t.jourSemaine! - 1]}</span>}</span>
                </label>
                <input aria-label={`Minutes pour ${t.titre}`} type="number" inputMode="numeric" min={1} max={6000} placeholder="?" disabled={!garde}
                  className="champ w-20 px-2 text-center" value={e.durees[t.id] ?? t.minutes ?? ""} onChange={(x) => {
                    const d = { ...e.durees }, v = Math.round(Number(x.target.value));
                    if (v > 0 && v <= 6000) d[t.id] = v; else delete d[t.id];
                    maj({ durees: d });
                  }} />
              </div>
            </li>
          );
        })}</ul>
        {textes.length > 0 && <section className="carte flex flex-col gap-2" aria-labelledby="textes">
          <h2 id="textes">{textes.length > 1 ? `${textes.length} textes mis de côté` : "Un texte mis de côté"}</h2>
          <p className="text-sm text-doux">{textes.length > 1 ? "Ils expliquent ton programme : ils ne deviendront pas des missions. Coche ceux qui sont un vrai travail à faire." : "Il explique ton programme : il ne deviendra pas une mission. Coche-le si c'est un vrai travail à faire."}</p>
          <ul className="divide-y divide-trait">{textes.map((t) => { const garde = !e.exclues.includes(t.id); return (
            <li key={t.id}><label className="flex min-h-12 cursor-pointer items-start gap-3 py-3">
              <input type="checkbox" className="size-6 shrink-0 accent-vent" checked={garde} onChange={() => maj({ exclues: garde ? [...e.exclues, t.id] : e.exclues.filter((x) => x !== t.id) })} />
              <span className="min-w-0 wrap-break-word">{t.section && <strong className="block">{t.section}</strong>}{t.titre}</span></label></li>); })}</ul>
        </section>}
        <Message retour={{ erreur }} />
        <button className="btn" onClick={() => (gardees.length ? aller("rythme") : setErreur("Garde au moins une tâche."))}>Continuer</button>
      </>}

      {e.page === "rythme" && e.programme && <>
        {joursDuProgramme(gardees) && <p className="rounded-2xl bg-teinte px-4 py-3">Ton programme cite des jours précis : ils sont déjà cochés. Ce qui tombe un jour décoché passera au prochain jour prévu.</p>}
        <ChoixRythme jours={e.jours} minutes={e.minutes} changer={maj} />
        <label><span className="etiquette">Date de début</span><input type="date" className="champ" min={jour} value={e.debut} onChange={(x) => maj({ debut: x.target.value })} /></label>
        <label><span className="etiquette">Date de fin (facultatif)</span><input type="date" className="champ" min={e.debut || jour} value={e.fin ?? ""} onChange={(x) => maj({ fin: x.target.value || null })} /></label>
        {aEstimer > 0 && <label><span className="etiquette">Durée estimée des tâches sans durée ({aEstimer})</span>
          <input type="number" inputMode="numeric" min={1} max={600} className="champ" value={e.estimation || ""} onChange={(x) => maj({ estimation: Math.min(600, Math.round(Number(x.target.value))) })} />
          <span className="mt-1 block text-sm text-doux">En minutes. Ces missions porteront la mention « durée estimée ».</span></label>}
        {e.programme.organisation === "jour" && <fieldset><legend className="etiquette">Si une journée dépasse ton temps</legend>
          <div className="grid gap-2">{([[true, "Garder les journées du programme"], [false, "Étaler sur les jours suivants"]] as const).map(([v, n]) =>
            <label key={n} className="choix"><input type="radio" name="journees" className="sr-only" checked={e.garderJournees === v} onChange={() => maj({ garderJournees: v })} />{n}</label>)}</div></fieldset>}
        <label className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" className="size-6 shrink-0 accent-vent" checked={e.revision} onChange={() => maj({ revision: !e.revision })} />
          <span>Ajouter une révision par semaine{e.revision && e.jours.length < 2 && <span className="block text-sm text-doux">Il faut au moins 2 jours par semaine.</span>}</span></label>
        <Message retour={{ erreur }} />
        <button className="btn" onClick={continuerRythme}>Voir mon programme</button>
      </>}

      {e.page === "temps" && options && bilan && !bilan.ok && <>
        <div className="grid grid-cols-2 gap-3">
          <div className="carte"><p className="text-sm text-doux">Ton programme{e.revision && ", révisions comprises"}</p><p className="text-2xl font-extrabold">{duree(bilan.plan.besoin)}</p></div>
          <div className="carte"><p className="text-sm text-doux">Ton temps disponible</p><p className="text-2xl font-extrabold">{duree(bilan.disponible)}</p></div>
        </div>
        <p>{bilan.dateProposee && `À ce rythme, tu finiras le ${dire(bilan.dateProposee, true)}, soit ${bilan.jours} ${bilan.jours > 1 ? "jours" : "jour"} après ta date. `}{bilan.enTrop > 0 && `Contenu placé après ta date : ${duree(bilan.enTrop)}.`}</p>
        <h2>Que préfères-tu ?</h2>
        {bilan.minutesParJour
          ? <button className="btn-bord flex-col" onClick={() => decouper({ horaire: e.jours.map((j) => ({ jour: j, minutes: bilan.minutesParJour! })) })}>Passer à {duree(bilan.minutesParJour)} par jour<span className="text-sm font-normal">Même date, tout le contenu</span></button>
          : <p className="text-doux">Plus de temps par jour ne suffirait pas, même avec 4 heures.</p>}
        {bilan.dateProposee && <button className="btn-bord flex-col" onClick={() => decouper({ fin: bilan.dateProposee })}>Finir le {dire(bilan.dateProposee, true)}<span className="text-sm font-normal">Même temps par jour, tout le contenu</span></button>}
        <button className="btn-bord flex-col" onClick={() => aller("taches", { reduire: true })}>Réduire le contenu<span className="text-sm font-normal">Tu choisis toi-même quoi retirer</span></button>
        <MotDuSensei>Changer de rythme, ce n'est pas reculer. C'est mieux viser.</MotDuSensei>
      </>}
      {e.page === "temps" && bilan?.ok && <button className="btn" onClick={() => decouper()}>Voir mon programme</button>}

      {e.page === "apercu" && <>
        <p>Rien n'est encore enregistré. Tu peux tout modifier.</p>
        <Apercu missions={e.missions} horaire={e.jours.map((j) => ({ jour: j, minutes: e.minutes }))} jour={jour} fin={e.fin} changer={(missions) => maj({ missions })} />
        <button className="btn" onClick={() => aller("objectif")} disabled={!e.missions.length}>Ce programme me convient</button>
      </>}

      {e.page === "objectif" && <>
        <p>Vérifie ton objectif et ses étapes, puis lance-toi.</p>
        {complet && <p className="rounded-2xl bg-teinte px-4 py-3">Tu as déjà 3 objectifs actifs. Celui-ci sera créé en pause, prêt à démarrer quand tu veux.</p>}
        <label><span className="etiquette">Nom de l'objectif</span><input className="champ" maxLength={120} value={e.nom} onChange={(x) => maj({ nom: x.target.value })} /></label>
        <label><span className="etiquette">Pourquoi est-ce important pour toi ?</span><textarea className="champ" rows={3} maxLength={500} value={e.raison} onChange={(x) => maj({ raison: x.target.value })} /></label>
        <label><span className="etiquette">Comment sauras-tu que tu as réussi ?</span><textarea className="champ" rows={2} maxLength={300} value={e.resultat} onChange={(x) => maj({ resultat: x.target.value })} /></label>
        <ChoixApparence icone={e.icone} couleur={e.couleur} changer={maj} />
        <h2>Étapes</h2>
        <EditeurEtapes etapes={e.etapes} changer={(etapes) => maj({ etapes })} />
        <Message retour={{ erreur }} />
        <button className="btn" disabled={occupe} onClick={valider}>{occupe ? "Enregistrement…" : `Valider mes ${e.missions.length} missions`}</button>
        <p className="text-sm text-doux">Début le {e.missions[0] && dire(e.missions[0].date, true)}, fin le {e.missions[0] && dire(e.missions.at(-1)!.date, true)}.</p>
      </>}
    </main>
  );
}
