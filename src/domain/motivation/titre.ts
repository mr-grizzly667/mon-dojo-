const LONG = 90;
const nettoyer = (t: string) => t.replace(/[\s·,;:–—-]+$/, "").trim();

/**
 * Un titre court à afficher en grand, et le reste en détail. Rien n'est inventé ni perdu :
 * les mots viennent du programme, et `detail` garde le texte entier quand le titre est coupé.
 */
export function presenter(titre: string): { titre: string; detail: string | null } {
  if (titre.length <= LONG) return { titre, detail: null };
  // « Partie · longue explication » : la partie sert de titre.
  const i = titre.indexOf(" · "), partie = i > 0 ? nettoyer(titre.slice(0, i)) : "";
  if (partie.length > 2 && partie.length <= LONG) return { titre: partie, detail: titre.slice(i + 3).trim() };
  const phrase = /^.{12,89}?[.!?](?=\s)/.exec(titre)?.[0];
  if (phrase) return { titre: phrase.replace(/\.$/, ""), detail: titre };
  const debut = titre.slice(0, LONG - 10);
  return { titre: `${nettoyer(debut.slice(0, debut.lastIndexOf(" ") > 20 ? debut.lastIndexOf(" ") : undefined))}…`, detail: titre };
}
