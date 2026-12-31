import type { Metadata } from "next";
import Link from "next/link";
import { PagePublique } from "@/components/PagePublique";

export const metadata: Metadata = { title: "Conditions d'utilisation", description: "Les règles simples pour utiliser Mon Dojo." };

export default function Conditions() {
  const responsable = process.env.RESPONSABLE, pays = process.env.PAYS;
  const parties: [string, React.ReactNode[]][] = [
    ["Le service", [
      "Mon Dojo aide à suivre des objectifs, des projets et des tâches, en privé ou en équipe.", ...(responsable ? [<>Le responsable du site est {responsable}{pays && <> ({pays})</>}.</>] : []),
      "Le site peut évoluer ou s'arrêter quelques instants pour une réparation. Il est proposé sans garantie qu'il marche à chaque moment."]],
    ["Ton compte", ["Donne une adresse e-mail qui t'appartient et garde ton mot de passe pour toi.", "Tu peux supprimer ton compte à tout moment depuis ton profil."]],
    ["Ce qui n'est pas permis", ["Insulter, menacer ou harceler une autre personne.", "Publier un contenu interdit par la loi, ou les données d'une autre personne sans son accord.", "Essayer d'entrer dans le compte ou l'équipe d'une autre personne, ou de gêner le fonctionnement du site.",
      "Un compte qui ne respecte pas ces règles peut être suspendu. La raison est alors affichée, et la personne peut toujours télécharger ses données ou supprimer son compte."]],
    ["Tes contenus", ["Ce que tu écris reste à toi. Le site l'utilise seulement pour te rendre le service.", "Ce que tu mets dans une équipe est visible par ses membres, et y reste si tu la quittes.", "Garde une copie de ce qui est important : tu peux télécharger tes données depuis ton profil."]],
    ["Offres payantes", ["Les prix et les limites sont sur la page Tarifs. Le prix de ta demande est affiché avant l'envoi.", "Une demande ne t'engage à rien. L'offre commence quand elle est activée, et sa date de fin est affichée dans « Mon offre ».",
      "Rien ne se renouvelle et rien n'est débité tout seul. À la fin, tu reviens à l'offre gratuite sans perdre tes données."]],
    ["Conseils et IA", ["Les conseils, les plannings et les réponses de l'IA sont une aide. Ils peuvent contenir des erreurs : vérifie avant de décider.", "Ils ne remplacent pas un avis médical, juridique ou financier."]],
    ["Changements", ["Ces conditions peuvent changer. La date en haut de la page est alors mise à jour.", ...(pays ? [`La loi applicable est celle du pays suivant : ${pays}.`] : [])]],
  ];
  return (
    <PagePublique titre="Conditions d'utilisation" intro="Mises à jour le 31 décembre 2026.">
      {parties.map(([nom, points]) => <section key={nom} className="carte flex flex-col gap-2"><h2>{nom}</h2><ul className="flex list-disc flex-col gap-2 pl-5">{points.map((p, i) => <li key={i}>{p}</li>)}</ul></section>)}
      <p>Ce que l'app garde et qui le voit est expliqué dans <Link className="font-semibold underline" href="/confidentialite">Confidentialité</Link>.</p>
    </PagePublique>
  );
}
