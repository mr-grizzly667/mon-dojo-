import type { Metadata } from "next";
import Link from "next/link";
import { PiedPublic } from "@/components/PagePublique";

export const metadata: Metadata = { title: "Confidentialité" };

export default function Confidentialite() {
  const contact = process.env.CONTACT_EMAIL;
  return (
    <main className="mx-auto flex max-w-lg flex-col gap-5 p-5 pb-12 [&_section]:rounded-3xl [&_section]:border [&_section]:border-trait [&_section]:bg-carte [&_section]:p-5 [&_ul]:list-disc [&_ul]:pl-5 [&_section]:flex [&_section]:flex-col [&_section]:gap-2">
      <header><h1>Tes données et toi</h1><p className="text-doux">Mis à jour le 31 décembre 2026.</p></header>
      <p>Mon Dojo garde seulement ce qui sert à suivre tes objectifs. Aucune publicité, aucune revente, aucun outil qui te suit sur d'autres sites.</p>
      <section><h2>Ce que l'app garde</h2><ul>
        <li>Ton prénom ou surnom, ton adresse e-mail et ton fuseau horaire.</li><li>Tes objectifs, missions, séances, notes et bilans.</li><li>Tes projets, tâches et jalons, avec leur historique récent.</li><li>Tes événements, tes cibles chiffrées et tes séances de concentration.</li>
        <li>Le texte des programmes que tu importes. Le fichier d'origine est effacé juste après sa lecture.</li><li>Tes messages avec ton binôme.</li><li>Tes équipes, tes commentaires et tes notifications. Une notification est effacée après 60 jours.</li>
        <li>Un journal des opérations sensibles : changement de mot de passe, téléchargement de tes données, signalement, projet déplacé ou supprimé, gestion des équipes, activation de l'IA et propositions acceptées. Ni contenu, ni adresse IP. Il est effacé après un an.</li>
        <li>Si tu actives l'IA : tes conversations avec Sensei Kaze, effacées après 90 jours sans nouveau message, et le nombre de tes demandes.</li>
        <li>Ton offre, son dernier jour et tes demandes d'offre avec leur message. L'app ne reçoit aucune donnée de paiement.</li>
        <li>L'adresse technique des appareils où tu actives les rappels.</li></ul></section>
      <section><h2>Qui voit quoi</h2><ul>
        <li>Tes données sont à toi. Une autre personne n'y a pas accès, sauf ce que tu mets dans une équipe ou partages avec ton binôme.</li><li>Les membres d'une équipe voient ton prénom, ton rôle et tout ce qui est dans les projets et les événements de l'équipe : tâches, commentaires, auteur des actions. Ils ne voient ni ton adresse e-mail, ni tes objectifs.</li><li>Les responsables d'une équipe voient aussi le journal de sa gestion.</li><li>Ton binôme voit seulement les objectifs que tu coches : nom, étapes, temps et avancement.</li>
        <li>Si tu permets la copie d'un programme, il voit aussi ses missions, ses critères et le résultat attendu.</li><li>Ta raison, tes notes et tes bilans ne sont jamais montrés à ton binôme.</li>
        <li>Un signalement envoie ton texte et vos 30 derniers messages au responsable de l'app.</li><li>L'administration de l'app montre ton prénom, ton adresse e-mail, ta date d'inscription, ton offre, tes demandes d'offre, le nom et le nombre de membres des équipes, et combien d'objectifs, de projets et de demandes à l'IA tu as. Elle ne montre ni tes titres, ni tes notes, ni tes conversations.</li><li>Elle est protégée par un code sur téléphone, et chaque changement y est noté.</li>
        <li>Un compte qui nuit aux autres peut être suspendu. Tu vois alors la raison, et tu peux toujours télécharger tes données ou supprimer ton compte.</li><li>Pour maintenir l'app, son responsable peut aussi accéder à la base elle-même. C'est réservé aux cas nécessaires.</li></ul></section>
      <section><h2>Les services utilisés</h2><ul>
        <li>Supabase garde les données et gère les comptes.</li><li>Vercel fait fonctionner le site et garde un journal technique limité dans le temps.</li>
        <li>Google, Mozilla, Apple ou Microsoft transmettent les rappels à ton appareil. Leur contenu est chiffré.</li></ul></section>
      <section><h2>L'intelligence artificielle</h2><ul>
        <li>Elle est désactivée au départ. Rien ne lui est envoyé tant que tu ne l'actives pas.</li><li>À chaque demande, l'app envoie à Anthropic ta question, les derniers messages de la conversation, tes temps de travail, et les titres et dates de tes projets, tâches, jalons, objectifs, missions et événements.</li>
        <li>L'app n'ajoute jamais ton adresse e-mail, ton prénom, les commentaires, les descriptions, tes notes, tes messages ou ta raison.</li><li>Si tu es dans une équipe, les titres de ses projets, tâches et événements en font partie. Un autre membre qui active l'IA peut donc envoyer les titres que tu as écrits dans l'équipe.</li>
        <li>Anthropic n'entraîne pas ses modèles avec ces données. Elles sont effacées après 30 jours, sauf obligation légale ou abus.</li><li>Elle ne modifie rien sans ta confirmation. Tu peux la désactiver à tout moment : tes conversations sont alors effacées de l'app.</li></ul></section>
      <section><h2>Sur ton appareil</h2><p>L'app utilise des cookies pour te garder connecté et retenir ton thème. Elle garde aussi tes pages du jour pour marcher sans réseau. La déconnexion efface ces pages.</p></section>
      <section><h2>Combien de temps</h2><p>Tes données restent tant que ton compte existe. Les messages sont effacés quand le binôme se termine. Si tu quittes une équipe, ce que tu y as écrit y reste. Si tu supprimes ton compte, tes données personnelles sont effacées tout de suite. Ce que tu as mis dans une équipe avec d'autres personnes y reste, sans ton nom. Une copie de sauvegarde peut encore les contenir pendant 30 jours au plus. Un signalement et les lignes des journaux sont gardés, mais ne sont plus reliés à ton compte.</p></section>
      <section><h2>Tes droits</h2><p>Dans ton profil, tu peux corriger tes informations, télécharger tes données ou supprimer ton compte.{contact && <> Pour toute question : <a className="font-semibold underline" href={`mailto:${contact}`}>{contact}</a>.</>}</p></section>
      <Link className="btn-bord" href="/">Retour</Link>
      <PiedPublic />
    </main>
  );
}
