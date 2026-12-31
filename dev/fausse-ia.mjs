// Imite l'adresse d'Anthropic pour les essais. Aucune vraie IA, aucun coût, jamais en ligne : seul dev/essai.mjs la lance.
// Mots qui déclenchent un cas : « panne », « refus », « longue », « credit », « lente ».
import { createServer } from "node:http";

const vide = { cible: null, titre: null, date: null, debut: null, fin: null, echeance: null, priorite: null, minutes: null };
const plus = (j, n) => { const d = new Date(`${j}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** Une réponse fabriquée à partir des données reçues, clairement marquée comme un essai. */
export function repondre(corps) {
  const dernier = corps.messages.at(-1).content, question = dernier.split("</donnees>")[1] ?? "", d = JSON.parse(dernier.split("<donnees>")[1].split("</donnees>")[0]);
  const jour = d.aujourdhui.match(/\((.*)\)/)[1], libres = d.taches.filter((t) => !t.lecture_seule), propositions = [];
  if (/planning|découpe|organise/i.test(question)) {
    const [t] = libres, m = d.missions.find((x) => x.date <= jour), p = d.projets.find((x) => !x.lecture_seule);
    if (t) propositions.push(
      { ...vide, type: "modifier_tache", cible: t.repere, echeance: plus(jour, 3), priorite: t.priorite === "haute" ? "urgente" : "haute", pourquoi: "Elle passe avant les autres." },
      { ...vide, type: "creer_sous_tache", cible: t.repere, titre: "Écrire un premier brouillon", pourquoi: "Un petit début aide à démarrer." },
      { ...vide, type: "creer_evenement", cible: t.repere, titre: `Avancer : ${t.titre}`.slice(0, 200), date: plus(jour, 1), debut: "09:00", fin: "10:00", pourquoi: "Une heure au calme le matin." });
    if (m) propositions.push({ ...vide, type: "deplacer_mission", cible: m.repere, date: plus(jour, 1), pourquoi: "La journée est déjà chargée." });
    if (p) propositions.push({ ...vide, type: "creer_tache", cible: p.repere, titre: "Relire le travail de la semaine", echeance: plus(jour, 5), minutes: 45, pourquoi: "Pour finir proprement." });
    propositions.push({ ...vide, type: "modifier_tache", cible: "T999", echeance: plus(jour, 1), pourquoi: "Repère inventé : le site doit la retirer." });
  }
  const un = d.calculs_du_site.priorites[0];
  return { reponse: `[Réponse d'essai, sans vraie IA] ${un ? `Commence par « ${un.titre} » : ${un.raisons.join(", ").toLowerCase()}.` : "Rien ne presse aujourd'hui."}\n\n• Travail des 7 derniers jours : ${d.calculs_du_site.bilan_7_jours.temps}.`, propositions };
}

export function demarrerFausseIA(port) {
  const serveur = createServer(async (req, res) => {
    const m = []; for await (const x of req) m.push(x);
    const envoyer = (s, o) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    try {
      const corps = JSON.parse(Buffer.concat(m).toString()), q = corps.messages.at(-1).content.split("</donnees>")[1] ?? "", cas = (mot) => new RegExp(`\\b${mot}\\b`, "i").test(q);
      const erreur = (s, type, message) => envoyer(s, { type: "error", error: { type, message } });
      if (cas("panne")) return erreur(529, "overloaded_error", "Overloaded");
      if (cas("credit")) return erreur(400, "invalid_request_error", "Your credit balance is too low");
      if (cas("lente")) await new Promise((ok) => setTimeout(ok, 8000));
      const texte = JSON.stringify(repondre(corps)), stop = cas("refus") ? "refusal" : cas("longue") ? "max_tokens" : "end_turn";
      envoyer(200, { id: "msg_essai", type: "message", role: "assistant", model: corps.model, stop_reason: stop, stop_sequence: null,
        content: [{ type: "thinking", thinking: "", signature: "essai" }, { type: "text", text: stop === "end_turn" ? texte : texte.slice(0, 40) }],
        usage: { input_tokens: Math.ceil((JSON.stringify(corps.messages).length + corps.system.length) / 3), output_tokens: Math.ceil(texte.length / 3) } });
    } catch (e) { envoyer(500, { type: "error", error: { type: "api_error", message: String(e) } }); }
  });
  return new Promise((ok, ko) => { serveur.once("error", ko); serveur.listen(port, "127.0.0.1", () => ok(serveur)); });
}
