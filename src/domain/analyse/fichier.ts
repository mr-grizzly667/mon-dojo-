import { MAX_CARACTERES } from "./types";

export type Lecture = { ok: true; texte: string } | { ok: false; erreur: string };
const refus = (erreur: string): Lecture => ({ ok: false, erreur });

/** Vérifie et décode un fichier texte. On regarde le contenu réel, pas seulement l'extension. */
export function decoderTexte(nom: string, o: Uint8Array): Lecture {
  if (!/\.(csv|txt)$/i.test(nom)) return refus("Ce type de fichier n'est pas accepté. Choisis un fichier CSV ou TXT, ou colle ton texte.");
  if (!o.length) return refus("Ce fichier est vide. Choisis-en un autre, ou colle ton texte.");
  const illisible = "Je n'arrive pas à lire ce fichier : son contenu n'est pas du texte. Ouvre-le, copie le texte et colle-le ici.";
  let texte: string;
  if (o[0] === 0xff && o[1] === 0xfe) texte = new TextDecoder("utf-16le").decode(o);
  else {
    if (o.includes(0) || /^(%PDF|PK\x03\x04|\xD0\xCF\x11\xE0)/.test(String.fromCharCode(...o.slice(0, 4)))) return refus(illisible);
    // Excel en français enregistre souvent le CSV dans un ancien format.
    try { texte = new TextDecoder("utf-8", { fatal: true }).decode(o); } catch { texte = new TextDecoder("windows-1252").decode(o); }
  }
  // eslint-disable-next-line no-control-regex
  const bizarres = texte.match(/[\x00-\x08\x0e-\x1f\ufffd]/g)?.length ?? 0;
  if (bizarres > texte.length / 100) return refus(illisible);
  if (texte.length > MAX_CARACTERES) return refus("Ce programme est trop long. Colle seulement la partie que tu veux suivre.");
  return { ok: true, texte };
}
