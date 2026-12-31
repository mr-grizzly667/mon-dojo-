import type { Metadata } from "next";
import Link from "next/link";
import { MotDuSensei } from "@/components/Kaze";
import { bilanDe, priorites, risques, type Duree } from "@/domain/assistant/regles";
import { accorderIA, supprimerConversation } from "@/server/assistant";
import { conversations, donneesAssistant, echanges, etatIA } from "@/server/lecture-assistant";
import { Confirmer } from "../projets/Actions";
import { BilanCalcule, Priorites, Risques } from "./Conseils";
import { Activer, Demande, Fil } from "./Echanges";

export const metadata: Metadata = { title: "Sensei Kaze" };
/** L'IA peut réfléchir longtemps, et l'app réessaie une fois. */
export const maxDuration = 90;

export default async function Assistant({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams, un = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const [d, ia, liste, fil] = await Promise.all([donneesAssistant(), etatIA(), conversations(), un(q.c) ? echanges(un(q.c)!) : []]);
  const c = fil.length ? un(q.c) : undefined, tache = d.taches.find((t) => t.id === un(q.tache) && t.modifiable), quoi: Duree = un(q.bilan) === "mois" ? "mois" : "semaine";
  const ouverte = ia.branchee && ia.accord && ia.ouvert && ia.reste > 0;
  return (
    <div className="large flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3"><h1>Sensei Kaze</h1>{ia.branchee && !c && !tache && <a className="btn-texte px-0 lg:hidden" href="#demander">Poser une question</a>}</div>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1.25fr_1fr] lg:items-start lg:gap-6">
        <div id="demander" className="flex min-w-0 scroll-mt-4 flex-col gap-4 lg:order-1">
          {fil.length > 0 && <><Link className="btn-texte self-start px-0" href="/assistant">Nouvelle conversation</Link><Fil liste={fil} /></>}
          {!ia.branchee ? <section className="carte flex flex-col gap-2"><h2>Poser une question</h2><p>L'IA n'est pas encore disponible. Les conseils de cette page sont calculés par le site et marchent déjà.</p></section>
            : !ia.accord ? <Accord />
            : <section className="carte flex flex-col gap-3">{!c && <><h2>Demande conseil</h2><MotDuSensei>Je lis tes projets, tes tâches et tes missions. Je propose, et c'est toi qui décides.</MotDuSensei></>}
              {ouverte ? <Demande key={`${c}-${fil.at(-1)?.id}-${tache?.id}`} conversation={c} tache={tache?.id} reste={ia.reste} depart={tache ? `Découpe la tâche « ${tache.titre} » en petites étapes` : undefined} />
                : <p className="font-semibold">{ia.ouvert ? "Tu as utilisé toutes tes demandes de ce mois-ci. Elles reviennent le 1er du mois." : "L'IA est en pause jusqu'au mois prochain."} Les conseils calculés par le site marchent toujours.</p>}</section>}
          {liste.length > 0 && <section className="carte flex flex-col gap-2"><h2>Mes conversations</h2>
            <ul className="divide-y divide-trait">{liste.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-x-3"><Link href={`/assistant?c=${x.id}`} aria-current={x.id === c ? "true" : undefined} className={`min-w-0 flex-1 basis-48 py-3 wrap-anywhere ${x.id === c ? "font-bold" : ""}`}>{x.titre}</Link><Confirmer bouton="Supprimer" question="Supprimer cette conversation pour toujours ?" action={supprimerConversation.bind(null, x.id)} /></li>)}</ul>
            <p className="text-sm text-doux">Une conversation est effacée après 90 jours sans nouveau message.</p></section>}
          {ia.accord && <div className="flex flex-col items-start"><Confirmer bouton="Désactiver l'IA" question="Désactiver l'IA et effacer toutes tes conversations avec elle ?" oui="Oui, désactiver" action={accorderIA.bind(null, false)} /></div>}
        </div>
        <div className={`flex min-w-0 flex-col gap-4 lg:order-2 ${c || tache ? "" : "order-first"}`}>
          <Priorites liste={priorites(d)} /><Risques liste={risques(d)} /><BilanCalcule b={bilanDe(d.activite, quoi, d.jour)} quoi={quoi} garder={c} />
        </div>
      </div>
    </div>
  );
}

function Accord() {
  return (
    <section className="carte flex flex-col gap-3"><h2>Parler avec Sensei Kaze</h2>
      <p>Une IA peut répondre à tes questions, préparer un planning ou découper une tâche. Elle est désactivée tant que tu ne l'actives pas.</p>
      <h3>Ce qui est envoyé à chaque demande</h3>
      <ul className="list-disc pl-5"><li>Ta question et les derniers messages de la conversation.</li><li>Les titres et les dates de tes projets, tâches, jalons, objectifs, missions et événements, y compris ceux de tes équipes.</li><li>Tes temps de travail et le nombre de choses terminées.</li></ul>
      <h3>Ce que le site n'ajoute jamais</h3>
      <p>Ton adresse e-mail, ton prénom, les commentaires, les descriptions, tes notes, tes messages au binôme et ta raison personnelle.</p>
      <p>C'est Anthropic, aux États-Unis, qui fait fonctionner cette IA. Tes données n'entraînent pas ses modèles. Elles sont effacées après 30 jours, sauf obligation légale ou abus.</p>
      <p>L'IA peut se tromper. Elle ne modifie rien sans ta confirmation.</p>
      <Activer /><Link className="btn-texte" href="/confidentialite">Lire la page Confidentialité</Link></section>
  );
}
