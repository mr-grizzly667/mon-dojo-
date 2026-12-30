"use client";
import { useEffect, useRef } from "react";

const PETALES = [[18, 0], [52, -9], [78, -17], [96, -22]];

/** Le paysage du dojo. Dessin original : montagnes, brume et pétales. À la souris, il prend de la profondeur. */
export function Decor() {
  const ici = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    let image = 0;
    const f = (e: PointerEvent) => {
      cancelAnimationFrame(image);
      image = requestAnimationFrame(() => { ici.current?.style.setProperty("--mx", (0.5 - e.clientX / innerWidth).toFixed(3)); ici.current?.style.setProperty("--my", (0.5 - e.clientY / innerHeight).toFixed(3)); });
    };
    addEventListener("pointermove", f, { passive: true });
    return () => { cancelAnimationFrame(image); removeEventListener("pointermove", f); };
  }, []);
  const plan = (loin: number) => ({ "--loin": loin }) as React.CSSProperties;
  return (
    <div ref={ici} className="decor" aria-hidden="true">
      <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice">
        <defs><radialGradient id="halo"><stop offset="0" style={{ stopColor: "var(--astre)" }} /><stop offset="1" style={{ stopColor: "var(--astre)", stopOpacity: 0 }} /></radialGradient></defs>
        <g style={plan(8)}><circle cx="760" cy="250" r="190" fill="url(#halo)" opacity=".45" /><circle cx="760" cy="250" r="58" style={{ fill: "var(--astre)" }} /></g>
        <g style={plan(18)}><path style={{ fill: "var(--mont1)" }} d="M-60 560 150 420l90 60 210-190 130 120 90-60 190 170 130-90 330 200v300H-60Z" /></g>
        <g style={plan(34)}><path style={{ fill: "var(--mont2)" }} d="M-60 640c120-70 210-110 330-60s180 40 290-20 220-80 340 0 240 60 360 10v290H-60Z" /></g>
        <g style={plan(56)}><path style={{ fill: "var(--mont3)" }} d="M-60 730c180-60 320-40 480-10s300 10 430-30 260-20 410 30v140H-60Z" /></g>
      </svg>
      {PETALES.map(([x, d]) => <i key={x} style={{ left: `${x}%`, animationDelay: `${d}s` }} />)}
    </div>
  );
}
