"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ajouterJours, duree } from "@/domain/dates";
import { proposerSemaine, type RessentiSemaine } from "@/domain/motivation/ressenti";
import { jour as schemaJour, schemaCreation, schemaImport, schemaModification, type Creation, type Importation, type Modification } from "@/domain/objectif/schema";
import { alleger } from "@/domain/planification/alleger";
import { decaler } from "@/domain/planification/decaler";
import { analyser } from "@/domain/analyse";
import { MAX_CARACTERES, type Programme } from "@/domain/analyse/types";
import { genererMissions } from "@/domain/planification/generer";
import type { Horaire } from "@/domain/planification/horaire";
import { lu, missionsDuJour, objectif, objectifs } from "./lecture";
import { lireFichier } from "./fichiers";
import { FichierRefuse, lireExtension, MAX_FICHIER } from "./fichiers/verifier";
import { mettreAJourCeinture } from "./ceintures";
import { calculerRattrapage } from "./rattrapage";
import { moi } from "./supabase";
import type { Retour, Statut } from "./types";

const uuid = z.uuid();
const ENVOI = "L'envoi du fichier n'a pas abouti. Vérifie ta connexion et réessaie.";
const RATE = "Ce n'est pas enregistré. Vérifie ta connexion et réessaie.";

function traduire(e: { message: string }) {
  if (e.message.includes("MAX_OBJECTIFS_ACTIFS")) return "Tu as déjà 3 objectifs actifs. Mets-en un en pause d'abord.";
  if (e.message.includes("TROP_DE_REQUETES")) return "Tu as fait beaucoup de demandes en peu de temps. Réessaie dans une heure.";
  if (e.message.includes("LIMITE_ATTEINTE")) return "Tu as atteint la limite. Supprime d'abord un ancien élément.";
  if (e.message.includes("INTROUVABLE")) return "Cet élément n'existe plus. Recharge la page.";
  if (e.message.includes("DEFI_LIMITE")) return "Tu as déjà gagné tes 2 défis du jour. Reviens demain !";
  if (e.message.includes("DEFI_DUREE")) return "Le Mode Extrême marche pour une mission de 5 minutes à 2 heures.";
  if (e.message.includes("DEFI_DEJA_GAGNE")) return "Tu as déjà gagné le défi de cette mission.";
  if (e.message.includes("DEFI_TROP_TOT")) return "Le temps n'est pas encore écoulé. Attends quelques secondes et réessaie.";
  if (e.message.includes("DEFI_PERDU")) return "Ce défi a été arrêté. Ta mission, elle, compte toujours.";
  return RATE;
}

export async function creerObjectif(donnees: Creation): Promise<Retour> {
  const r = schemaCreation.safeParse(donnees);
  if (!r.success) return { erreur: r.error.issues[0].message };
  const o = r.data;
  const { sb, jour } = await moi();
  if (o.date_cible && o.date_cible <= jour) return { erreur: "Choisis une date dans le futur." };
  const horaire = o.jours.map((j) => ({ jour: j, minutes: o.minutes }));
  const quantite = o.suivi === "quantite" ? o.quantite_seance : null;
  const missions = genererMissions({ etapes: o.etapes, horaire, debut: jour, fin: o.date_cible, premiere: o.premiere, quantite });
  if (!missions.length) return { erreur: "Aucun de tes jours ne tombe avant cette date. Choisis d'autres jours ou une autre date." };
  const enPause = (await objectifs()).filter((x) => x.statut === "actif").length >= 3;
  const { data, error } = await sb.rpc("creer_objectif", { p: {
    ...o, quantite_seance: quantite, unite: o.suivi === "quantite" ? o.unite : null,
    horaire, missions, statut: enPause ? "pause" : "actif",
  } });
  if (error) return { erreur: traduire(error) };
  revalidatePath("/", "layout");
  redirect(enPause ? `/objectifs/${data}` : "/");
}

export type RetourAnalyse = { erreur: string } | { programme: Programme; source: Importation["source"] };

const AUCUNE = "Je n'ai trouvé aucune tâche dans ce programme. Écris une tâche par ligne, puis réessaie.";

async function limiterAnalyse() {
  const { sb } = await moi();
  const { error } = await sb.rpc("limiter", { p_action: "analyser", p_max: 60 });
  return error && traduire(error);
}

/** Lit un texte collé. Rien n'est enregistré à ce stade. */
export async function analyserColle(texte: string): Promise<RetourAnalyse> {
  const souci = await limiterAnalyse();
  if (souci) return { erreur: souci };
  const contenu = typeof texte === "string" ? texte.replaceAll("\0", "").trim() : "";
  if (!contenu) return { erreur: "Colle ton programme ou choisis un fichier." };
  if (contenu.length > MAX_CARACTERES) return { erreur: "Ce programme est trop long. Colle seulement la partie que tu veux suivre." };
  const { jour } = await moi();
  const programme = await analyser({ type: "texte", contenu }, jour);
  return programme.taches.length ? { programme, source: { type: "texte", nom_fichier: null, contenu } } : { erreur: AUCUNE };
}

/** Prépare l'envoi direct vers le stockage privé : un gros fichier ne passe pas par l'app. */
export async function preparerFichier(nom: string, taille: number): Promise<{ erreur: string } | { adresse: string; chemin: string }> {
  if (typeof nom !== "string" || !Number.isInteger(taille)) return { erreur: RATE };
  let ext;
  try { ext = lireExtension(nom); } catch (e) { return { erreur: (e as Error).message }; }
  if (taille > MAX_FICHIER) return { erreur: "Ce fichier dépasse 10 Mo. Colle seulement la partie utile de ton programme." };
  const souci = await limiterAnalyse();
  if (souci) return { erreur: souci };
  const { sb, profil } = await moi(), stock = sb.storage.from("programmes");
  // Efface les envois restés en plan (connexion coupée, onglet fermé).
  const { data: anciens } = await stock.list(profil.id, { limit: 100 });
  const perimes = (anciens ?? []).filter((f) => Date.now() - Date.parse(f.created_at ?? "") > 3_600_000).map((f) => `${profil.id}/${f.name}`);
  if (perimes.length) await stock.remove(perimes);
  const chemin = `${profil.id}/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await stock.createSignedUploadUrl(chemin);
  return error ? { erreur: ENVOI } : { adresse: data.signedUrl, chemin };
}

/** Lit le fichier envoyé, puis l'efface du stockage, que la lecture réussisse ou non. */
export async function analyserFichier(chemin: string, nom: string): Promise<RetourAnalyse> {
  const { sb, profil, jour } = await moi();
  if (typeof nom !== "string" || typeof chemin !== "string" || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|docx|xlsx|csv|txt)$/.test(chemin) || !chemin.startsWith(`${profil.id}/`)) return { erreur: ENVOI };
  const stock = sb.storage.from("programmes");
  try {
    const { data, error } = await stock.download(chemin);
    if (error) return { erreur: ENVOI };
    // L'extension vérifiée est celle du fichier stocké, pas celle que la page annonce.
    const ext = chemin.split(".").at(-1)!, propre = `${nom.replace(/\.[^.]*$/, "").slice(-190)}.${ext}`;
    const r = await lireFichier(propre, Buffer.from(await data.arrayBuffer()), jour);
    return r.programme.taches.length ? { programme: r.programme, source: { type: r.ext, nom_fichier: propre, contenu: r.texte } } : { erreur: AUCUNE };
  } catch (e) {
    if (e instanceof FichierRefuse) return { erreur: e.message };
    throw e;
  } finally { await stock.remove([chemin]); }
}

/** Enregistre l'objectif et ses missions, après validation de l'aperçu. */
export async function importerProgramme(donnees: Importation): Promise<Retour> {
  const r = schemaImport.safeParse(donnees);
  if (!r.success) return { erreur: r.error.issues[0].message };
  const { missions, source, ...o } = r.data;
  const { sb, jour } = await moi();
  if (o.date_cible && o.date_cible < jour) return { erreur: "Choisis une date de fin dans le futur." };
  if (missions.some((m) => m.date < jour)) return { erreur: "Une mission est placée dans le passé. Déplace-la, puis valide." };
  const enPause = (await objectifs()).filter((x) => x.statut === "actif").length >= 3;
  const { data, error } = await sb.rpc("importer_programme", {
    p: {
      ...o, template_id: null, heures_estimees: null, suivi: "tache", unite: null, quantite_seance: null, statut: enPause ? "pause" : "actif",
      horaire: o.jours.map((j) => ({ jour: j, minutes: o.minutes })),
      // Tri stable : l'ordre choisi dans l'aperçu est gardé.
      missions: [...missions].sort((a, b) => a.date.localeCompare(b.date)).map(({ estimee, ...m }, i) => ({ ...m, duree_estimee: estimee, position: i + 1, origine: "import" })),
    },
    p_import: { source: source.type, nom_fichier: source.nom_fichier, contenu: source.contenu },
  });
  if (error) return { erreur: traduire(error) };
  revalidatePath("/", "layout");
  redirect(enPause ? `/objectifs/${data}` : "/");
}

/** Efface le texte d'origine. Les missions restent. */
export async function supprimerImport(id: string): Promise<Retour> {
  if (!uuid.safeParse(id).success) return { erreur: RATE };
  const { sb } = await moi();
  const { error } = await sb.from("imports").delete().eq("id", id);
  if (error) return { erreur: traduire(error) };
  revalidatePath("/", "layout");
  return {};
}

const memesActions = (a: string[], b: string[]) => JSON.stringify(a) === JSON.stringify(b);

export async function modifierObjectif(id: string, donnees: Modification): Promise<Retour> {
  const r = schemaModification.safeParse(donnees);
  if (!r.success) return { erreur: r.error.issues[0].message };
  const o = r.data;
  const actuel = await objectif(id);
  if (!actuel) return { erreur: "Cet objectif n'existe plus." };
  const { sb, jour } = await moi();
  if (o.date_cible && o.date_cible !== actuel.date_cible && o.date_cible <= jour) return { erreur: "Choisis une date dans le futur." };
  const horaire = o.jours.map((j) => ({ jour: j, minutes: o.minutes }));

  // Un programme importé n'est jamais complété par des missions inventées.
  const importe = actuel.missions.some((m) => m.origine === "import");
  // Les étapes déjà validées gardent leurs missions : seules les autres sont replanifiées.
  const connues = new Map(actuel.etapes.map((e) => [e.id, e]));
  const etapes = o.etapes.map((e) => ({ ...e, taches: importe || connues.get(e.id ?? "")?.validee_le ? connues.get(e.id ?? "")?.taches ?? [] : e.taches }));
  const cle = (h: Horaire) => [...h].sort((a, b) => a.jour - b.jour).map((h) => `${h.jour}:${h.minutes}`).join();
  const programmeChange = o.date_cible !== actuel.date_cible || cle(horaire) !== cle(actuel.horaire)
    || etapes.map((e) => e.id).join() !== actuel.etapes.map((e) => e.id).join()
    || etapes.some((e) => !memesActions(e.taches, connues.get(e.id ?? "")?.taches ?? []));
  let missions;
  if (programmeChange && !importe) {
    const ouvertes = etapes.map((e, i) => ({ e, i })).filter(({ e }) => !(e.id && connues.get(e.id)?.validee_le));
    const debut = actuel.missions.some((m) => m.faite_date === jour) ? ajouterJours(jour, 1) : jour;
    if (ouvertes.length && (!o.date_cible || o.date_cible >= debut)) {
      missions = genererMissions({
        etapes: ouvertes.map(({ e }) => e), horaire, debut, fin: o.date_cible, quantite: actuel.quantite_seance,
        position: Math.max(0, ...actuel.missions.map((m) => m.position)) + 1,
      }).map((m) => ({ ...m, etape: ouvertes[m.etape].i }));
    }
  }
  const { error } = await sb.rpc("modifier_objectif", { p_goal: id, p: { ...o, etapes, horaire, ...(missions ? { missions } : {}) } });
  if (error) return { erreur: traduire(error) };
  // Les actions servent à préparer les prochaines missions : on les garde avec leur étape.
  for (const [i, e] of etapes.entries()) if (!memesActions(e.taches, connues.get(e.id ?? "")?.taches ?? [])) {
    const { error: souci } = await sb.from("steps").update({ taches: e.taches }).eq("goal_id", id).eq("position", i + 1);
    if (souci) return { erreur: traduire(souci) };
  }
  if (importe && cle(horaire) !== cle(actuel.horaire)) {
    const souci = await repousser(id, jour, [], "prevus");
    if (souci) return { erreur: souci };
  }
  revalidatePath("/", "layout");
  redirect(`/objectifs/${id}`);
}

/** Repousse la suite d'un objectif à partir de `debut`. Les missions de `garder` restent en place. */
async function repousser(goalId: string, debut: string, garder: string[] = [], jours: "libres" | "prevus" = "libres") {
  const { sb, jour } = await moi();
  const o = await objectif(goalId);
  if (!o) return "Cet objectif n'existe plus.";
  const occupe: Record<string, number> = {};
  for (const m of o.missions) {
    const d = m.statut === "faite" ? m.faite_date! : garder.includes(m.id) ? jour : null;
    if (d) occupe[d] = (occupe[d] ?? 0) + m.minutes;
  }
  const libres = o.missions.filter((m) => m.statut === "a_faire" && !garder.includes(m.id));
  const p = decaler(libres, o.horaire, debut, occupe, jours);
  if (!p.length) return null;
  const { error } = await sb.rpc("deplacer_missions", { p });
  return error ? traduire(error) : null;
}

export async function changerStatut(id: string, statut: Statut): Promise<Retour> {
  const r = z.object({ id: uuid, statut: z.enum(["actif", "pause", "atteint", "abandonne"]) }).safeParse({ id, statut });
  if (!r.success) return { erreur: RATE };
  const { sb, jour } = await moi();
  if (statut === "atteint") {
    const o = await objectif(id);
    if (!o || o.etapes.some((e) => !e.validee_le)) return { erreur: "Valide d'abord toutes tes étapes." };
  }
  const { error } = await sb.from("goals").update({ statut }).eq("id", id);
  if (error) return { erreur: traduire(error) };
  // Au retour d'une pause, la suite repart d'aujourd'hui : aucun retard accumulé.
  const souci = statut === "actif" ? await repousser(id, jour) : null;
  revalidatePath("/", "layout");
  return souci ? { erreur: souci } : {};
}

/** Un objectif en pause, atteint ou arrêté. Ses missions, notes, points et ceintures partent avec lui. */
export async function effacerObjectif(id: string): Promise<Retour> {
  if (!uuid.safeParse(id).success) return { erreur: RATE };
  const { data, error } = await (await moi()).sb.from("goals").delete().eq("id", id).in("statut", ["pause", "atteint", "abandonne"]).select("id");
  if (error) return { erreur: "Rien n'a été supprimé. Vérifie ta connexion et réessaie." };
  if (!data.length) return { erreur: "Cet objectif est actif ou n'existe plus. Recharge la page." };
  revalidatePath("/", "layout");
  return {};
}

export async function validerEtape(id: string): Promise<Retour> {
  if (!uuid.safeParse(id).success) return { erreur: RATE };
  const { sb } = await moi();
  const e = lu<{ goal_id: string } | null>(await sb.from("steps").select("goal_id").eq("id", id).maybeSingle());
  const o = e && await objectif(e.goal_id);
  if (!o) return { erreur: "Cette étape n'existe plus. Recharge la page." };
  if (o.statut !== "actif") return { erreur: "Reprends d'abord cet objectif." };
  if (o.etapes.find((x) => !x.validee_le)?.id !== id) return o.etapes.find((x) => x.id === id)?.validee_le ? {} : { erreur: "Valide d'abord l'étape précédente." };
  const { error } = await sb.from("steps").update({ validee_le: new Date().toISOString() }).eq("id", id).is("validee_le", null);
  if (error) return { erreur: traduire(error) };
  await mettreAJourCeinture(o.id);
  revalidatePath("/", "layout");
  return {};
}

async function ceintureDeLaMission(id: string, annulation = false) {
  const { sb } = await moi();
  const { data } = await sb.from("missions").select("goal_id").eq("id", id).maybeSingle();
  if (data) await mettreAJourCeinture(data.goal_id, annulation);
}

/** La fête est finie : la carte « Nouvelle ceinture » ne revient plus. */
export async function rangerFete(goalId: string): Promise<Retour> {
  if (!uuid.safeParse(goalId).success) return { erreur: RATE };
  const { sb } = await moi();
  const { error } = await sb.from("belt_awards").update({ fetee: true }).eq("goal_id", goalId);
  if (error) return { erreur: traduire(error) };
  revalidatePath("/", "layout");
  return {};
}

const schemaSeance = z.object({
  id: uuid, minutes: z.number().int().min(0).max(1440), quantite: z.number().min(0).max(1e6).nullable(),
  difficulte: z.number().int().min(1).max(5).nullable(), note: z.string().max(2000, "Ta note est trop longue (2000 caractères maximum)."),
});

export async function terminerMission(donnees: z.infer<typeof schemaSeance>): Promise<Retour> {
  const r = schemaSeance.safeParse(donnees);
  if (!r.success) return { erreur: r.error.issues[0].message };
  const { sb, jour } = await moi();
  const { id, minutes, quantite, difficulte, note } = r.data;
  const { error } = await sb.rpc("terminer_mission", { p_mission: id, p_date: jour, p_minutes: minutes, p_quantite: quantite, p_difficulte: difficulte, p_note: note });
  if (error) return { erreur: traduire(error) };
  await ceintureDeLaMission(id);
  revalidatePath("/", "layout");
  return {};
}

export async function annulerMission(id: string): Promise<Retour> {
  if (!uuid.safeParse(id).success) return { erreur: RATE };
  const { sb } = await moi();
  const { error } = await sb.rpc("annuler_mission", { p_mission: id });
  if (error) return { erreur: traduire(error) };
  await ceintureDeLaMission(id, true);
  revalidatePath("/", "layout");
  return {};
}

/** Mode Extrême : la base mesure le temps et décide du bonus. */
export async function commencerDefi(mission: string): Promise<Retour & { id?: string }> {
  if (!uuid.safeParse(mission).success) return { erreur: RATE };
  const { data, error } = await (await moi()).sb.rpc("commencer_defi", { p_mission: mission });
  return error ? { erreur: traduire(error) } : { id: data as string };
}
export async function gagnerDefi(id: string): Promise<Retour & { bonus?: number }> {
  if (!uuid.safeParse(id).success) return { erreur: RATE };
  const { data, error } = await (await moi()).sb.rpc("gagner_defi", { p_defi: id });
  return error ? { erreur: traduire(error) } : { bonus: data as number };
}
export async function abandonnerDefi(id: string): Promise<Retour> {
  if (!uuid.safeParse(id).success) return { erreur: RATE };
  const { error } = await (await moi()).sb.rpc("abandonner_defi", { p_defi: id });
  return error ? { erreur: traduire(error) } : {};
}

/** Garde ce qui tient dans le temps disponible et reporte le reste au prochain jour prévu. */
export async function reporter(minutes: number): Promise<Retour> {
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) return { erreur: RATE };
  const { jour } = await moi();
  const { aFaire } = await missionsDuJour();
  const { garder, reporter: hors } = alleger(aFaire, minutes);
  for (const goal of new Set(hors.map((m) => m.goal_id))) {
    const souci = await repousser(goal, ajouterJours(jour, 1), garder.map((m) => m.id));
    if (souci) return { erreur: souci };
  }
  revalidatePath("/", "layout");
  return {};
}

/** Après un jour manqué : décale la suite, ou glisse le retard dans les places libres. */
export async function rattraper(goalId: string, mode: "decaler" | "repartir"): Promise<Retour> {
  if (!uuid.safeParse(goalId).success) return { erreur: RATE };
  const { sb, jour } = await moi();
  const o = await objectif(goalId);
  if (!o) return { erreur: "Cet objectif n'existe plus." };
  const r = calculerRattrapage(o, jour);
  const p = mode === "repartir" ? r.repartition : r.decalage;
  if (!p) return { erreur: "Tes prochains jours sont déjà remplis. Choisis plutôt de décaler la suite." };
  const { error } = await sb.rpc("deplacer_missions", { p });
  if (error) return { erreur: traduire(error) };
  revalidatePath("/", "layout");
  return {};
}

/**
 * Après une absence : une mission de 12 minutes aujourd'hui, et la suite reprend au prochain jour prévu.
 * `autres` : les autres objectifs laissés de côté. Leur programme se décale aussi, pour ne garder qu'une mission aujourd'hui.
 */
export async function reprendreDoucement(goalId: string, autres: string[] = []): Promise<Retour & { mission?: string }> {
  if (!uuid.safeParse(goalId).success || !z.array(uuid).max(5).safeParse(autres).success) return { erreur: RATE };
  const { sb, jour } = await moi(), o = await objectif(goalId);
  if (o?.statut !== "actif") return { erreur: "Cet objectif n'est plus actif." };
  const suivante = o.missions.filter((m) => m.statut === "a_faire").sort((a, b) => a.date.localeCompare(b.date) || a.position - b.position)[0];
  if (!suivante) return { erreur: "Toutes tes missions sont déjà faites." };
  const { data, error } = await sb.rpc("creer_reprise", { p_goal: goalId, p_date: jour, p_titre: `12 minutes pour reprendre\u00a0: ${suivante.titre}`.slice(0, 500), p_minutes: 12 });
  if (error) return { erreur: traduire(error) };
  const soucis = await Promise.all([repousser(goalId, ajouterJours(jour, 1), [data]), ...autres.filter((id) => id !== goalId).map((id) => repousser(id, ajouterJours(jour, 1)))]);
  const souci = soucis.find((s) => s);
  revalidatePath("/", "layout");
  return souci ? { erreur: souci } : { mission: data };
}

/** Change seulement la durée d'une mission à venir. */
export async function reglerDuree(id: string, minutes: number): Promise<Retour> {
  if (!uuid.safeParse(id).success || !z.number().int().min(5).max(120).safeParse(minutes).success) return { erreur: RATE };
  const { sb } = await moi();
  const { data, error } = await sb.from("missions").update({ minutes }).eq("id", id).eq("statut", "a_faire").select("id");
  if (error || !data?.length) return { erreur: error ? traduire(error) : "Cette mission a changé. Recharge la page." };
  revalidatePath("/", "layout");
  return {};
}

/** Après le bilan : allège ou allonge les 7 jours qui viennent. Le calcul est refait ici, sur les données du moment. */
export async function reglerSemaine(goal: string, ressenti: RessentiSemaine): Promise<Retour> {
  if (!uuid.safeParse(goal).success || !z.enum(["facile", "dur"]).safeParse(ressenti).success) return { erreur: RATE };
  const [{ sb, jour }, o] = await Promise.all([moi(), objectif(goal)]);
  const p = o?.statut === "actif" ? proposerSemaine(ressenti, o.missions, o.horaire, jour) : null;
  if (!o || !p) return { erreur: "Ton programme a changé. Recharge la page." };
  const durees = [...new Set(p.changements.map((c) => c.minutes))];
  const r = await Promise.all(durees.map((minutes) => sb.from("missions").update({ minutes }).eq("goal_id", goal).eq("statut", "a_faire").in("id", p.changements.filter((c) => c.minutes === minutes).map((c) => c.id))));
  revalidatePath("/", "layout");
  const rate = r.find((x) => x.error)?.error;
  return rate ? { erreur: traduire(rate) } : { ok: `C'est réglé. ${duree(p.apres)} au lieu de ${duree(p.avant)} sur les 7 prochains jours.` };
}

/** Corrige une note du carnet. Sans texte, elle est effacée. */
export async function corrigerNote(mission: string, texte: string): Promise<Retour> {
  const r = z.object({ mission: uuid, note: z.string().trim().max(2000, "Ta note est trop longue (2000 caractères maximum).") }).safeParse({ mission, note: texte });
  if (!r.success) return { erreur: r.error.issues[0].path[0] === "note" ? r.error.issues[0].message : RATE };
  const { sb } = await moi(), t = sb.from("mission_notes");
  const { data, error } = await (r.data.note ? t.update({ note: r.data.note }) : t.delete()).eq("mission_id", r.data.mission).select("mission_id");
  if (error || !data?.length) return { erreur: error ? traduire(error) : "Cette note n'existe plus. Recharge la page." };
  revalidatePath("/carnet");
  return {};
}

export async function modifierMission(id: string, donnees: { titre: string; minutes: number; date: string }): Promise<Retour> {
  const r = z.object({
    titre: z.string().trim().min(1, "Donne un titre à la mission.").max(500, "Ce titre est trop long."),
    minutes: z.number("Indique une durée.").int().min(1, "Compte au moins 1 minute.").max(600, "10 heures au maximum."), date: schemaJour,
  }).safeParse(donnees);
  if (!r.success || !uuid.safeParse(id).success) return { erreur: r.error?.issues[0].message ?? RATE };
  const { sb, jour } = await moi();
  if (r.data.date < jour) return { erreur: "Choisis aujourd'hui ou une date à venir." };
  const m = lu<{ statut: string; origine: string } | null>(await sb.from("missions").select("statut,origine").eq("id", id).maybeSingle());
  if (m?.statut !== "a_faire") return { erreur: "Une mission terminée ne change plus." };
  const { error } = await sb.from("missions").update({ ...r.data, origine: m.origine === "import" ? "import" : "modifiee" }).eq("id", id).eq("statut", "a_faire");
  if (error) return { erreur: traduire(error) };
  revalidatePath("/", "layout");
  return {};
}
