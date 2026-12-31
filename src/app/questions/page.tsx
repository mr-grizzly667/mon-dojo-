import type { Metadata } from "next";
import Link from "next/link";
import { PagePublique } from "@/components/PagePublique";

export const metadata: Metadata = { title: "Questions fréquentes", description: "Prix, données, équipes, IA et compte : les réponses courtes aux questions sur Mon Dojo." };

const Lien = ({ href, children }: { href: string; children: React.ReactNode }) => <Link className="font-semibold underline" href={href}>{children}</Link>;

export default function Questions() {
  const ia = !!process.env.ANTHROPIC_API_KEY;
  const themes: [string, [string, React.ReactNode][]][] = [
    ["Pour commencer", [
      ["C'est gratuit ?", <>Oui, l'offre gratuite n'a pas de date de fin. Des offres plus larges existent : elles sont sur la page <Lien href="/tarifs">Tarifs</Lien>.</>],
      ["Faut-il installer une application ?", "Non. Mon Dojo marche dans le navigateur du téléphone, de la tablette et de l'ordinateur. Tu peux l'ajouter à ton écran d'accueil pour l'ouvrir comme une application."],
      ["Je n'ai pas reçu l'e-mail de confirmation.", "Attends quelques minutes et regarde dans les spams. Vérifie aussi l'adresse écrite pendant l'inscription."],
      ["Puis-je utiliser mon propre programme ?", "Oui. Importe un fichier PDF, Word, Excel ou CSV, ou colle ton texte. Tu vérifies le résultat avant de l'enregistrer."],
      ["Ça marche sans réseau ?", "En partie. Les pages du jour déjà ouvertes restent lisibles. Une mission cochée sans réseau est envoyée au retour de la connexion."],
    ]],
    ["Au quotidien", [
      ["Et si je manque un jour ?", "Un joker protège ta série une fois par semaine. Après une longue absence, l'app te propose une petite mission de 12 minutes pour reprendre."],
      ["Quelle différence entre un objectif et un projet ?", "Un objectif t'est personnel : il avance par missions, étapes et ceintures. Un projet contient des tâches et des jalons. Tu peux le garder pour toi ou le partager avec une équipe."],
      ["Comment travailler à plusieurs ?", "Crée une équipe, puis envoie un lien d'invitation. Chaque personne a un rôle : certaines gèrent l'équipe, d'autres travaillent sur les projets, d'autres peuvent seulement lire."],
      ["L'IA lit-elle mes données ?", ia ? <>Pas sans ton accord : elle est désactivée au départ. Ce qui est envoyé est expliqué dans <Lien href="/confidentialite">Confidentialité</Lien>. Elle ne modifie rien sans ta confirmation.</>
        : "Non. L'IA n'est pas encore ouverte sur ce site. Sensei Kaze donne des conseils calculés par l'app à partir de tes données, sans les envoyer ailleurs."],
    ]],
    ["Offres et compte", [
      ["Comment payer une offre ?", "Aucun paiement ne se fait sur le site. Tu envoies une demande depuis « Mon offre », puis tu reçois une réponse avec la façon de payer."],
      ["Que se passe-t-il à la fin de mon offre ?", "Tu reviens à l'offre gratuite. Rien n'est effacé : tu peux tout lire, modifier, télécharger et supprimer. Au-delà des limites, tu ne peux seulement plus ajouter."],
      ["Qui voit mes données ?", <>Toi, et les personnes avec qui tu partages. Les détails sont dans <Lien href="/confidentialite">Confidentialité</Lien>.</>],
      ["Comment récupérer ou effacer mes données ?", "Dans ton profil, tu peux télécharger tes données ou supprimer ton compte à tout moment."],
    ]],
  ];
  return (
    <PagePublique titre="Questions fréquentes" intro={<>Ta réponse n'est pas là ? Va sur la page <Lien href="/contact">Contact</Lien>.</>}>
      {themes.map(([nom, liste]) => (
        <section key={nom} className="carte flex flex-col"><h2 className="mb-1">{nom}</h2>
          {liste.map(([q, r]) => <details key={q} className="border-t border-trait py-1"><summary className="min-h-12 cursor-pointer py-3 font-semibold">{q}</summary><p className="pb-3">{r}</p></details>)}</section>))}
    </PagePublique>
  );
}
