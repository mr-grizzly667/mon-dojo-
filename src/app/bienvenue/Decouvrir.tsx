"use client";

/** Fait avancer la page, sans se presser, à travers le torii jusqu'à la première carte. Un geste de la personne arrête tout. */
export function Decouvrir() {
  const avancer = (e: React.MouseEvent) => {
    const section = document.getElementById("decouvrir"), carte = section?.firstElementChild as HTMLElement | null;
    if (!section || !carte) return; // le lien normal prend le relais
    e.preventDefault();
    section.focus({ preventScroll: true });
    const depart = scrollY, libre = (innerHeight - carte.offsetHeight) / 2, but = carte.offsetTop - Math.max(88, libre);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { scrollTo({ top: but, behavior: "instant" }); return; }
    const arret = new AbortController(), fini = () => arret.abort();
    for (const geste of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(geste, fini, { passive: true, signal: arret.signal });
    const debut = performance.now();
    const image = (t: number) => {
      if (arret.signal.aborted) return;
      const x = Math.min(1, Math.max(0, (t - debut) / 3200)), doux = x * x * (3 - 2 * x);
      scrollTo({ top: depart + (but - depart) * doux, behavior: "instant" });
      if (x < 1) requestAnimationFrame(image); else fini();
    };
    requestAnimationFrame(image);
  };
  return <a className="btn px-8 text-lg" href="#decouvrir" onClick={avancer}>Découvrir le dojo</a>;
}
