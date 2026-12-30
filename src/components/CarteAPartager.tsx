"use client";
import { useEffect, useRef, useState } from "react";
import { CEINTURES } from "@/domain/progression/ceintures";

type Props = { nom: string; niveau: number; atteint: boolean; lignes: string[] };
const L = 1080, H = 1350;

/** Coupe un texte en lignes, avec « … » s'il est trop long. */
function couper(c: CanvasRenderingContext2D, texte: string, largeur: number, max: number) {
  const l: string[] = [];
  for (const mot of texte.split(/\s+/)) {
    const essai = l.length ? `${l.at(-1)} ${mot}` : mot;
    if (l.length && c.measureText(essai).width <= largeur) l[l.length - 1] = essai; else l.push(mot);
  }
  const r = l.slice(0, max);
  if (l.length > max) r[max - 1] += "…";
  return r.map((x) => { while (c.measureText(x).width > largeur) x = `${x.replace(/…$/, "").slice(0, -1)}…`; return x; });
}

function dessiner(toile: HTMLCanvasElement, { nom, niveau, atteint, lignes }: Props, avecNom: boolean) {
  const c = toile.getContext("2d")!, police = (t: number, g = 800) => `${g} ${t}px system-ui, "Segoe UI", Roboto, sans-serif`;
  c.fillStyle = "#141d35"; c.fillRect(0, 0, L, H);
  c.strokeStyle = "#33405f"; c.lineWidth = 6; c.strokeRect(40, 40, L - 80, H - 80);
  c.textAlign = "center"; c.fillStyle = "#a9baff"; c.font = police(44); c.fillText("MON DOJO", L / 2, 150);
  // La ceinture nouée
  c.fillStyle = CEINTURES[niveau].couleur; c.strokeStyle = "#eef2ff"; c.lineWidth = 8; c.lineJoin = "round";
  const forme = (p: [number, number][]) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); c.stroke(); };
  forme([[120, 330], [960, 330], [960, 430], [120, 430]]);
  forme([[500, 400], [410, 600], [490, 635], [560, 430]]);
  forme([[580, 400], [670, 600], [590, 635], [520, 430]]);
  forme([[470, 310], [610, 310], [630, 450], [450, 450]]);
  c.fillStyle = "#ffffff"; c.font = police(92); c.fillText(atteint ? "Objectif atteint !" : `Ceinture ${CEINTURES[niveau].nom}`, L / 2, 790, L - 160);
  let y = 890;
  if (avecNom) { c.font = police(54, 600); c.fillStyle = "#eef2ff"; for (const t of couper(c, nom, L - 200, 3)) { c.fillText(t, L / 2, y); y += 68; } }
  c.font = police(46, 500); c.fillStyle = "#a9b4d2"; y = Math.max(y + 20, 1010);
  for (const t of lignes) { c.fillText(t, L / 2, y, L - 160); y += 64; }
  c.font = police(38, 600); c.fillStyle = "#ffc61a"; c.fillText("Le travail régulier bat le talent.", L / 2, H - 100);
}

export function CarteAPartager(p: Props) {
  const toile = useRef<HTMLCanvasElement>(null);
  const [ouvert, setOuvert] = useState(false), [avecNom, setAvecNom] = useState(true), [info, setInfo] = useState("");
  const texte = p.lignes.join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (ouvert && toile.current) dessiner(toile.current, p, avecNom); }, [ouvert, avecNom, p.nom, p.niveau, p.atteint, texte]);
  if (!ouvert) return <button className="btn-bord" onClick={() => setOuvert(true)}>Créer une carte à partager</button>;

  const sortir = (partager: boolean) => toile.current!.toBlob(async (b) => {
    if (!b) return setInfo("L'image n'a pas pu être créée. Réessaie.");
    const f = new File([b], "mon-dojo.png", { type: "image/png" });
    if (partager && navigator.canShare?.({ files: [f] })) {
      try { await navigator.share({ files: [f] }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    const a = document.createElement("a"), url = URL.createObjectURL(b);
    a.href = url; a.download = f.name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setInfo("Image téléchargée. Tu peux l'envoyer où tu veux.");
  }, "image/png");
  return (
    <section className="carte flex flex-col gap-3">
      <canvas ref={toile} width={L} height={H} className="w-full rounded-xl" role="img" aria-label={`${p.atteint ? "Objectif atteint" : `Ceinture ${CEINTURES[p.niveau].nom}`}. ${avecNom ? `${p.nom}. ` : ""}${p.lignes.join(". ")}`} />
      <label className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" className="size-6 accent-indigo" checked={avecNom} onChange={(e) => setAvecNom(e.target.checked)} />Montrer le nom de mon objectif</label>
      <p className="text-sm text-doux">Ta raison et tes notes n'y figurent jamais. Rien n'est publié sans toi.</p>
      <button className="btn" onClick={() => sortir(true)}>Partager</button>
      <button className="btn-bord" onClick={() => sortir(false)}>Télécharger l'image</button>
      {info && <p role="status">{info}</p>}
      <button className="btn-texte" onClick={() => setOuvert(false)}>Fermer</button>
    </section>
  );
}
