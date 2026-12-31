/** Mode Extrême : règles partagées par l'écran, et vérifiées aussi par la base (migration 0015). */
export const ABSENCE = 10, MAINTIEN = 5, DEFI_MIN = 5, DEFI_MAX = 120, DEFIS_PAR_JOUR = 2;

/** Gardé sur l'appareil. `vu` : dernier instant où l'écran était affiché. */
export type Defi = { id: string; mission: string; minutes: number; depart: number; vu: number };

export const defiPossible = (minutes: number) => minutes >= DEFI_MIN && minutes <= DEFI_MAX;
/** Partir plus de 10 secondes fait perdre le défi, même si le temps s'est terminé entre-temps. */
export const tropAbsent = (vu: number, maintenant: number) => maintenant - vu > ABSENCE * 1000;
export const resteDefi = (d: Pick<Defi, "depart" | "minutes">, maintenant: number) => Math.max(0, Math.ceil((d.depart + d.minutes * 60_000 - maintenant) / 1000));

export function lireDefi(brut: string | null): Defi | null {
  try {
    const d = JSON.parse(brut ?? "null");
    return d && typeof d.id === "string" && typeof d.mission === "string" && [d.minutes, d.depart, d.vu].every(Number.isFinite) ? d : null;
  } catch { return null; }
}
