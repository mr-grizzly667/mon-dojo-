import { dire, duree, type Jour } from "@/domain/dates";
import { enTemps, type Periode, type Source } from "@/domain/productivite/cibles";

const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 });
/** « 12 pages », « 2 h 30 », « 3 missions » */
export function direValeur(c: { source: Source; unite: string }, v: number, seul = false) {
  if (enTemps(c.source)) return duree(v);
  const unite = c.source === "missions" ? (v > 1 ? "missions" : "mission") : c.source === "taches" ? (v > 1 ? "tâches" : "tâche") : c.unite;
  return seul || !unite ? nombre.format(v) : `${nombre.format(v)} ${unite}`;
}
export const EN_COURS: Record<Periode, string> = { jour: "Aujourd'hui", semaine: "Cette semaine", mois: "Ce mois-ci", trimestre: "Ce trimestre", annee: "Cette année" };
export function direPeriode(p: Periode, debut: Jour, fin: Jour) {
  const d = new Date(`${debut}T00:00:00Z`), f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...o }).format(d);
  return p === "jour" ? dire(debut) : p === "semaine" ? `Semaine du ${dire(debut, true)}` : p === "mois" ? f({ month: "long", year: "numeric" }) : p === "annee" ? debut.slice(0, 4) : `${f({ month: "long" })} à ${dire(fin, true).replace(/^\S+ /, "")}`;
}
