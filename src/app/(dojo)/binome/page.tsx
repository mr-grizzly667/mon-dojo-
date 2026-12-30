import type { Metadata } from "next";
import { cookies } from "next/headers";
import { MotDuSensei } from "@/components/Kaze";
import { Ceinture, nomCeinture } from "@/components/Ceinture";
import { aujourdhui, dire, duree } from "@/domain/dates";
import { lireCodeEquipe } from "@/domain/equipe/schema";
import { defiSemaine, serieCommune } from "@/domain/progression/binome";
import { calculerCeinture } from "@/domain/progression/ceintures";
import { calculerEvolution } from "@/domain/progression/evolution";
import { apercuInvitation, binome, blocages, historique, invitation, objectif, objectifs } from "@/server/lecture";
import { moi } from "@/server/supabase";
import { Accepter, Actualiser, Copier, Debloquer, Discussion, EntrerCode, Gerer, Inviter, OublierInvitation, Partage } from "./Actions";

export const metadata: Metadata = { title: "Binôme" };

type Colonne = { nom: string; minutes: number; objectifs: { id: string; nom: string; icone: string; statut: string; pct: number; niveau: number; barrettes: number; serie: number }[] };

function Personne({ nom, minutes, objectifs }: Colonne) {
  return (
    <section className="carte min-w-0"><h3 className="wrap-anywhere">{nom}</h3>
      <p className="text-2xl font-extrabold tracking-tight">{duree(minutes)}</p><p className="text-sm text-doux">cette semaine</p>
      <ul className="mt-3 flex flex-col gap-4">{objectifs.map((o) => (
        <li key={o.id}><p className="font-semibold wrap-anywhere">{o.icone} {o.nom}</p>
          <Ceinture niveau={o.niveau} barrettes={o.barrettes} pct={o.pct} />
          <p className="text-sm">{nomCeinture(o.niveau, o.barrettes)}</p>
          <p className="text-sm text-doux">{o.statut === "atteint" ? "Objectif atteint !" : o.statut === "pause" ? "En pause" : `${o.pct} % · ${o.serie} ${o.serie > 1 ? "jours" : "jour"} de suite`}</p></li>))}</ul>
      {!objectifs.length && <p className="mt-3 text-sm text-doux">Aucun objectif partagé pour l'instant.</p>}
    </section>
  );
}

export default async function PageBinome({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ profil, jour }, b, q] = await Promise.all([moi(), binome(), searchParams]);
  const gardee = (await cookies()).get("invitation")?.value, garde = gardee && !lireCodeEquipe(gardee) ? gardee : undefined;

  if (!b) {
    const code = typeof q.code === "string" ? q.code : garde;
    const [invite, prenom, bloques] = await Promise.all([invitation(), code ? apercuInvitation(code.slice(0, 40)) : null, blocages()]);
    return (
      <>
        <header><h1>Avancer à deux</h1><p className="text-doux">Un binôme, c'est une personne qui avance avec toi et t'encourage.</p></header>
        {code && (prenom ? <Accepter code={code.slice(0, 40)} prenom={prenom} /> : <><OublierInvitation /><p role="alert" className="rounded-2xl bg-teinte px-4 py-3">Ce code ne marche pas ou il a expiré. Demande une nouvelle invitation.</p></>)}
        <section className="carte flex flex-col gap-3"><h2>Inviter quelqu'un</h2><p>Envoie un lien à une personne de confiance. Il sert une seule fois.</p>
          <Inviter invitation={invite && { code: invite.code, fin: dire(aujourdhui(profil.fuseau, new Date(invite.expire_le))) }} /></section>
        <section className="carte flex flex-col gap-3"><h2>J'ai reçu un code</h2><EntrerCode /></section>
        {bloques.length > 0 && <details className="carte"><summary className="font-bold">Personnes bloquées</summary><ul className="mt-2">{bloques.map((x) => <Debloquer key={x.bloque_id} id={x.bloque_id} prenom={x.prenom} />)}</ul></details>}
      </>
    );
  }

  const tous = (await objectifs()).filter((o) => o.statut !== "abandonne");
  const partages = new Map(b.partages.map((p) => [p.goal_id, p.programme]));
  const miens = (await Promise.all(tous.filter((o) => partages.has(o.id)).map(async (o) => {
    const [d, h] = await Promise.all([objectif(o.id), historique(o.id)]);
    return d && { ...d, ...h, niveau: d.ceintures.at(-1)?.niveau ?? 0 };
  }))).filter((o) => o !== null);
  const suivre = (l: typeof b.objectifs | typeof miens, j: string) => l.map((o) => {
    const e = calculerEvolution({ missions: o.missions, seances: o.seances, manques: o.manques, pauses: o.pauses, jour: j }), c = calculerCeinture(o.etapes, o.missions, o.niveau);
    return { etat: e.etat, vue: { id: o.id, nom: o.nom, icone: o.icone, statut: o.statut, pct: e.pct, serie: e.serie, niveau: c.niveau, barrettes: c.barrettes } };
  });
  const a = suivre(miens, jour), l = suivre(b.objectifs, b.jour);
  const defi = defiSemaine(miens, b.objectifs, jour), serie = serieCommune(a, l, b.depuis, jour < b.jour ? jour : b.jour);
  const complet = miens.length > 0 && b.objectifs.length > 0, copiables = b.objectifs.filter((o) => o.programme);
  const heure = new Intl.DateTimeFormat("fr-FR", { timeZone: profil.fuseau, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <>
      <Actualiser dernier={b.messages.filter((m) => !m.moi).at(-1)?.id} />
      {garde && <OublierInvitation />}
      <header><h1 className="wrap-anywhere">Toi et {b.prenom}</h1><p className="text-doux">{serie ? `Série commune : ${serie} ${serie > 1 ? "jours" : "jour"}` : "Votre série commune commence au premier jour réussi ensemble."}</p></header>
      {!complet && <MotDuSensei>{!miens.length ? "Partage un objectif plus bas. À deux, le vent souffle plus fort !" : `${b.prenom} n'a encore rien partagé. Un petit mot peut aider !`}</MotDuSensei>}

      {defi.cible > 0 && <section className="carte flex flex-col gap-3"><h2>{defi.reussi ? "Défi de la semaine réussi !" : "Le défi de la semaine"}</h2>
        <p>{defi.reussi ? "Vous l'avez fait ensemble. Même le vent est décoiffé." : `Ensemble, atteignez ${duree(defi.cible)} de travail avant lundi. Encore ${duree(defi.reste)}.`}</p>
        <div className="flex h-4 gap-0.5 overflow-hidden rounded bg-trait" role="progressbar" aria-label="Avancement du défi" aria-valuemin={0} aria-valuemax={defi.cible} aria-valuenow={Math.min(defi.cible, defi.moi + defi.lui)}>
          {[defi.moi, defi.lui].map((m, i) => m > 0 && <span key={i} className={i ? "bg-soleil" : "bg-vent"} style={{ width: `${(m / Math.max(defi.cible, defi.moi + defi.lui)) * 100}%` }} />)}</div>
        <p className="flex flex-wrap gap-x-4 text-sm"><span><span className="mr-1.5 inline-block size-3 rounded-sm bg-vent" aria-hidden="true" />Toi : {duree(defi.moi)}</span><span><span className="mr-1.5 inline-block size-3 rounded-sm bg-soleil" aria-hidden="true" />{b.prenom} : {duree(defi.lui)}</span></p></section>}

      <div className="grid grid-cols-2 gap-3"><Personne nom="Toi" minutes={defi.moi} objectifs={a.map((x) => x.vue)} /><Personne nom={b.prenom} minutes={defi.lui} objectifs={l.map((x) => x.vue)} /></div>
      {copiables.map((o) => <Copier key={o.id} id={o.id} nom={o.nom} />)}

      <section className="carte flex flex-col gap-3"><h2>Vos messages</h2>
        {b.messages.length ? <ol className="flex max-h-96 flex-col-reverse gap-2 overflow-y-auto" tabIndex={0} aria-label="Messages, du plus récent au plus ancien">{[...b.messages].reverse().map((m) => (
          <li key={m.id} className={`max-w-[85%] rounded-2xl px-4 py-2 wrap-anywhere ${m.moi ? "self-end bg-vent text-sur" : "self-start bg-teinte"}`}><span className="sr-only">{m.moi ? "Toi" : b.prenom} : </span>{m.texte}<span className="block text-xs opacity-80">{heure.format(new Date(m.cree_le))}</span></li>))}</ol>
          : <p className="text-doux">Aucun message. Lance le premier encouragement !</p>}
        <Discussion prenom={b.prenom} /></section>

      <section className="carte"><h2>Ce que je partage</h2>
        <p className="text-sm text-doux">{b.prenom} voit le nom, les étapes, le temps et l'avancement des objectifs cochés. Jamais ta raison ni tes notes.</p>
        <ul className="divide-y divide-trait">{tous.map((o) => <Partage key={o.id} id={o.id} nom={`${o.icone} ${o.nom}`} partage={partages.has(o.id)} programme={partages.get(o.id) ?? false} prenom={b.prenom} />)}</ul></section>
      <Gerer prenom={b.prenom} />
    </>
  );
}
