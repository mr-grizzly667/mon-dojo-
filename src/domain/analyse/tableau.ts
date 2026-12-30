import type { Jour } from "../dates";
import { assembler } from "./assembler";
import { court, estRepos, lireDuree, lireJour, lireSemaine, plat, type EnTeteJour } from "./lecture";
import { analyserTexte } from "./texte";
import type { Programme, TacheLue } from "./types";

const COLONNES = {
  semaine: /^(n[°o] )?(semaine|sem\.?|week)\b/, date: /^date\b/, jour: /^(n[°o] )?(jour|journee|seance|day)s?\b/,
  duree: /^(duree|temps|minutes?|min|heures?|volume)\b/, section: /^(chapitre|partie|module|section|theme|matiere|unite|phase|etape)s?\b/,
  tache: /^(tache|titre|activite|mission|contenu|description|exercice|travail|lecon|sujet|programme|a faire|quoi)/,
};
type Colonne = keyof typeof COLONNES;
type Places = Partial<Record<Colonne, number>>;
type Entete = { rang: number } & ({ genre: "colonnes"; place: Places; fixes: number[] } | { genre: "grille"; jours: Map<number, EnTeteJour> });
export type Contexte = { semaine: number | null; section: string | null };
type Lu = { taches: Omit<TacheLue, "id">[]; titre: string | null; nonLues: number; entete: string[] };

const ABREGES = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];
const abrege = (c: string) => ABREGES.indexOf(plat(c).trim().replace(/\.$/, "")) + 1;

/** « Lundi | Mardi | Mercredi… » en haut : c'est un emploi du temps. */
function joursEnTete(l: string[]) {
  const jours = new Map<number, EnTeteJour>();
  l.forEach((c, k) => {
    const j = c.length <= 40 ? lireJour(c.trim(), "2000-01-01") : null;
    if (j && !j.reste && (j.jours.length === 1 || j.numero !== null)) jours.set(k, j);
    else if (abrege(c)) jours.set(k, { numero: null, jours: [abrege(c)], date: null, reste: "" });
  });
  return jours.size >= 2 ? jours : null;
}

/** Cherche la ligne des titres de colonnes parmi les 10 premières. */
export function trouverEntete(lignes: string[][]): Entete | null {
  for (let rang = 0; rang < Math.min(10, lignes.length); rang++) {
    const jours = joursEnTete(lignes[rang]);
    if (jours) return { rang, genre: "grille", jours };
    const place: Places = {};
    lignes[rang].forEach((c, k) => {
      if (c.length > 40) return;
      const nom = (Object.keys(COLONNES) as Colonne[]).find((n) => place[n] === undefined && COLONNES[n].test(plat(c.trim())));
      if (nom) place[nom] = k;
    });
    const n = Object.keys(place).length;
    if ((place.tache !== undefined || place.section !== undefined) && n >= Math.min(2, lignes[rang].filter((c) => c.trim()).length))
      return { rang, genre: "colonnes", place, fixes: [place.semaine, place.jour, place.date, place.duree].filter((x) => x !== undefined) };
  }
  return null;
}

/** Lit un tableau dont les colonnes sont reconnues, ou renvoie null. */
export function lireTableau(brutes: string[][], aujourdhui: Jour, contexte: Contexte = { semaine: null, section: null }): Lu | null {
  const lignes = brutes.map((l) => l.map((c) => (c ?? "").trim())).filter((l) => l.some(Boolean));
  const e = trouverEntete(lignes);
  if (!e || !lignes[e.rang + 1]) return null;
  const titre = lignes.slice(0, e.rang).map((l) => l.filter(Boolean)).find((l) => l.length === 1)?.[0] ?? null;
  const corps = lignes.slice(e.rang + 1);
  const r = e.genre === "grille" ? lireGrille(corps, lignes[e.rang], aujourdhui, contexte) : lireColonnes(corps, lignes[e.rang], e.place, aujourdhui, contexte);
  return { ...r, titre, entete: lignes[e.rang] };
}

function lireGrille(corps: string[][], entete: string[], aujourdhui: Jour, ctx: Contexte) {
  const premier = Math.min(...joursEnTete(entete)!.keys());
  let titres = entete, cycle = 0, semaine = ctx.semaine;
  const lues: { cycle: number; colonne: number; tache: Omit<TacheLue, "id" | "groupe"> }[] = [];
  for (const l of corps) {
    if (joursEnTete(l)) { titres = l; cycle++; continue; } // une nouvelle semaine commence sous la première
    const gauche = l.slice(0, premier).filter(Boolean).join(" "), s = lireSemaine(gauche) ?? (/^sem/.test(plat(entete[0] ?? "")) && /^\d{1,2}$/.test(gauche) ? { numero: +gauche } : null);
    if (s && s.numero !== semaine) { semaine = s.numero; cycle++; }
    const creneau = s ? null : lireDuree(gauche).minutes;
    titres.forEach((t, k) => {
      const j = lireJour(t, aujourdhui) ?? (abrege(t) ? { numero: null, jours: [abrege(t)], date: null } : null);
      if (!j || !l[k]) return;
      for (const morceau of l[k].split(/\n|;/)) {
        const { minutes, titre } = lireDuree(morceau.replace(/^\s*[-–—•*▪]\s*/, ""));
        if ((!titre && !minutes) || estRepos(titre) || /^[-–—/x.]*$/i.test(titre)) continue;
        lues.push({ cycle, colonne: k, tache: {
          titre: titre || "Séance", minutes: minutes ?? creneau, deduite: false, semaine,
          section: ctx.section ?? (semaine !== null ? `Semaine ${semaine}` : null), jourSemaine: j.jours[0] ?? null, date: j.date,
        } });
      }
    });
  }
  lues.sort((a, b) => a.cycle - b.cycle || a.colonne - b.colonne);
  let groupe = -1, cle = "";
  return { nonLues: 0, taches: lues.map((x) => { const c = `${x.cycle}|${x.colonne}`; if (c !== cle) { cle = c; groupe++; } return { ...x.tache, groupe }; }) };
}

function lireColonnes(corps: string[][], entete: string[], place: Places, aujourdhui: Jour, ctx: Contexte) {
  const enHeures = place.duree !== undefined && /heure|\(h\)/.test(plat(entete[place.duree]));
  const taches: Omit<TacheLue, "id">[] = [];
  let semaine = ctx.semaine, section = ctx.section, groupe = -1, cleJour = "", jourSemaine: number | null = null, date: Jour | null = null, nonLues = 0;
  for (const l of corps) {
    const v = (c: Colonne) => (place[c] === undefined ? "" : l[place[c]!] ?? "").replace(/\s+/g, " ");
    // Une case vide reprend la valeur du dessus, comme une cellule fusionnée.
    if (v("semaine")) {
      const n = lireSemaine(v("semaine"))?.numero ?? (/^\d{1,2}$/.test(v("semaine")) ? +v("semaine") : null);
      if (n !== null && n !== semaine) { semaine = n; if (!v("jour") && !v("date")) cleJour = ""; }
    }
    if (v("section")) section = v("section");
    const jourBrut = [v("jour"), v("date")].filter(Boolean).join(" "), cle = `${semaine}|${jourBrut}`;
    if (jourBrut && cle !== cleJour) {
      const j = lireJour(/^\d{1,3}$/.test(v("jour")) ? `Jour ${v("jour")}` : v("jour"), aujourdhui), d = v("date") ? lireJour(v("date"), aujourdhui) : null, a = abrege(v("jour"));
      if (j || d || a) { groupe++; jourSemaine = j?.jours[0] ?? d?.jours[0] ?? (a || null); date = d?.date ?? j?.date ?? null; } else nonLues++;
      cleJour = cle;
    }
    const contenu = place.tache === undefined ? v("section") : (l[place.tache] ?? "");
    // Plusieurs lignes dans une même case : plusieurs tâches. La durée de la ligne est alors partagée.
    const morceaux = contenu.split("\n").map((t) => t.replace(/^\s*[-–—•*▪]\s*/, "").replace(/\s+/g, " ").trim()).filter((t) => t && !estRepos(t));
    if (!morceaux.length) continue;
    const d = v("duree").replace(",", "."), nombre = /^\d+(\.\d+)?$/.test(d) ? Math.round(+d * (enHeures ? 60 : 1)) : null;
    const total = nombre || lireDuree(v("duree"), true).minutes, n = morceaux.length;
    for (const morceau of morceaux) {
      const { minutes: dansTitre, titre } = place.duree === undefined ? lireDuree(morceau) : { minutes: null, titre: morceau };
      const prefixe = section && place.tache !== undefined && !plat(titre).includes(plat(section)) ? `${court(section).split(/\s*:\s*/)[0]} · ` : "";
      taches.push({
        titre: prefixe + (titre || morceau), minutes: total ? Math.max(1, Math.round(total / n)) : dansTitre, deduite: !!total && n > 1, semaine,
        section: section ?? (semaine !== null ? `Semaine ${semaine}` : null),
        groupe: groupe >= 0 && cleJour ? groupe : null, jourSemaine: cleJour ? jourSemaine : null, date: cleJour ? date : null,
      });
    }
  }
  return { taches, nonLues };
}

/** Comprend un tableau seul (CSV ou copié depuis Excel). */
export function analyserTableau(lignes: string[][], aujourdhui: Jour): Programme {
  const r = lireTableau(lignes, aujourdhui);
  // Sans titres de colonnes reconnus, chaque ligne est lue comme du texte.
  if (!r) return analyserTexte(lignes.map((l) => l.map((c) => (c ?? "").trim()).filter(Boolean).join(" : ")).join("\n"), aujourdhui);
  return assembler(r.titre, r.taches, r.nonLues ? [`Jours ou dates non compris : ${r.nonLues}. Vérifie ces lignes dans l'aperçu.`] : []);
}
