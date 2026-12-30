import { ajouterJours, type Jour } from "../dates";
import { jourOuvre, minutesDuJour, type Horaire } from "./horaire";

type M = { id: string; date: Jour; minutes: number };

/**
 * Repousse les missions à partir de `debut`, dans l'ordre reçu et sans dépasser le temps quotidien.
 * Une mission déjà bien placée ne bouge pas. Renvoie seulement les changements.
 * `occupe` : minutes déjà prises certains jours (missions gardées ou terminées).
 * `jours: "prevus"` déplace aussi ce qui tombe un jour de repos (après un changement de rythme).
 */
export function decaler(missions: M[], horaire: Horaire, debut: Jour, occupe: Record<Jour, number> = {}, jours: "libres" | "prevus" = "libres") {
  const pris: Record<Jour, number> = { ...occupe };
  // Une mission plus longue que la journée occupe un jour à elle seule.
  const tient = (d: Jour, min: number) => !pris[d] || pris[d] + min <= minutesDuJour(horaire, d);
  const changements: { id: string; date: Jour }[] = [];
  let curseur = debut;
  for (const m of missions) {
    let d = m.date >= curseur && (jours === "libres" || minutesDuJour(horaire, m.date)) ? m.date : jourOuvre(horaire, m.date > curseur ? m.date : curseur);
    while (!tient(d, m.minutes)) d = jourOuvre(horaire, ajouterJours(d, 1));
    pris[d] = (pris[d] ?? 0) + m.minutes;
    if (d !== m.date) changements.push({ id: m.id, date: d });
    curseur = d;
  }
  return changements;
}
