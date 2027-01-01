import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { PiedPublic } from "@/components/PagePublique";
import { Decouvrir } from "./Decouvrir";
import { Film } from "./Film";
import eleves from "./eleves.webp";
import "./film.css";

export const metadata: Metadata = { title: { absolute: "Mon Dojo : un objectif, une mission par jour" }, description: "Écris ton objectif. Mon Dojo le découpe en petites missions, et chaque étape réussie te donne une ceinture." };

/** La barre du téléphone prend la couleur du ciel. */
export const viewport: Viewport = { themeColor: "#0c2c48", viewportFit: "cover" };

const OUTILS = [
  ["Projets et tâches", "Range ton travail en tâches, en tableau Kanban et en jalons. L'avancement se calcule tout seul."],
  ["Équipes", "Partage un projet, confie une tâche, commente. Chaque personne a son rôle."],
  ["Calendrier et concentration", "Vois ta journée, ta semaine et ton mois. Lance un minuteur et garde le temps passé."],
  ["Sensei Kaze", "Il te montre tes priorités et tes retards, à partir de tes vraies données."],
] as const;

export default function Bienvenue() {
  return (
    <>
      <Film />
      <header className="fixed inset-x-0 top-3 z-10 mx-auto flex w-[calc(100%-1.5rem)] max-w-3xl items-center justify-between rounded-full border border-white/25 bg-[#0c1e28]/90 py-1.5 pr-1.5 pl-5 text-white">
        <p className="font-bold">Mon Dojo</p>
        <Link href="/connexion" className="inline-flex min-h-12 items-center rounded-full bg-white px-5 font-bold text-[#12302b]">Me connecter</Link>
      </header>
      <main>
        <section className="seuil">
          <h1><span>Un objectif.</span> <span>Une mission par jour.</span></h1>
          <div>
            <p className="max-w-md text-lg">Le travail régulier bat le talent. Mon Dojo te montre quoi faire aujourd'hui, et rien de plus.</p>
            <Decouvrir />
            <p className="text-sm font-semibold">Ou fais défiler pour passer la porte</p>
          </div>
        </section>
        <section id="decouvrir" tabIndex={-1} className="plan"><div><h2>Dis où tu veux aller</h2><p>Un examen, une langue, 10 km… Réponds à six questions, ou importe ton propre programme. Ton chemin se découpe en petites missions.</p>
          <ul>{["Revoir le chapitre 1", "Refaire 3 exercices", "Me tester sans mes notes"].map((t, i) => <li key={t} className={i ? "" : "ok"}><b>{i ? "" : "✓"}</b>{t}</li>)}</ul></div></section>
        <section className="plan"><div><h2>De la blanche à la noire</h2><p>Chaque étape réussie change la couleur de ta ceinture. Il faut prouver ce que tu sais faire : les points seuls ne suffisent pas.</p></div></section>
        <section className="plan"><div><h2>Un jour manqué ? Le vent ne gronde pas.</h2><p>Un joker protège ta série chaque semaine. Et après une longue absence, Sensei Kaze te propose 12 petites minutes pour revenir.</p></div></section>
        <section className="plan"><div><h2>À deux, la lumière porte plus loin</h2><p>Invite une personne de confiance. Vous relevez un défi chaque semaine, et tu choisis exactement ce que tu partages.</p>
          {/* Petite photo, montrée à sa vraie taille pour rester nette. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={eleves.src} width={236} height={153} alt="Des élèves assis côte à côte dans un dojo, au soleil du matin" loading="lazy" decoding="async" /></div></section>
        <section className="outils" data-fin-film=""><h2>Et tout ton travail au même endroit</h2>
          <ul>{OUTILS.map(([nom, texte]) => <li key={nom}><h3>{nom}</h3><p>{texte}</p></li>)}</ul></section>
        <section className="flex min-h-svh flex-col items-center justify-center gap-5 p-6 text-center">
          <div className="flex w-full max-w-lg flex-col items-center gap-5 rounded-[2.5rem] border border-white/25 bg-[#0c1e28]/92 p-8 text-white">
            <h2 className="text-4xl leading-tight">Ta première mission dure 10 minutes</h2>
            <p>Sans publicité. Tes données restent à toi, et tu peux tout effacer quand tu veux.</p>
            <Link className="btn w-full text-lg" href="/inscription?depuis=dojo">Entrer dans le dojo</Link>
            <Link className="inline-flex min-h-12 items-center font-semibold underline underline-offset-4" href="/connexion">J'ai déjà un compte</Link>
            <PiedPublic />
          </div>
        </section>
      </main>
    </>
  );
}
