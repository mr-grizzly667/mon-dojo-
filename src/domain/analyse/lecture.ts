import { ajouterJours, estJour, type Jour } from "../dates";

const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const MOIS = ["janv", "fevr", "mars", "avr", "mai", "juin", "juil", "aout", "sept", "oct", "nov", "dec"];

/** Minuscules sans accents, de même longueur que l'original : les positions restent valables. */
export const plat = (s: string) => Array.from({ length: s.length }, (_, i) => s[i].normalize("NFD")[0].toLowerCase()[0]).join("");

const nettoyer = (s: string) => s.replace(/^[\s:;,.–—\-|]+/, "").replace(/[\s:;,–—\-|]+$/, "").trim();

const PLAGE = /(?:\bde\s+)?(\d{1,2})\s*[h:]\s*(\d{2})?\s*(?:-|–|—|\ba\b)\s*(\d{1,2})\s*[h:]\s*(\d{2})?(?![a-z0-9])/;
const HEURES = /(?<!\d)(\d{1,3}(?:[.,]\d{1,2})?)\s*h(?:eures?|rs?)?(?:(\d{2})(?!\d)|\s+(\d{1,2})(?=\s*(?:min|mn|[),;.:\]]|$)))?(?![a-z0-9])(?:\s*(?:minutes?|min|mn)\b)?/;
const MINUTES = /(?:\d{1,3}\s*(?:-|–|\ba\b)\s*)?(?<!\d)(\d{1,4})\s*(?:minutes?|min|mn)\b/;

/** Trouve une durée (« 1h30 », « 45 min », « 8h - 10h ») et la retire du titre si elle est isolée.
 * `colonne` : le texte vient d'une colonne « Durée », donc « 8h » n'est pas une heure de la journée. */
export function lireDuree(texte: string, colonne = false): { minutes: number | null; titre: string } {
  const p = plat(texte);
  let minutes = 0, m = PLAGE.exec(p);
  if (m) {
    const debut = +m[1] * 60 + +(m[2] ?? 0), fin = +m[3] * 60 + +(m[4] ?? 0);
    // « 8h - 10h » est un horaire ; « 1h à 2h » est une durée approximative.
    minutes = debut >= 300 && fin > debut ? fin - debut : debut < 300 ? fin : 0;
  }
  if (!minutes) {
    m = HEURES.exec(p);
    if (m) {
      const h = Number(m[1].replace(",", ".")), min = +(m[2] ?? m[3] ?? 0), avant = p.slice(0, m.index);
      const horloge = /(^|\s)(à|vers|dès)\s*$/i.test(texte.slice(0, m.index)) || (h >= 6 && /\ba\s*$/.test(avant)) || (h >= 6 && (min > 0 || !avant.trim()));
      if (colonne || !horloge) minutes = Math.round(h * 60 + min);
    }
  }
  if (!minutes) { m = MINUTES.exec(p); if (m) minutes = +m[1]; }
  if (!m || minutes < 1 || minutes > 6000) return { minutes: null, titre: nettoyer(texte) };
  let a = m.index, b = a + m[0].length;
  const entoure = /[([]\s*$/.test(p.slice(0, a)) && /^\s*[)\]]/.test(p.slice(b));
  if (entoure) { a = p.slice(0, a).search(/[([]\s*$/); b += p.slice(b).match(/^\s*[)\]]/)![0].length; }
  const isole = entoure || !nettoyer(p.slice(b)) || !nettoyer(p.slice(0, a)) || /[:,–—|-]\s*$/.test(p.slice(0, a));
  const titre = isole ? nettoyer(`${nettoyer(texte.slice(0, a))} ${nettoyer(texte.slice(b))}`) : nettoyer(texte);
  return { minutes, titre };
}

/** Lit une date en début de texte. Sans année, choisit la prochaine date plausible. */
export function lireDate(texte: string, aujourdhui: Jour): { date: Jour; longueur: number } | null {
  const p = plat(texte);
  const f = (a: number, m: number, j: number) => `${a}-${String(m).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
  const sansAnnee = (m: number, j: number) => {
    const an = +aujourdhui.slice(0, 4), d = f(an, m, j);
    return estJour(d) && d >= ajouterJours(aujourdhui, -60) ? d : f(an + 1, m, j);
  };
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(p), date: Jour | null = null;
  if (m) date = m[0];
  else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?!\d)/.exec(p) ?? /^(\d{1,2})[.-](\d{1,2})[.-](\d{4})(?!\d)/.exec(p))) date = f(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  else if ((m = /^(\d{1,2})\/(\d{1,2})(?=\s*(?:[:–—-]|$))/.exec(p))) date = sansAnnee(+m[2], +m[1]);
  else if ((m = new RegExp(`^(\\d{1,2})(?:er)?\\s+(${MOIS.join("|")})[a-z]*\\.?(?:\\s+(\\d{4}))?`).exec(p))) {
    const mois = MOIS.indexOf(m[2]) + 1;
    date = m[3] ? f(+m[3], mois, +m[1]) : sansAnnee(mois, +m[1]);
  }
  return m && date && estJour(date) ? { date, longueur: m[0].length } : null;
}

export type EnTeteJour = { numero: number | null; jours: number[]; date: Jour | null; reste: string };

/** « Lundi », « Lundi et jeudi », « Lundi 4 janvier », « Jour 3 », « Séance 2 », « 04/01/2027 ». */
export function lireJour(texte: string, aujourdhui: Jour): EnTeteJour | null {
  const p = plat(texte);
  const noms = `(?:${JOURS.join("|")})`;
  const s = new RegExp(`^(?:le\\s+)?${noms}s?(?:\\s*(?:,|/|et|&)\\s*${noms}s?)*(?![a-z])`).exec(p);
  if (s) {
    const jours = [...new Set([...s[0].matchAll(new RegExp(noms, "g"))].map((x) => JOURS.indexOf(x[0]) + 1))].sort();
    let i = s[0].length;
    i += p.slice(i).match(/^[\s,]*/)![0].length;
    const d = jours.length === 1 ? lireDate(texte.slice(i), aujourdhui) : null;
    return { numero: null, jours, date: d?.date ?? null, reste: nettoyer(texte.slice(i + (d?.longueur ?? 0))) };
  }
  const n = /^(?:(?:jours?|journee|seance|day)\s*(?:n[°o]\s*)?|j)(\d{1,3})(?![a-z0-9])/.exec(p);
  if (n) return { numero: +n[1], jours: [], date: null, reste: nettoyer(texte.slice(n[0].length)) };
  const d = lireDate(texte, aujourdhui);
  return d && { numero: null, jours: [], date: d.date, reste: nettoyer(texte.slice(d.longueur)) };
}

export function lireSemaine(texte: string): { numero: number; reste: string } | null {
  const m = /^(?:(?:semaines?|sem\.?|week)\s*(?:n[°o]\s*)?|s)(\d{1,2})(?![a-z0-9])/.exec(plat(texte));
  return m && { numero: +m[1], reste: nettoyer(texte.slice(m[0].length)) };
}

const CHAPITRE = /^(?:chapitre|chap\.?|partie|module|lecon|unite|theme|section|bloc|phase|etape|mois|niveau)\s*(?:n[°o]\s*)?(?:\d{1,3}(?:\.\d+)*|[ivx]+)(?![a-z0-9])/;
export const estChapitre = (texte: string) => CHAPITRE.test(plat(texte));
/** « Chapitre 2 : Le bilan » → « Chapitre 2 ». Les autres titres restent entiers. */
export const court = (texte: string) => texte.slice(0, CHAPITRE.exec(plat(texte))?.[0].length ?? texte.length);

export const estRepos = (texte: string) => /^(jour(nee)?s? de )?(repos|off)( complet)?[.! ]*$/.test(plat(texte));

/** « pages 10 à 25 » ou « 15 pages » : environ 2 minutes par page. */
export function estimerPages(titre: string): number | null {
  const p = plat(titre);
  const plage = /\b(?:pages?|pp?\.)\s*(\d{1,4})\s*(?:-|–|a)\s*(\d{1,4})\b/.exec(p), nombre = /\b(\d{1,3})\s*pages\b/.exec(p);
  const n = plage ? +plage[2] - +plage[1] + 1 : nombre ? +nombre[1] : 0;
  return n > 0 && n <= 300 ? Math.max(5, Math.ceil((n * 2) / 5) * 5) : null;
}

const PARTIE_INTRO = /^(?:\d+[.)]\s*)?(?:presentation|introduction|avant-propos|preambule|a propos|bienvenue|sommaire|mode d'emploi|comment (?:utiliser|ca marche|lire)|principes?|objectifs?(?! *\d)|rythme|conseils|remarques?|prerequis|contexte|legende)(?![a-z])/;
/** « Présentation », « Objectif et rythme » : une partie qui explique le programme. */
export const estIntro = (titre: string) => PARTIE_INTRO.test(plat(titre).replace(/’/g, "'"));

const FAUX_VERBES = /^(?:notre|votre|entre|premier|dernier|autre|cher|titre|cadre|quatre|contre|outre)$/;
/** « Lire… », « S'entraîner… », « Révisez… », « Fais… » : la ligne demande une action. */
function demandeAction(p: string) {
  const mot = /^(?:s'|se |ne pas )?([a-z]+)/.exec(p)?.[1] ?? "";
  return (/(?:er|ir|re|ez)$/.test(mot) && !FAUX_VERBES.test(mot)) || /^(?:lis|fais|ecris|apprends|revise|relis|refais|prends|choisis|note|prepare|regarde|ecoute|installe|cree|termine|commence|pratique|entraine)$/.test(mot);
}
const ANNONCE = /^(?:ce|cet|cette) (?:programme|document|plan|planning|guide|parcours|cours|fichier)\b|^(?:bienvenue|bonjour|l'objectif|le but)\b/;
const VERBE_DECRIT = /\b(?:est|sont|sera|permet|vise|aide|comprend|contient|dure|va|vas|peux|pouvez|faut|dois|doit|as|avez|es|etes)\b/;

/** Un paragraphe qui décrit le programme. Dans le doute, la ligne reste une tâche. */
export function estPresentation(texte: string, dansIntro: boolean) {
  const p = plat(texte).replace(/’/g, "'");
  if (demandeAction(p)) return false;
  if (dansIntro) return true;
  if (!/[.!?…]["»)\s]*$/.test(texte) || lireDuree(texte).titre.length < texte.trim().length - 2) return false;
  return ANNONCE.test(p) || (texte.length >= 120 && VERBE_DECRIT.test(p));
}
