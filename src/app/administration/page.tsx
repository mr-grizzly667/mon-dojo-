import Link from "next/link";
import { fcfa, total } from "@/domain/offre";
import { admin, resumeAdmin } from "@/server/lecture-administration";
import { offres } from "@/server/lecture-offre";
import { refuserDemande } from "@/server/administration";
import { Confirmer } from "../(dojo)/projets/Actions";
import { dollars, LignePersonne, quand } from "./Commun";

export default async function Resume() {
  const { profil } = await admin(), [r, liste] = await Promise.all([resumeAdmin(), offres()]);
  const mois = (m: string) => new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));
  const chiffres: [string, number, string][] = [["Comptes", r.comptes, `Nouveaux en 30 jours : ${r.nouveaux}`], ["Personnes actives", r.actifs30, `En 30 jours. En 7 jours : ${r.actifs7}`], ["Équipes", r.equipes, `Projets en tout : ${r.projets}`], ["Signalements ouverts", r.signalements, `Comptes suspendus : ${r.suspendus}`]];
  return (
    <>
      <h1>Résumé</h1>
      <section className="carte flex flex-col gap-3"><h2>Demandes d'offre</h2>
        {r.demandes.length ? <ul className="divide-y divide-trait">{r.demandes.map((d) => { const o = liste.find((x) => x.code === d.plan)!; return (
          <li key={d.id} className="flex flex-col gap-2 py-4"><p><strong className="wrap-anywhere">{d.prenom}</strong> <span className="text-sm text-doux wrap-anywhere">{d.email} · {quand(d.cree_le, profil.fuseau)}</span></p>
            <p>{o.nom}{d.places && `, ${d.places} personnes`} : <strong>{fcfa(total(o, d.places))} par mois</strong></p>{d.message && <p className="whitespace-pre-line rounded-2xl bg-teinte px-4 py-3 wrap-anywhere">{d.message}</p>}
            <div className="flex flex-wrap gap-2"><Link className="btn-bord" href={`/administration/personnes/${d.user_id}`}>Répondre</Link><Confirmer bouton="Refuser" oui="Oui, refuser" question={`Refuser la demande de ${d.prenom} ? Une notification le lui dira.`} action={refuserDemande.bind(null, d.id)} /></div></li>); })}</ul>
          : <p className="text-doux">Aucune demande en attente.</p>}</section>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">{chiffres.map(([nom, v, detail]) => <div key={nom} className="carte flex flex-col"><dt className="order-2">{nom}<span className="block text-sm text-doux">{detail}</span></dt><dd className="text-2xl font-bold tracking-tight">{v}</dd></div>)}</dl>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="carte flex flex-col gap-3"><h2>Offres en cours</h2><dl className="divide-y divide-trait">{r.offres.map((o) => <div key={o.code} className="flex justify-between gap-4 py-2"><dt>{o.nom}</dt><dd className="font-bold tabular-nums">{o.nombre}</dd></div>)}</dl>
          <h3>Se terminent dans les 14 jours</h3>{r.finissent.length ? <ul className="divide-y divide-trait">{r.finissent.map((p) => <li key={p.id}><LignePersonne p={p} offres={liste} /></li>)}</ul> : <p className="text-doux">Aucune.</p>}</section>
        <section className="carte flex flex-col gap-3"><h2>Intelligence artificielle</h2><p className="text-sm text-doux">Plafond : {dollars(r.plafond)} par mois, pour tout le site. Coût calculé par l'app : la facture d'Anthropic fait foi.</p>
          <table className="w-full"><thead><tr className="text-left text-sm text-doux"><th className="py-2 font-semibold">Mois</th><th className="py-2 text-right font-semibold">Demandes</th><th className="py-2 text-right font-semibold">Coût</th></tr></thead>
            <tbody className="divide-y divide-trait">{r.ia.map((m) => <tr key={m.mois}><th className="py-2 text-left font-normal">{mois(m.mois)}</th><td className="py-2 text-right tabular-nums">{m.demandes}</td><td className="py-2 text-right tabular-nums">{dollars(m.cout)}</td></tr>)}</tbody></table></section>
      </div>
    </>
  );
}
