import "server-only";
import { decaler } from "@/domain/planification/decaler";
import { repartir } from "@/domain/planification/repartir";
import type { objectif } from "./lecture";

type Complet = NonNullable<Awaited<ReturnType<typeof objectif>>>;

/** Calcule les deux façons de rattraper un retard, sans rien enregistrer. */
export function calculerRattrapage(o: Complet, jour: string) {
  const ouvertes = o.missions.filter((m) => m.statut === "a_faire"), retard = ouvertes.filter((m) => m.date < jour);
  const occupe: Record<string, number> = {};
  for (const m of o.missions) if (m.faite_date) occupe[m.faite_date] = (occupe[m.faite_date] ?? 0) + m.minutes;
  const derniere = (dates: string[]) => dates.reduce((a, b) => (b > a ? b : a), jour);
  const fin = derniere(ouvertes.map((m) => m.date));
  const decalage = decaler(ouvertes, o.horaire, jour, occupe), nouvelles = new Map(decalage.map((c) => [c.id, c.date]));
  const repartition = repartir(retard, ouvertes.filter((m) => m.date >= jour), o.horaire, jour, fin, occupe);
  return {
    nombre: retard.length, fin, decalage, finDecalage: derniere(ouvertes.map((m) => nouvelles.get(m.id) ?? m.date)),
    repartition, finRepartition: repartition && derniere(repartition.map((c) => c.date)),
  };
}
