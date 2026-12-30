/** Choisit quoi garder quand le temps manque : dans l'ordre affiché, tout ce qui tient. */
export function alleger<T extends { minutes: number }>(missions: T[], disponible: number) {
  let reste = disponible;
  const garder: T[] = [], reporter: T[] = [];
  for (const m of missions) {
    if (m.minutes <= reste) { garder.push(m); reste -= m.minutes; } else reporter.push(m);
  }
  return { garder, reporter };
}
