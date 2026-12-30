/** Les messages de l'étape a. La collection complète arrive à l'étape f. */
const MESSAGES = {
  debut: ["Le premier pas est petit. Ton futur toi, lui, est déjà en train d'applaudir.", "Bienvenue au dojo ! Ici, on n'attend pas d'être prêt. On commence."],
  a_faire: ["Une mission à la fois. Même le vent souffle une feuille après l'autre.", "Le talent fait la grasse matinée. Toi, tu es là. Avantage : toi !", "Respire. Commence. Le reste suivra, parole de courant d'air !"],
  fini: ["Fini ! Même le tatami a applaudi. Enfin, je crois.", "Tout est fait ! Je tourbillonne de fierté. Littéralement."],
  repos: ["Jour de repos. Oui, c'est aussi de l'entraînement. Sieste au dojo !", "Aujourd'hui, on recharge. Même moi, je me pose. Parfois."],
  retour: ["Te revoilà ! On reprend en douceur, et le vent tourne.", "Une pause n'efface rien. On repart d'ici, ensemble."],
} as const;

export type Contexte = keyof typeof MESSAGES;

/** Même message toute la journée ; la raison personnelle revient de temps en temps. */
export function motDuSensei(contexte: Contexte, graine: number, raison?: string | null) {
  if (raison && contexte === "a_faire" && graine % 4 === 0) return `Souviens-toi pourquoi tu es là : « ${raison} »`;
  const liste = MESSAGES[contexte];
  return liste[Math.abs(graine) % liste.length];
}
