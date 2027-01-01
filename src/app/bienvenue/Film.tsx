"use client";
import { useEffect, useRef } from "react";
import { Infini } from "@/components/Infini";
import { Kaze } from "@/components/Kaze";
import { CEINTURES } from "@/domain/progression/ceintures";
import haute from "./lac.webp";
import large from "./lac-large.webp";
import porte from "./torii.webp";
import reflet from "./reflet.webp";

const borne = (x: number) => Math.min(1, Math.max(0, x));
/** 0 avant `a`, 1 après `b`. */
const entre = (p: number, a: number, b: number) => borne((p - a) / (b - a));

/** La scène du film : le défilement passe sous le torii, entre dans le dojo, ressort au soir, puis y revient à la fin. Tout est décoratif. */
export function Film() {
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scene.current!, noeuds = el.querySelectorAll<SVGElement>("[data-ceinture]");
    const [lac, torii, eau, salle, soir, nuit, etoiles, lune, pluie, lanternes, esprit, ceinture] = ["lac", "torii", "reflet", "salle", "soir", "nuit", "etoiles", "lune", "pluie", "lanternes", "esprit", "ceinture"].map((c) => el.querySelector<HTMLElement>(`.${c}`)!) as [HTMLElement, HTMLImageElement, ...HTMLElement[]];
    // Ce qui ne se voit pas n'est ni animé ni dessiné. Chaque pièce reçoit son propre style : rien d'autre n'est recalculé.
    const montrer = (x: HTMLElement, opacite: number, bouge?: string) => {
      if (x.hidden !== !opacite) x.hidden = !opacite;
      if (!opacite) return;
      const o = opacite.toFixed(3); if (x.style.opacity !== o) x.style.opacity = o;
      if (bouge) x.style.transform = bouge;
    };
    const fin = document.querySelector<HTMLElement>("[data-fin-film]")!; // la suite de la page reste dans la nuit
    const fixe = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let image = 0, longueur = 1, hauteur = 1, grand = 8, large = 1, teinte = "", L = 1, H = 1, h = 1, bas = 1, net = 1, trace = -1;
    const interieur = salle.firstElementChild as HTMLElement, sigle = interieur.firstElementChild as HTMLElement, toile = el.querySelector("canvas")!, ctx = toile.getContext("2d")!;
    const mesurer = () => {
      hauteur = innerHeight; longueur = Math.max(1, fin.offsetTop - hauteur * .8); bas = document.documentElement.scrollHeight - hauteur;
      L = el.offsetWidth; large = sigle.offsetWidth; H = el.offsetHeight; h = eau.offsetHeight / .254; // hauteur de la photo à l'écran
      // Taille à atteindre pour que les deux piliers sortent de l'écran, quelle que soit sa largeur.
      grand = Math.max(9, L / 2 / (h * .036) * 1.25);
      net = Math.min(2, devicePixelRatio); toile.width = L * net; toile.height = H * net; trace = -1;
    };
    /** Le torii est redessiné à sa taille exacte à chaque image : il n'est jamais étiré par le navigateur. */
    const dessiner = (zoom: number, opacite: number) => {
      const montre = dessinSur && opacite > 0;
      // L'image d'origine ne s'efface que si le dessin la remplace vraiment. Sinon, c'est elle qui grandit.
      torii.style.visibility = (dessinSur && zoom > 1) || !opacite ? "hidden" : "";
      if (!dessinSur) { torii.style.opacity = opacite.toFixed(3); torii.style.transform = `scale(${(zoom / (apple ? 3 : 1)).toFixed(4)})`; }
      if (toile.hidden !== !montre) toile.hidden = !montre;
      if (!montre || trace === zoom) return;
      trace = zoom; const k = zoom * h / 1000 * net;
      ctx.clearRect(0, 0, toile.width, toile.height); ctx.globalAlpha = opacite; ctx.imageSmoothingQuality = "high";
      ctx.drawImage(torii, toile.width / 2 + 9.5 * net * h / 1000 - 94 * k, toile.height / 2 - 10 * net * h / 1000 - 142 * k, 190 * k, 350 * k);
    };
    /** Le dojo, noir, avec son symbole : il apparaît d'abord dans l'ouverture du torii, puis prend tout l'écran. */
    const ouvrir = (t: number, zoom: number, sortie: number, retour: number, voile: number) => {
      const o = retour || entre(t, .24, .42) * (1 - sortie);
      if (!o) { const v = t < 1 && !fixe ? "0.004" : "0"; if (salle.style.opacity !== v) salle.style.opacity = v; return; } // invisible, mais déjà dessiné : pas d'à-coup à l'entrée
      salle.style.opacity = retour ? "1" : o.toFixed(3);
      sigle.style.opacity = (1 - .85 * voile).toFixed(3); // il laisse la place à la ceinture
      if (retour) { salle.style.clipPath = retour < 1 ? `inset(0 ${((1 - retour) * 50).toFixed(2)}%)` : "none"; interieur.style.transform = `scale(1)`; sigle.style.transform = `scale(${(1 + .8 * retour).toFixed(4)})`; return; }
      if (t >= 1) { salle.style.clipPath = "none"; interieur.style.transform = `scale(${(1 + sortie * .25).toFixed(4)})`; sigle.style.transform = "scale(1)"; return; }
      const u = h / 1000, k = zoom * u, x = L / 2 + 9.5 * u, y = H / 2 - 10 * u, pt = (a: number, b: number) => `${(x + a * k).toFixed(1)}px ${(y + b * k).toFixed(1)}px`;
      salle.style.clipPath = `polygon(${pt(-50, -81)}, ${pt(51, -81)}, ${pt(58, 74)}, ${pt(-54, 74)})`;
      const besoin = Math.max(Math.min(L / 2, 58 * k + 10 * u) / (L / 2), Math.min(H / 2, 91 * k) / (H / 2));
      const s = Math.min(1, Math.max(besoin, .45 + .55 * entre(t, .24, .9)));
      interieur.style.transform = `scale(${s.toFixed(4)})`; sigle.style.transform = `scale(${Math.min(1, 84 * k / large / s).toFixed(4)})`; // toujours entier entre les piliers
    };
    // Le torii est décodé d'avance, hors du défilement.
    // Sur iPhone, iPad et Safari, la toile peut rester vide : l'image, posée en grand, fait elle-même tout le chemin.
    const apple = /Apple/.test(navigator.vendor) && !fixe; torii.classList.toggle("proche", apple);
    let dessinSur = false, parti = false;
    const preparer = async () => {
      try {
        await torii.decode(); if (parti) return;
        // On regarde que le dessin marche avant de s'y fier.
        const essai = document.createElement("canvas"); essai.width = 190; essai.height = 350;
        const e = essai.getContext("2d")!; e.drawImage(torii, 0, 0, 190, 350);
        const [r, v, , a] = e.getImageData(70, 35, 1, 1).data;
        if (a > 200 && r > 2 * v) { dessinSur = true; torii.style.transform = torii.style.opacity = ""; trace = -1; demander(); }
      } catch { /* l'image d'origine fait tout le chemin */ }
    };
    const jouer = () => {
      image = 0;
      // `t` : on passe la porte. `p` : la journée, une fois de l'autre côté. `f` : retour au dojo, à la fin.
      const t = fixe ? 0 : borne(scrollY / (hauteur * 1.15)), p = fixe ? 0 : borne((scrollY - hauteur * .6) / longueur), f = fixe ? 0 : entre(scrollY, bas - hauteur * .75, bas - hauteur * .1), zoom = grand ** (t ** 1.25);
      dessiner(t < 1 ? zoom : 99, 1 - entre(t, .95, 1)); montrer(eau, 1 - entre(zoom, 1.02, 1.6)); // le reflet reste sur l'eau et s'efface
      ouvrir(t, zoom, entre(p, .47, .57), f, f ? 0 : entre(p, .3, .37));
      lac.style.transform = `scale(${(1 + t * .08 + p * .2).toFixed(4)})`;
      const n = entre(p, .7, .84), c = entre(p, .3, .37) * (1 - entre(p, .5, .55)), l = entre(p, .72, .82), k = entre(p, .1, .22);
      lac.style.transform = `scale(${(1 + t * .08 + p * .2).toFixed(4)})`;
      montrer(soir, entre(p, .46, .6)); montrer(nuit, n); montrer(etoiles, n); montrer(lune, n, `translateY(${((1 - n) * 22).toFixed(2)}vh)`);
      montrer(pluie, entre(p, .54, .6) * (1 - entre(p, .68, .74)) * .55); montrer(lanternes, l, `translateY(${((l - 1) * 30).toFixed(2)}%)`);
      montrer(esprit, k, `translate(${(26 * Math.cos(p * 9)).toFixed(2)}vw, ${(5 * Math.sin(p * 14)).toFixed(2)}vh) scale(${(.5 + .5 * k).toFixed(3)})`);
      montrer(ceinture, c, `translate(-50%, ${((1 - c) * 40).toFixed(1)}px) rotate(${((c - 1) * 6).toFixed(2)}deg)`);
      const couleur = CEINTURES[Math.round(entre(p, .35, .5) * 6)].couleur;
      if (couleur !== teinte) { teinte = couleur; noeuds.forEach((n) => { n.style.fill = couleur; }); }
    };
    const demander = () => { image ||= requestAnimationFrame(jouer); };
    // La page n'est mesurée que si sa taille change, jamais pendant le défilement.
    const taille = new ResizeObserver(() => { mesurer(); demander(); }); taille.observe(document.body);
    mesurer(); jouer(); if (!fixe && !apple) void preparer();
    const perdu = () => { dessinSur = false; demander(); }; toile.addEventListener("contextlost", perdu);
    addEventListener("scroll", demander, { passive: true });
    return () => { parti = true; toile.removeEventListener("contextlost", perdu); cancelAnimationFrame(image); taille.disconnect(); removeEventListener("scroll", demander); };
  }, []);

  return (
    <div ref={scene} className="film" aria-hidden="true">
      <div className="lac"><picture>
        <source media="(max-aspect-ratio: 56/100)" srcSet={haute.src} width={haute.width} height={haute.height} />
        {/* Une image simple : déjà légère, et affichée dès le premier instant. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={large.src} width={large.width} height={large.height} alt="" fetchPriority="high" decoding="async" />
      </picture></div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="reflet" src={reflet.src} width={reflet.width} height={reflet.height} alt="" />
      <div hidden className="soir" /><div hidden className="nuit" />
      <div hidden className="etoiles" />
      <div hidden className="lune" />
      <div className="salle" style={{ opacity: 0 }}><div><div><Infini /></div></div></div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="torii" src={porte.src} width={porte.width} height={porte.height} alt="" fetchPriority="high" />
      <canvas hidden />
      <div hidden className="pluie" />
      <div hidden className="lanternes">{[10, 27, 73, 88].map((x, i) => <i key={x} style={{ left: `${x}%`, top: `${10 + (i % 2) * 12}%`, animationDelay: `${-i * 1.3}s` }} />)}</div>
      <div hidden className="esprit"><Kaze className="size-full" /></div>
      <div hidden className="ceinture"><svg viewBox="0 0 600 220" stroke="#f1e4d3" strokeWidth="4" strokeLinejoin="round">
        <path data-ceinture="" d="M0 60q300 34 600 0v44q-300 34-600 0Z" /><path data-ceinture="" d="m282 96-66 112 42 10 58-104ZM318 96l66 112-42 10-58-104Z" /><rect data-ceinture="" x="258" y="56" width="84" height="66" rx="16" />
      </svg></div>
    </div>
  );
}
