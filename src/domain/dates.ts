/** Date locale sans heure, au format AAAA-MM-JJ. */
export type Jour = string;

export const NOMS_JOURS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"] as const;

const enDate = (j: Jour) => new Date(`${j}T00:00:00Z`);

/** Date du jour dans le fuseau de la personne. */
export function aujourdhui(fuseau: string, maintenant = new Date()): Jour {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: fuseau, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(maintenant);
  const v = (t: string) => p.find((x) => x.type === t)!.value;
  return `${v("year")}-${v("month")}-${v("day")}`;
}

export function ajouterJours(j: Jour, n: number): Jour {
  const d = enDate(j);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 1 = lundi, 7 = dimanche. */
export const jourSemaine = (j: Jour) => enDate(j).getUTCDay() || 7;

export const ecartJours = (a: Jour, b: Jour) => Math.round((+enDate(b) - +enDate(a)) / 86_400_000);

export const estJour = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(+enDate(s)) && enDate(s).toISOString().slice(0, 10) === s;

export function dire(j: Jour, avecAnnee = false): string {
  const t = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "UTC", weekday: avecAnnee ? undefined : "long", day: "numeric", month: "long",
    year: avecAnnee ? "numeric" : undefined,
  }).format(enDate(j)).replace(/^1 /, "1er ").replace(/ 1 /, " 1er ");
  return t;
}

/** 70 → « 1 h 10 », avec espaces insécables. */
export function duree(minutes: number): string {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60), r = m % 60;
  if (!h) return `${r}\u00a0min`;
  return r ? `${h}\u00a0h\u00a0${String(r).padStart(2, "0")}` : `${h}\u00a0h`;
}

/** Moment de la journée dans le fuseau de la personne : il donne sa lumière au décor. */
export function momentDuJour(fuseau: string, maintenant = new Date()): "matin" | "jour" | "soir" | "nuit" {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: fuseau, hour: "2-digit", hourCycle: "h23" }).format(maintenant));
  return h < 5 || h >= 21 ? "nuit" : h < 11 ? "matin" : h < 17 ? "jour" : "soir";
}
