import { getDocumentProxy } from "unpdf";
import { plat } from "@/domain/analyse/lecture";
import { trouverEntete } from "@/domain/analyse/tableau";
import type { Bloc } from "@/domain/analyse/types";
import { FichierRefuse, ILLISIBLE, PROTEGE, SCANNE } from "./verifier";

const MAX_PAGES = 300, DELAI = 25_000;
type Segment = { x: number; fin: number; texte: string };
type Morceau = Segment & { y: number; taille: number };
/** `segments` : blocs bien séparés. `cases` : découpage plus fin, pour les tableaux aux colonnes serrées. */
type Ligne = { page: number; y: number; taille: number; morceaux: Morceau[]; segments: Segment[]; cases: Segment[]; texte: string };

const PUCE = /^([-–—•*▪◦●○‣·➢✓☐□\ue000-\uf8ff]|o(?=\s)|(\d{1,3}|[a-zA-Z])[.)](?=\s))/;
const mediane = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)] ?? 0;

export async function lirePdf(o: Buffer): Promise<{ blocs: Bloc[]; avertissements: string[] }> {
  const debut = Date.now(), lignes: Ligne[] = [];
  let sansTexte = 0, pages = 0;
  try {
    const pdf = await getDocumentProxy(new Uint8Array(o), { disableFontFace: true, verbosity: 0 });
    try {
      pages = pdf.numPages;
      if (pages > MAX_PAGES) throw new FichierRefuse(`Ce PDF a ${pages} pages. La limite est de ${MAX_PAGES} : garde seulement les pages de ton programme, ou colle le texte.`);
      for (let p = 1; p <= pages; p++) {
        if (Date.now() - debut > DELAI) throw new FichierRefuse("Ce PDF est trop long à lire. Garde seulement les pages utiles, ou colle le texte de ton programme.");
        const page = await pdf.getPage(p);
        const { items } = await page.getTextContent();
        const trouvees = enLignes(items as { str: string; transform: number[]; width: number }[], p);
        if (trouvees.reduce((s, l) => s + l.texte.length, 0) < 10) sansTexte++;
        lignes.push(...trouvees);
        page.cleanup();
      }
    } finally { await pdf.loadingTask.destroy(); }
  } catch (e) {
    if (e instanceof FichierRefuse) throw e;
    throw new FichierRefuse((e as Error)?.name === "PasswordException" ? PROTEGE : ILLISIBLE);
  }
  if (sansTexte === pages) throw new FichierRefuse(SCANNE);
  return {
    blocs: enBlocs(sansReperes(lignes, pages)),
    avertissements: sansTexte ? [`Pages sans texte lisible : ${sansTexte} sur ${pages}. Ce sont peut-être des images. Vérifie qu'il ne manque rien.`] : [],
  };
}

/** Regroupe les morceaux voisins ; un écart de plus de `seuil` fois la taille du texte sépare deux blocs. */
function enSegments(g: Morceau[], seuil: number): Segment[] {
  const segments: Segment[] = [];
  for (const m of [...g].sort((a, b) => a.x - b.x)) {
    const s = segments.at(-1), ecart = s ? m.x - s.fin : Infinity, puce = s && PUCE.test(s.texte) && s.texte.trim().length <= 3;
    if (s && (ecart < seuil * m.taille || (puce && ecart < 4 * m.taille))) {
      s.texte += (ecart > 0.12 * m.taille && !/\s$/.test(s.texte) && !/^\s/.test(m.texte) ? " " : "") + m.texte; s.fin = m.fin;
    } else segments.push({ x: m.x, fin: m.fin, texte: m.texte });
  }
  for (const s of segments) s.texte = s.texte.replace(/\.{4,}|…{2,}/g, " ").replace(/\s+/g, " ").trim();
  return segments.filter((s) => s.texte);
}
const enteteDe = (l: Ligne) => (l.cases.length > 1 ? trouverEntete([l.cases.map((s) => s.texte)]) : null);

/** Un PDF ne contient que des morceaux de texte placés sur la page : on reconstitue les lignes. */
function enLignes(items: { str: string; transform: number[]; width: number }[], page: number): Ligne[] {
  const morceaux = items.filter((i) => i.str?.trim() && Math.abs(i.transform[1]) <= Math.abs(i.transform[0]))
    .map((i) => ({ texte: i.str, x: i.transform[4], y: i.transform[5], fin: i.transform[4] + i.width, taille: Math.hypot(i.transform[2], i.transform[3]) || 10 }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const groupes: (typeof morceaux)[] = [];
  for (const m of morceaux) {
    const g = groupes.at(-1);
    if (g && Math.abs(g[0].y - m.y) < 0.4 * Math.max(g[0].taille, m.taille)) g.push(m); else groupes.push([m]);
  }
  return groupes.map((g) => {
    const segments = enSegments(g, 1);
    return { page, y: g[0].y, taille: Math.max(...g.map((m) => m.taille)), morceaux: g, segments, cases: enSegments(g, 0.45), texte: segments.map((s) => s.texte).join(" ") };
  }).filter((l) => l.texte);
}

/** Retire numéros de page et en-têtes répétés sur la plupart des pages. */
function sansReperes(lignes: Ligne[], pages: number) {
  const cle = (l: Ligne) => `${Math.round(l.y / 4)}|${l.texte.replace(/\d+/g, "#")}`, vues = new Map<string, Set<number>>();
  for (const l of lignes) vues.set(cle(l), (vues.get(cle(l)) ?? new Set()).add(l.page));
  const bords = new Map<number, [number, number]>();
  for (const l of lignes) { const b = bords.get(l.page) ?? [l.y, l.y]; bords.set(l.page, [Math.min(b[0], l.y), Math.max(b[1], l.y)]); }
  return lignes.filter((l) => {
    const [bas, haut] = bords.get(l.page)!, auBord = l.y <= bas + 1 || l.y >= haut - 1;
    if (auBord && /^(page )?\d{1,3}( ?(\/|sur|de) ?\d{1,3})?$/.test(plat(l.texte)) && (pages > 1 || /page|\//i.test(l.texte))) return false;
    return !(auBord && pages >= 3 && vues.get(cle(l))!.size > pages / 2 && !enteteDe(l));
  });
}

function enBlocs(lignes: Ligne[]): Bloc[] {
  const corps = mediane(lignes.flatMap((l) => Array<number>(Math.ceil(l.texte.length / 10)).fill(l.taille)));
  const grandes = [...new Set(lignes.filter((l) => l.taille >= corps * 1.15).map((l) => Math.round(l.taille)))].sort((a, b) => b - a);
  const gauche = Math.min(...lignes.map((l) => l.segments[0].x)), droite = Math.max(...lignes.map((l) => l.segments.at(-1)!.fin));
  const blocs: Bloc[] = [];
  let precedente: Ligne | null = null;
  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i];
    const entete = enteteDe(l);
    if (entete && lignes[i + 1]) {
      const fin = finTableau(lignes, i, corps);
      if (fin > i + 1) { blocs.push(tableau(lignes.slice(i, fin), entete.genre === "colonnes" ? entete.fixes : [])); i = fin - 1; precedente = null; continue; }
    }
    const titre = grandes.indexOf(Math.round(l.taille)) + 1, dernier = blocs.at(-1);
    const memeTitre = titre > 0 && precedente && Math.round(precedente.taille) === Math.round(l.taille);
    const suite = precedente && dernier?.type === "ligne" && precedente.page === l.page && precedente.y - l.y < 1.8 * l.taille && !PUCE.test(l.texte)
      && precedente.segments.at(-1)!.fin > gauche + 0.8 * (droite - gauche) && (/^\p{Ll}/u.test(l.texte) || memeTitre);
    if (suite) dernier.texte = /\p{L}-$/u.test(dernier.texte) ? dernier.texte.slice(0, -1) + l.texte : `${dernier.texte} ${l.texte}`;
    else {
      const retrait = Math.min(12, Math.max(0, Math.round((l.segments[0].x - gauche) / corps)));
      blocs.push({ type: "ligne", texte: (titre ? `${"#".repeat(Math.min(6, titre))} ` : " ".repeat(retrait)) + l.texte });
    }
    precedente = l;
  }
  return blocs;
}

/** Le tableau s'arrête à un titre ou à une phrase qui traverse les colonnes. */
function finTableau(lignes: Ligne[], i: number, corps: number) {
  const seconde = lignes[i].cases[1].x;
  let j = i + 1, gauche = lignes[i].cases[0].x;
  while (j < lignes.length) {
    const l = lignes[j], c = l.cases, suivante = lignes[j + 1];
    gauche = Math.min(gauche, c[0].x);
    if (c.length === 1 && c[0].x < seconde - corps && l.taille >= corps * 1.15) break;
    if (l.segments.length === 1 && c.length === 1 && c[0].x < gauche + corps / 2 && c[0].fin > seconde + 2 * corps) break;
    // « Semaine 2 » seul, juste au-dessus d'un nouvel en-tête : un autre tableau commence.
    if (c.length === 1 && suivante?.page === l.page && enteteDe(suivante)) break;
    j++;
  }
  return j;
}

/** Place la limite entre deux colonnes dans l'espace que le moins de mots traversent. */
function limites(titres: Segment[], lignes: Ligne[]) {
  const mots = lignes.flatMap((l) => l.morceaux), corps = lignes.slice(1).flatMap((l) => l.morceaux);
  const present = (de: number, a: number) => corps.some((m) => (m.x + m.fin) / 2 > de && (m.x + m.fin) / 2 < a);
  let precedente = -Infinity;
  return titres.slice(1).map((droite, k) => {
    const gauche = titres[k].fin;
    let mieux = { croise: Infinity, large: 0, x: (gauche + droite.x) / 2 }, debut = gauche, avant = -1;
    const noter = (x: number, traverse: number) => {
      // À égalité, on évite une limite qui laisserait une colonne vide.
      const milieu = (debut + x) / 2, croise = traverse + (present(precedente, milieu) && present(milieu, droite.fin) ? 0 : 0.5);
      if (croise < mieux.croise || (croise === mieux.croise && x - debut > mieux.large)) mieux = { croise, large: x - debut, x: (debut + x) / 2 };
    };
    for (let x = gauche; x <= droite.x; x++) {
      const croise = mots.filter((m) => m.x < x && m.fin - 0.5 > x).length;
      if (croise !== avant) { if (avant >= 0) noter(x, avant); debut = x; avant = croise; }
    }
    noter(droite.x, avant);
    return (precedente = mieux.x);
  });
}

function tableau(lignes: Ligne[], fixes: number[]): Bloc {
  const titres = lignes[0].cases, bornes = limites(titres, lignes);
  const ranger = (l: Ligne) => {
    const c = titres.map(() => [] as Morceau[]);
    for (const m of l.morceaux) c[bornes.filter((b) => b < (m.x + m.fin) / 2).length].push(m);
    return c.map((g) => (g.length ? enSegments(g, Infinity).map((s) => s.texte).join(" ") : ""));
  };
  const corps = lignes.slice(1).filter((l) => l.texte !== lignes[0].texte); // en-tête répété à chaque page
  const ecarts = corps.slice(1).map((l, i) => (l.page === corps[i].page ? corps[i].y - l.y : Infinity)), finis = ecarts.filter(Number.isFinite);
  const min = Math.min(...finis), max = Math.max(...finis), seuil = max > 1.25 * min ? (min + max) / 2 : 0;
  const rangs: string[][] = [titres.map((s) => s.texte)];
  corps.forEach((l, i) => {
    const c = ranger(l), e = i ? ecarts[i - 1] : Infinity, r = rangs.at(-1)!;
    // Texte trop long pour sa colonne : la ligne suivante complète la même case (« 45 » puis « min » compris).
    const nouveau = fixes.some((k) => c[k] && r[k] && !/^(min|mn|h|heures?)\b/i.test(c[k]));
    if (e < seuil && e < 1.6 * l.taille && !nouveau) c.forEach((t, k) => { if (t) r[k] = r[k] ? `${r[k]} ${t}` : t; });
    else rangs.push(c);
  });
  return { type: "tableau", lignes: rangs };
}
