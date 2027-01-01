/** Les phrases de Sensei Kaze. Exigeant, chaleureux, drôle. Jamais de reproche. */
export const MESSAGES = {
  a_faire: [
    "Une mission à la fois. Même le vent souffle une feuille après l'autre.", "Le talent fait la grasse matinée. Toi, tu es là. Avantage : toi !", "Respire. Commence. Le reste suivra, parole de courant d'air !",
    "Tu n'as pas besoin d'être en forme. Tu as besoin de commencer.", "Cinq minutes. Dis juste ça à ton cerveau. Il se laisse avoir à chaque fois.", "Le plus dur, c'est la première minute. Après, c'est moi qui pousse.",
    "Aujourd'hui, vise le travail fait. Le travail parfait attendra son tour.", "Range ton téléphone après avoir lu ceci. Enfin, après avoir lancé la mission !", "Personne ne te regarde. Sauf moi. Et je suis déjà fan.",
    "On ne déplace pas la montagne. On déplace un caillou. Voici le tien.", "Ta mission est prête. Elle a même mis sa plus belle ceinture.", "Un petit pas compte. Un petit pas chaque semaine compte double.",
  ],
  lundi: ["Nouvelle semaine, tatami tout propre. Qui fait la première trace ?", "Lundi ! Le jour où le vent se lève. Fais pareil.", "La semaine commence. Elle ne sait pas encore à qui elle a affaire."],
  milieu: [
    "Belle première manche ! La suivante t'attend.", "L'élan est là. C'est le meilleur moment pour enchaîner.", "Déjà une mission de moins ! Je sens le vent tourner.",
    "Bois une gorgée d'eau, étire-toi, puis on y retourne.", "La moitié du chemin sent toujours meilleur que le départ.",
  ],
  fini: [
    "Fini ! Même le tatami a applaudi. Enfin, je crois.", "Tout est fait ! Je tourbillonne de fierté. Littéralement.", "Journée gagnée. Tu peux poser la cape. Ah, tu n'as pas de cape ? Bizarre.",
    "Ce que tu as fait aujourd'hui, personne ne peut te le reprendre.", "Mission accomplie. Demain, on recommence, un peu plus fort.", "Voilà comment on bat le talent : un jour comme celui-ci, puis un autre.",
    "Bravo ! Maintenant, file te reposer. C'est un ordre de maître.",
  ],
  repos: [
    "Jour de repos. Oui, c'est aussi de l'entraînement. Sieste au dojo !", "Aujourd'hui, on recharge. Même moi, je me pose. Parfois.", "Rien de prévu. Le muscle pousse au repos, le savoir aussi.",
    "Profite ! Un arc toujours tendu finit par casser. Et ça fait un bruit affreux.", "Repos ! Le vent aussi a ses jours calmes.",
  ],
  retour: [
    "Te revoilà ! On reprend en douceur, et le vent tourne.", "Une pause n'efface rien. On repart d'ici, ensemble.", "Le dojo a gardé ta place. Et ton thé. Il est froid, désolé.",
    "Revenir demande du courage. Tu viens de réussir le plus dur.", "On ne compte pas les jours passés. On compte celui-ci.", "La porte était ouverte. Elle l'est toujours. Entre !",
  ],
  rappel: [
    "C'est ton heure ! Le vent se lève, et toi aussi.", "Ta mission t'attend. Elle ne mord pas, j'ai vérifié.", "Un petit moment pour ton objectif ? Le tatami est chaud.",
    "Kaze à l'appareil ! Ta séance du jour est prête.", "Quelques minutes maintenant, et la journée est gagnée.", "Le talent n'a pas mis de réveil. Toi, si !",
    "On y va ? Je compte jusqu'à trois. Deux et demi…", "Ton rendez-vous avec toi-même commence maintenant.",
  ],
  // Envoyés à quelqu'un qui n'est pas encore revenu : aucun reproche, aucun compte de jours.
  rappel_retour: [
    "Une pause n'abîme rien. Ta place est gardée.", "Le vent repart toujours d'un petit souffle.", "Pas besoin de tout rattraper. Juste de pousser la porte.",
    "Je garde le tatami au chaud. Viens quand tu veux.", "Une petite séance, et tu décides ensuite.",
  ],
  bilan_fort: ["Quelle semaine ! J'en ai la mèche toute décoiffée.", "Du travail solide. Le talent demande ton autographe.", "Tu as tenu ton cap. Voilà comment on devient fort."],
  bilan_doux: ["Une semaine calme reste une semaine. La prochaine est toute neuve.", "Le vent souffle moins fort, puis il revient. On repart doucement.", "Regarde ce qui t'a gêné, change une seule chose, et on avance."],
};

export type Contexte = keyof typeof MESSAGES;

/** Même message toute la journée ; la raison personnelle revient de temps en temps. */
export function motDuSensei(contexte: Contexte, graine: number, raison?: string | null) {
  if (raison && (contexte === "a_faire" || contexte === "retour") && graine % 4 === 0) return `Souviens-toi pourquoi tu es là : «\u00a0${raison}\u00a0»`;
  const liste = MESSAGES[contexte];
  return liste[Math.abs(graine) % liste.length];
}
