import type { Metadata } from "next";
import Link from "next/link";
import { Onglets } from "@/components/Onglets";
import { dire, estJour } from "@/domain/dates";
import { joursDeLaVue, jourVoisin, VUES, type Vue } from "@/domain/productivite/calendrier";
import { calendrier } from "@/server/lecture-productivite";
import { moi } from "@/server/supabase";
import { Planning } from "./Planning";

export const metadata: Metadata = { title: "Calendrier" };

const FLECHE = "grid size-12 shrink-0 place-items-center rounded-2xl border-2 border-vent font-bold text-vent";

export default async function Calendrier({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ jour: aujourdhui }, q] = await Promise.all([moi(), searchParams]);
  const vue: Vue = typeof q.vue === "string" && Object.hasOwn(VUES, q.vue) ? (q.vue as Vue) : "semaine";
  const jour = typeof q.jour === "string" && estJour(q.jour) && q.jour >= "2000" && q.jour < "2100" ? q.jour : aujourdhui;
  const jours = joursDeLaVue(vue, jour), elements = await calendrier(jours[0], jours.at(-1)!);
  const lien = (v: Vue, j: string) => `/calendrier?vue=${v}&jour=${j}`;
  const mois = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${jour}T00:00:00Z`));
  const titre = vue === "mois" ? mois : vue === "jour" ? dire(jour) : `Du ${dire(jours[0]).replace(/^\S+ /, "")} au ${dire(jours[6]).replace(/^\S+ /, "")}`;
  const nom = { jour: "Jour", semaine: "Semaine", mois: "Mois" }[vue], e = vue === "semaine" ? "e" : "";
  return (
    <div className="large flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3"><h1>Calendrier</h1><Link className="btn" href={`/calendrier/nouveau?jour=${jour}`}>Nouvel événement</Link></header>
      <Onglets nom="Vues du calendrier" garderPlace liens={(Object.keys(VUES) as Vue[]).map((v) => ({ href: lien(v, jour), nom: VUES[v], actif: v === vue }))} />
      <div className="flex items-center justify-between gap-3">
        <Link scroll={false} className={FLECHE} aria-label={`${nom} précédent${e}`} href={lien(vue, jourVoisin(vue, jour, -1))}>←</Link>
        <div className="min-w-0 text-center"><h2 className="first-letter:uppercase">{titre}</h2>{!jours.includes(aujourdhui) && <Link scroll={false} className="btn-texte min-h-9" href={lien(vue, aujourdhui)}>Revenir à aujourd'hui</Link>}</div>
        <Link scroll={false} className={FLECHE} aria-label={`${nom} suivant${e}`} href={lien(vue, jourVoisin(vue, jour, 1))}>→</Link>
      </div>
      <Planning vue={vue} jours={jours} jour={jour} aujourdhui={aujourdhui} elements={elements} />
    </div>
  );
}
