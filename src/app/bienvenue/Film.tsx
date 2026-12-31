"use client";
import { useEffect, useRef } from "react";
import { Kaze } from "@/components/Kaze";
import { CEINTURES } from "@/domain/progression/ceintures";

const borne = (x: number) => Math.min(1, Math.max(0, x));
/** 0 avant `a`, 1 après `b`. */
const entre = (p: number, a: number, b: number) => borne((p - a) / (b - a));

/** La scène du film : le défilement fait avancer la caméra et la journée. Tout est décoratif. */
export function Film() {
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scene.current!, noeuds = el.querySelectorAll<SVGElement>("[data-ceinture]");
    const fin = document.querySelector<HTMLElement>("[data-fin-film]")!; // la suite de la page reste dans la nuit
    const fixe = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let image = 0;
    const jouer = () => {
      image = 0;
      const p = fixe ? .3 : borne(scrollY / Math.max(1, fin.offsetTop - innerHeight * .2));
      const v: Record<string, number> = {
        "--p": p, "--portes": entre(p, .02, .2), "--jour": entre(p, .14, .3), "--soir": entre(p, .46, .6), "--nuit": entre(p, .7, .84),
        "--soleil": Math.sin(borne(p / .68) * Math.PI), "--pluie": entre(p, .5, .58) * (1 - entre(p, .68, .74)),
        "--ceinture": entre(p, .3, .37) * (1 - entre(p, .5, .55)), "--lanternes": entre(p, .72, .82), "--kaze": entre(p, .1, .22),
      };
      for (const k in v) el.style.setProperty(k, v[k].toFixed(4));
      const couleur = CEINTURES[Math.round(entre(p, .35, .5) * 6)].couleur;
      noeuds.forEach((n) => { n.style.fill = couleur; });
    };
    const demander = () => { image ||= requestAnimationFrame(jouer); };
    jouer();
    addEventListener("scroll", demander, { passive: true }); addEventListener("resize", demander);
    return () => { cancelAnimationFrame(image); removeEventListener("scroll", demander); removeEventListener("resize", demander); };
  }, []);

  return (
    <div ref={scene} className="film" aria-hidden="true">
      <div className="ciel" style={{ background: "linear-gradient(#fbdcc0, #fdf0dc 45%, #cfeade)" }} />
      <div className="ciel" style={{ background: "linear-gradient(#a9dced, #dcf5ea 60%)", opacity: "var(--jour)" }} />
      <div className="ciel" style={{ background: "linear-gradient(#53677a, #b0a3a6 45%, #eac3a0)", opacity: "var(--soir)" }} />
      <div className="ciel" style={{ background: "linear-gradient(#081420, #16343c 65%, #24504d)", opacity: "var(--nuit)" }} />
      <div className="etoiles" />
      <div className="soleil" />
      <div className="lune" />
      <svg className="monts" style={{ "--avance": .12, "--pente": 5 } as React.CSSProperties} viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice"><path fill="#9ccbc0" d="M-200 600 60 420l130 90 250-250 170 170 110-80 220 200 150-110 310 210v300H-200Z" /><path fill="#eef9f4" d="m440 260 62 62-34 8-26-16-30 22-26-12Z" /></svg>
      <svg className="monts" style={{ "--avance": .3, "--pente": 11 } as React.CSSProperties} viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice"><path fill="#6fb0a2" d="M-200 650c160-80 270-120 430-70s210 40 330-30 260-80 400 0 260 60 440 20v330H-200Z" /></svg>
      <svg className="monts" style={{ "--avance": .75, "--pente": 22 } as React.CSSProperties} viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice">
        <path fill="#3f8276" d="M-200 720c220-70 380-50 560-20s320 10 460-30 300-20 580 40v190H-200Z" />
        <g fill="#b8432f"><path d="M530 480h140l-3 14H533ZM520 458q80 16 160 0l5 16q-85 14-170 0Z" /><path d="M548 474h11l-3 232h-13ZM641 474h11l5 232h-13Z" /></g>
        <path fill="#e8dcc0" d="M575 706h50l130 194H445Z" opacity=".75" />
      </svg>
      <div className="nuitee" />
      <div className="pluie" />
      <div className="lanternes">{[12, 30, 70, 88].map((x, i) => <i key={x} style={{ left: `${x}%`, top: `${10 + (i % 2) * 12}%`, animationDelay: `${-i * 1.3}s` }} />)}</div>
      <div className="esprit"><Kaze className="size-full" /></div>
      <svg className="ceinture" viewBox="0 0 600 220" stroke="#12302b" strokeWidth="5" strokeLinejoin="round">
        <path data-ceinture="" d="M0 60q300 34 600 0v44q-300 34-600 0Z" /><path data-ceinture="" d="m282 96-66 112 42 10 58-104ZM318 96l66 112-42 10-58-104Z" /><rect data-ceinture="" x="258" y="56" width="84" height="66" rx="16" />
      </svg>
      {["gauche", "droite"].map((c) => <div key={c} className={`porte ${c}`} />)}
    </div>
  );
}
