import type { Jour } from "../dates";
import { diviserBloc, type MissionPlan } from "./programme";

const ranger = (l: MissionPlan[]) => [...l].sort((a, b) => a.date.localeCompare(b.date));

export function modifier(l: MissionPlan[], cle: string, m: Partial<Pick<MissionPlan, "titre" | "minutes" | "date">>) {
  // Une durée confirmée par la personne n'est plus une estimation.
  return ranger(l.map((x) => (x.cle === cle ? { ...x, ...m, estimee: m.minutes === undefined ? x.estimee : false } : x)));
}
export const supprimer = (l: MissionPlan[], cle: string) => l.filter((x) => x.cle !== cle);

/** Coupe en deux. La seconde moitié reste le même jour : la personne la déplace si elle veut. */
export function diviser(l: MissionPlan[], cle: string) {
  return l.flatMap((x) => (x.cle === cle && x.minutes >= 2 ? diviserBloc(x, Math.ceil(x.minutes / 2)).map((p, i) => ({
    ...p, cle: `${x.cle}.${i}`,
    // « partie 1/3 » devient « partie 1/3 A » et « partie 1/3 B », plutôt que « partie 1/3, partie 1/2 ».
    titre: /, partie \d+\/\d+( [AB])*$/.test(x.titre) ? `${x.titre} ${"AB"[i]}` : p.titre,
  })) : [x]));
}

/** Mission qui suit, avec laquelle on peut fusionner. */
export function suivante(l: MissionPlan[], cle: string) {
  const i = l.findIndex((x) => x.cle === cle), s = l[i + 1];
  return s && s.type === l[i].type && l[i].minutes + s.minutes <= 600 && l[i].titre.length + s.titre.length < 490 ? s : null;
}
export function fusionner(l: MissionPlan[], cle: string) {
  const s = suivante(l, cle);
  if (!s) return l;
  return l.filter((x) => x !== s).map((x) => {
    if (x.cle !== cle) return x;
    // Recoller les deux moitiés d'une même mission redonne son titre d'origine.
    const [a, b] = [x.titre, s.titre].map((t) => t.match(/^(.*), partie (\d+)\/(\d+)$/s));
    const moities = a && b && a[1] === b[1] && a[3] === "2" && b[3] === "2" && a[2] === "1" && b[2] === "2";
    const lettres = x.titre.endsWith(" A") && s.titre === `${x.titre.slice(0, -1)}B`;
    return { ...x, titre: moities ? a[1] : lettres ? x.titre.slice(0, -2) : `${x.titre} + ${s.titre}`, minutes: x.minutes + s.minutes, estimee: x.estimee || s.estimee };
  });
}
export const totalDuJour = (l: MissionPlan[], date: Jour) => l.reduce((s, m) => (m.date === date ? s + m.minutes : s), 0);
