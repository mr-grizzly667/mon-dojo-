export type Temps = { minutes: number; texte: string };

/** Une méthode de travail, jamais du contenu : l'app n'invente rien sur le programme de la personne. */
const METHODES: { mots: RegExp; temps: [string, string, string] }[] = [
  { mots: /\b(courir|course|marche|marcher|footing|echauffement|etirements?|effort|recuperation|pompes|velo|nager|natation|musculation|squats?|gainage)\b/,
    temps: ["Échauffe-toi en douceur", "Fais ta séance à ton rythme. Arrête si tu as mal", "Reviens au calme et bois de l'eau"] },
  { mots: /\b(corriger|refaire|erreurs?|rates?|ameliorer)\b/,
    temps: ["Choisis ce qui t'a posé problème", "Refais-le sans aide, puis compare", "Note l'erreur à ne plus refaire"] },
  { mots: /\b(revoir|relire|reviser|revision|fiches|memoriser)\b/,
    temps: ["Relis une première fois en entier", "Reprends ce qui n'est pas encore clair", "Note ce qu'il faudra revoir"] },
  { mots: /\b(exercices?|sujets?|problemes?|qcm|tests?|tester|entrainer|pratiquer)\b/,
    temps: ["Prépare l'exercice et range le reste", "Fais-le seul, sans regarder la réponse", "Compare et note un point à retenir"] },
  { mots: /\b(parler|expliquer|voix haute|presenter|discuter|ecouter|repeter|dialogue|conversation|audio)\b/,
    temps: ["Installe-toi au calme", "Écoute ou parle à voix haute, sans viser la perfection", "Redis l'essentiel en une phrase"] },
  { mots: /\b(lire|lecture|chapitres?|cours|resumer|article|video|regarder|apprendre)\b/,
    temps: ["Parcours les titres pour savoir où tu vas", "Avance petit bout par petit bout", "Dis l'essentiel avec tes mots, sans regarder"] },
  { mots: /\b(ecrire|rediger|texte|lister|liste|noter|fiche|resume)\b/,
    temps: ["Note tes idées en vrac", "Écris une première version, sans corriger", "Relis et garde le plus utile"] },
];
const AUTRE: [string, string, string] = ["Prépare ce qu'il te faut", "Avance sur cette seule tâche", "Note où tu t'arrêtes et la suite"];

const simple = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const borner = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));

/** « Mission 1 » ou « Séance 4 » ne disent pas quoi faire. */
export const titreVague = (titre: string) => /^(mission|seance|jour|etape|tache|lecon|semaine)?\s*(n°\s*)?\d*\s*[.:-]?$/.test(simple(titre).trim());

/** Découpe la mission en trois temps : se préparer, faire, conclure. La somme fait toujours la durée prévue. */
export function guider(titre: string, minutes: number, icone = ""): Temps[] {
  const t = simple(titre);
  // Le premier verbe du titre décide : « Écrire un texte et le corriger » est d'abord de l'écriture.
  const trouve = METHODES.map((m) => ({ m, i: t.search(m.mots) })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i)[0]?.m;
  const [avant, pendant, apres] = (icone === "🏃" ? METHODES[0] : trouve)?.temps ?? AUTRE;
  if (minutes < 5) return [{ minutes, texte: pendant }];
  const a = borner(minutes * 0.1, 1, 5), c = borner(minutes * 0.15, 1, 10);
  return [{ minutes: a, texte: avant }, { minutes: minutes - a - c, texte: pendant }, { minutes: c, texte: apres }];
}

/** Le temps en cours après `secondes` de travail. Le dernier reste affiché quand la durée est dépassée. */
export function tempsEnCours(temps: Temps[], secondes: number) {
  let fin = 0;
  for (let i = 0; i < temps.length; i++) { fin += temps[i].minutes * 60; if (secondes < fin) return i; }
  return temps.length - 1;
}
