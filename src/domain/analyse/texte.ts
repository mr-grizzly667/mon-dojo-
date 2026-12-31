import type { Jour } from "../dates";
import { assembler } from "./assembler";
import { court, estChapitre, estIntro, estPresentation, estRepos, lireDuree, lireJour, lireSemaine, plat, type EnTeteJour } from "./lecture";
import type { Programme, TacheLue } from "./types";

type Ligne = { texte: string; retrait: number; puce: "" | "numero" | "tiret"; diese: number };
type Provisoire = Omit<TacheLue, "id"> & { cycle: number };
type Titre = { texte: string; minutes: number | null; taches: Provisoire[] };
type Semaine = Titre & { numero: number; dansChapitre: boolean };
type Chapitre = Titre & { profondeur: number; dansSemaine: boolean; dansJour: boolean };
type SousTitre = Titre & { profondeur: number };
type OuvertureJour = Titre & { entete: EnTeteJour; groupe: number; cycle: number; dansChapitre: boolean };

function decouper(source: string): Ligne[] {
  return source.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").split("\n").flatMap((brute) => {
    const retrait = brute.match(/^\s*/)![0].replace(/\t/g, "    ").length;
    let t = brute.trim(), puce: Ligne["puce"] = "";
    const diese = /^(#{1,6})\s/.exec(t)?.[1].length ?? 0;
    t = t.replace(/^#{1,6}\s+/, "").replace(/\*\*|__/g, "");
    const tiret = /^(?:[-–—•*▪◦●○‣·➢✓☐□\ue000-\uf8ff]|o(?=\s)|\[[ xX]?\])\s*(?:\[[ xX]?\]\s*)?(?=\S)/.exec(t), num = /^(?:\d{1,3}|[a-zA-Z])[.)]\s+(?=\S)/.exec(t);
    if (tiret) { puce = "tiret"; t = t.slice(tiret[0].length); } else if (num) { puce = "numero"; t = t.slice(num[0].length); }
    return /[\p{L}\p{N}]/u.test(t) ? [{ texte: t.trim(), retrait, puce, diese }] : [];
  });
}

const RANG = { "": 0, numero: 1, tiret: 2 };
const plusProfond = (a: Ligne, b?: Ligne) => !!b && !b.diese && (b.retrait > a.retrait || (b.retrait === a.retrait && RANG[b.puce] > RANG[a.puce]));

/** Comprend un programme écrit librement : titres, semaines, jours, chapitres, listes, durées et dates. */
export function analyserTexte(source: string, aujourdhui: Jour): Programme {
  const lignes = decouper(source);
  const taches: Provisoire[] = [];
  let titre: string | null = null, groupes = 0, cycle = 0, dernierJour = 0;
  let semaine: Semaine | null = null, jour: OuvertureJour | null = null;
  let chapitre: Chapitre | null = null, sous: (Titre & { retrait: number; puce: Ligne["puce"] }) | null = null;
  const pile: SousTitre[] = []; // titres placés sous le chapitre (Titre 2, Titre 3…)

  /** Vrai si la ligne suit une explication, ou en est une, dans une partie comme « Présentation ». Une ligne courte et seule reste une tâche. */
  const dansIntro = (texte: string) => [chapitre, ...pile, sous].some((x) => !!x && estIntro(x.texte) && (texte.length >= 40 || x.taches.some((y) => y.presentation)));
  /** `presentation` : la ligne explique le programme. Elle est gardée entière, et proposée décochée. */
  function ajouter(brut: string, seul = false, presentation = false) {
    // Une ligne « Maths 1h ; Français 30 min » contient plusieurs tâches.
    for (const morceau of presentation ? [brut] : brut.split(/\s*;\s*/)) {
      const { minutes, titre: t } = presentation ? { minutes: null, titre: morceau } : lireDuree(morceau);
      if (estRepos(t) || (!t && minutes === null)) continue;
      const contexte = seul || presentation ? [] : [chapitre && court(chapitre.texte), ...pile.map((x) => court(x.texte)), sous?.texte, jour?.taches && !sous && !chapitre ? jour.texte : null].filter((x): x is string => !!x && !plat(t).includes(plat(x)));
      const nomSemaine = semaine ? `Semaine ${semaine.numero}${semaine.texte ? ` : ${semaine.texte}` : ""}` : null;
      const base = {
        titre: [...contexte, t || "Séance"].join(" · "), minutes, deduite: false,
        section: chapitre?.texte ?? (semaine ? nomSemaine : sous?.texte ?? null), semaine: semaine?.numero ?? null,
        date: jour?.entete.date ?? null, cycle: jour?.cycle ?? cycle, ...(presentation && { presentation }),
      };
      const jours = !presentation && jour?.entete.jours.length ? jour.entete.jours : [null];
      for (const [i, j] of jours.entries()) {
        const tache: Provisoire = { ...base, jourSemaine: j, groupe: jour ? jour.groupe + i : null };
        taches.push(tache);
        for (const parent of [semaine, jour, chapitre, ...pile, sous]) parent?.taches.push(tache);
      }
    }
  }
  /** Partage la durée d'un titre entre ses tâches sans durée. */
  function partager(t: Titre | null) {
    const sans = t?.taches.filter((x) => x.minutes === null && !x.presentation) ?? [];
    if (!t?.minutes || !sans.length) return;
    const reste = t.minutes - t.taches.reduce((s, x) => s + (x.minutes ?? 0), 0);
    if (reste > 0) for (const x of sans) { x.minutes = Math.max(5, Math.round(reste / sans.length)); x.deduite = true; }
  }
  const redire = (t: Titre) => (t.minutes ? `${t.texte} (${t.minutes} min)` : t.texte);
  /** Rien à faire dans cette partie, ou seulement des explications : son titre est lui-même la tâche. */
  const sansTache = (t: Titre) => t.taches.every((x) => x.presentation) && !(t.taches.length && estIntro(t.texte));
  function fermerSous() { partager(sous); sous = null; }
  function depiler(profondeur: number) {
    fermerSous();
    while (pile.length && pile.at(-1)!.profondeur >= profondeur) {
      const s = pile.pop()!;
      if (sansTache(s)) ajouter(redire(s)); // un sous-titre sans détail est lui-même une tâche
      partager(s);
    }
  }
  function fermerChapitre() {
    depiler(0);
    const c = chapitre;
    if (c && sansTache(c)) ajouter(redire(c), true); // un chapitre sans détail est lui-même une tâche
    partager(c); chapitre = null;
  }
  function fermerJour() {
    if (chapitre?.dansJour) fermerChapitre(); else fermerSous();
    if (jour && sansTache(jour) && (jour.texte || jour.minutes)) ajouter(redire(jour), true);
    partager(jour); jour = null;
  }
  function fermerSemaine() {
    fermerJour();
    if (chapitre?.dansSemaine) fermerChapitre();
    if (semaine && sansTache(semaine)) {
      if (semaine.texte) ajouter(redire(semaine), true);
      else for (const t of semaine.taches) delete t.presentation; // la semaine n'a rien d'autre : on garde son texte comme tâche
    }
    partager(semaine); semaine = null;
  }

  lignes.forEach((l, i) => {
    const suivante = lignes[i + 1], s = lireSemaine(l.texte), j = s ? null : lireJour(l.texte, aujourdhui);
    if (s) {
      fermerSemaine();
      const d = lireDuree(s.reste);
      semaine = { numero: s.numero, texte: d.titre, minutes: d.minutes, taches: [], dansChapitre: !!chapitre };
      dernierJour = 0; cycle++;
      return;
    }
    // « Lundi au samedi : 1 h par jour » dans une présentation : un rythme, pas une journée.
    if (j && !l.puce && !jour && /^(?:au?|à)\s/i.test(j.reste) && dansIntro(l.texte)) { ajouter(l.texte, false, true); return; }
    if (j) {
      fermerJour();
      const d = j.reste.includes(";") ? { minutes: null, titre: j.reste } : lireDuree(j.reste);
      if (j.jours.length) { if (j.jours[0] <= dernierJour) cycle++; dernierJour = j.jours[0]; }
      jour = { entete: j, texte: d.titre, minutes: d.minutes, taches: [], groupe: groupes, cycle, dansChapitre: !!chapitre };
      groupes += Math.max(1, j.jours.length);
      return;
    }
    const enfants = plusProfond(l, suivante), majuscules = !l.puce && /\p{Lu}{4}/u.test(l.texte) && l.texte === l.texte.toUpperCase();
    const structure = !!suivante && !!(lireSemaine(suivante.texte) || lireJour(suivante.texte, aujourdhui) || estChapitre(suivante.texte));
    if (i === 0 && !l.puce && !estChapitre(l.texte) && suivante && ((l.diese && !lignes.slice(1).some((x) => x.diese === l.diese)) || structure || /^(mon )?(programme|planning|plan|objectif|calendrier)\b/.test(plat(l.texte)))) {
      titre = lireDuree(l.texte).titre || l.texte;
      return;
    }
    if (l.diese && chapitre && l.diese > (chapitre as Chapitre).profondeur) {
      depiler(l.diese);
      const d = lireDuree(l.texte);
      pile.push({ texte: d.titre, minutes: d.minutes, taches: [], profondeur: l.diese });
      return;
    }
    if (l.diese || majuscules || (estChapitre(l.texte) && (!l.puce || enfants))) {
      // « Chapitre > Semaine > tâches » : un nouveau chapitre termine aussi la semaine.
      if ((semaine as Semaine | null)?.dansChapitre) fermerSemaine(); else if ((jour as OuvertureJour | null)?.dansChapitre) fermerJour();
      fermerChapitre();
      const d = lireDuree(l.texte);
      chapitre = { texte: d.titre, minutes: d.minutes, taches: [], profondeur: l.diese || 1, dansSemaine: !!semaine, dansJour: !!jour };
      return;
    }
    if (sous && !(l.retrait > sous.retrait || (l.retrait === sous.retrait && RANG[l.puce] > RANG[sous.puce]) || (sous.puce === "" && !enfants && l.puce))) fermerSous();
    if (!l.puce && !jour && estPresentation(l.texte, dansIntro(l.texte))) { ajouter(l.texte, false, true); return; }
    if (suivante && (enfants || (/:$/.test(l.texte) && !l.puce))) {
      fermerSous();
      const d = lireDuree(l.texte);
      sous = { texte: d.titre, minutes: d.minutes, taches: [], retrait: l.retrait, puce: l.puce };
      return;
    }
    ajouter(l.texte);
  });
  fermerSemaine();
  fermerChapitre();

  // « Lundi et jeudi » puis « Mardi » : on remet les jours d'une même semaine dans l'ordre.
  if (taches.some((t) => t.jourSemaine && !t.date) && taches.every((t) => t.jourSemaine && !t.date))
    taches.sort((a, b) => a.cycle - b.cycle || a.jourSemaine! - b.jourSemaine! || a.groupe! - b.groupe!);
  return assembler(titre, taches.map(({ cycle: _, ...t }) => t));
}
