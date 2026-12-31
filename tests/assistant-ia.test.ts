import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createServer, type Server } from "node:http";

vi.mock("server-only", () => ({}));
const rpc = vi.fn(), aller = vi.fn((u: string) => { throw Object.assign(new Error("NEXT_REDIRECT"), { u }); });
vi.mock("next/navigation", () => ({ redirect: aller })); vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/supabase", () => ({ moi: async () => ({ sb: { rpc }, profil: { id: "moi" }, jour: "2027-01-13" }) }));
const T = "11111111-1111-4111-8111-111111111111", donnees = { jour: "2027-01-13", projets: [{ id: "p", nom: "Site", echeance: null, total: 1, terminees: 0, equipe: null, modifiable: true }], taches: [{ id: T, project_id: "p", milestone_id: null, titre: "Rapport", priorite: "normale", statut: "a_faire", debut: null, echeance: null, minutes_estimees: null, aMoi: true, modifiable: true }], jalons: [], missions: [], evenements: [], objectifs: [], finies: [], activite: [] };
vi.mock("@/server/lecture-assistant", () => ({ donneesAssistant: async () => donnees, echanges: async () => [] }));

let serveur: Server, recu: any, appels = 0, rendre: () => [number, object];
const message = (o: object) => [200, { id: "m", type: "message", role: "assistant", model: "x", stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 900, output_tokens: 80 }, ...o }] as [number, object];
const dit = (o: object, plus = {}) => message({ content: [{ type: "thinking", thinking: "", signature: "s" }, { type: "text", text: JSON.stringify(o) }], ...plus });
const vide = { cible: null, titre: null, date: null, debut: null, fin: null, echeance: null, priorite: null, minutes: null, pourquoi: "" };
beforeAll(async () => {
  serveur = createServer(async (req, res) => { const m = []; for await (const x of req) m.push(x); appels++; recu = { corps: JSON.parse(Buffer.concat(m as Buffer[]).toString()), entetes: req.headers }; const [s, o] = rendre(); res.writeHead(s, { "content-type": "application/json", "retry-after-ms": "1" }); res.end(JSON.stringify(o)); });
  await new Promise<void>((ok) => serveur.listen(0, "127.0.0.1", ok));
  vi.stubEnv("ANTHROPIC_BASE_URL", `http://127.0.0.1:${(serveur.address() as { port: number }).port}`);
});
afterAll(() => { serveur.close(); vi.unstubAllEnvs(); });
beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "essai"); appels = 0; recu = null; rpc.mockReset(); aller.mockClear(); vi.spyOn(console, "error").mockImplementation(() => {});
  rpc.mockImplementation(async (nom: string) => ({ data: nom === "reserver_ia" ? { id: "R", modele: "claude-haiku-5-5" } : nom === "conclure_ia" ? "C" : null, error: null }));
});
const poser = async (question = "Aide-moi") => { const f = new FormData(); f.set("question", question); const { demander } = await import("@/server/assistant"); try { return await demander({}, f); } catch (e) { return { vers: (e as { u?: string }).u ?? String(e) }; } };
const conclu = () => rpc.mock.calls.find(([n]) => n === "conclure_ia")?.[1];

describe("demander à l'IA", () => {
  it("un seul appel, bien formé, puis l'échange est gardé avec son vrai coût", async () => {
    rendre = () => dit({ reponse: "Commence par le rapport.", propositions: [{ ...vide, type: "modifier_tache", cible: "T1", priorite: "haute" }, { ...vide, type: "modifier_tache", cible: "T7", priorite: "haute" }] });
    expect(await poser()).toEqual({ vers: "/assistant?c=C" }); expect(appels).toBe(1);
    expect(recu.corps).toMatchObject({ model: "claude-haiku-5-5", max_tokens: 6000, output_config: { effort: "medium", format: { type: "json_schema" } } }); for (const x of ["temperature", "tools", "thinking"]) expect(recu.corps).not.toHaveProperty(x);
    expect(JSON.stringify(recu.corps)).not.toContain(T); expect(recu.corps.messages.at(-1).content).toContain("Ma demande : Aide-moi");
    expect(conclu()).toMatchObject({ p_id: "R", p_entree: 900, p_sortie: 80, p_question: "Aide-moi", p_propositions: [{ type: "modifier_tache", cible: T, avant: { priorite: "normale" }, apres: { priorite: "haute" } }] }); expect(conclu().p_reponse).toMatch(/^Commence par le rapport\.\n\n1 proposition n'était pas possible/);
    // Rien d'autre n'est écrit : la personne doit d'abord confirmer.
    expect(rpc.mock.calls.map(([n]) => n)).toEqual(["reserver_ia", "conclure_ia"]);
  });
  it.each([
    ["refus", () => dit({ reponse: "x", propositions: [] }, { stop_reason: "refusal" }), /ne peut pas répondre/, 900], ["coupée", () => message({ stop_reason: "max_tokens", content: [{ type: "text", text: '{"rep' }] }), /trop longue/, 900],
    ["illisible", () => message({ content: [{ type: "text", text: "bonjour" }] }), /n'a pas pu répondre/, 900], ["vide", () => message({ content: [] }), /n'a pas pu répondre/, 900], ["mauvaise forme", () => dit({ reponse: 3 }), /n'a pas pu répondre/, 900],
    ["surcharge", () => [529, { type: "error", error: { type: "overloaded_error", message: "x" } }], /très demandée/, 0], ["crédit épuisé", () => [400, { type: "error", error: { type: "invalid_request_error", message: "credit" } }], /en pause/, 0], ["clé refusée", () => [401, { type: "error", error: { type: "authentication_error", message: "x" } }], /en pause/, 0],
  ] as [string, () => [number, object], RegExp, number][])("%s : message clair, demande rendue, coût gardé", async (_, r, texte, jetons) => {
    rendre = r; const x = await poser() as { erreur: string }; expect(x.erreur).toMatch(texte); expect(x.erreur).toMatch(/pas comptée/); expect(conclu()).toMatchObject({ p_reponse: null, p_entree: jetons }); expect(aller).not.toHaveBeenCalled();
  });
  it("n'appelle jamais l'IA sans clé, sans question ou sans autorisation de la base", async () => {
    rendre = () => dit({ reponse: "x", propositions: [] }); expect(await poser("   ")).toMatchObject({ erreur: "Écris ta question." }); expect(await poser("x".repeat(1001))).toMatchObject({ erreur: expect.stringContaining("trop long") });
    for (const [code, m] of [["ACCORD_IA", /Active d'abord/], ["QUOTA_IA", /toutes tes demandes/], ["PLAFOND_IA", /mois prochain/], ["TROP_DE_REQUETES", /une heure/], ["autre", /n'a pas pu/]] as const) { rpc.mockResolvedValue({ data: null, error: { message: code } }); expect((await poser() as { erreur: string }).erreur).toMatch(m); }
    vi.stubEnv("ANTHROPIC_API_KEY", ""); rpc.mockClear(); expect(await poser()).toMatchObject({ erreur: expect.stringContaining("en pause") }); expect(rpc).not.toHaveBeenCalled(); expect(appels).toBe(0);
  });
  it("le journal technique ne contient ni la question ni la clé", async () => {
    const l = vi.spyOn(console, "error").mockImplementation(() => {}); rendre = () => [500, { type: "error", error: { type: "api_error", message: "SECRET-Aide" } }]; await poser("Question privée");
    expect(l).toHaveBeenCalled(); expect(JSON.stringify(l.mock.calls)).not.toMatch(/privée|SECRET|essai/);
  });
});

it("confirmer : seuls des rangs valables passent, et chaque erreur dit que rien n'a bougé", async () => {
  const { confirmerPropositions: c } = await import("@/server/assistant");
  for (const x of [[-1], [1.5], [99], ["0"], null, Array(30).fill(0)]) expect(await c(1, x as number[])).toHaveProperty("erreur"); expect(rpc).not.toHaveBeenCalled();
  expect(await c(1, [2, 2, 0])).toEqual({ ok: "C'est enregistré." }); expect(rpc).toHaveBeenLastCalledWith("appliquer_propositions", { p_message: 1, p_choix: [2, 0] }); expect(await c(1, [])).toEqual({ ok: "D'accord, rien ne change." });
  for (const e of [{ message: "A_CHANGE:Rapport" }, { message: "TROP_VIEUX" }, { message: "x", code: "23514" }, { message: "x", code: "42501" }, { message: "LIMITE_ATTEINTE" }]) { rpc.mockResolvedValue({ data: null, error: e }); expect((await c(1, [0])).erreur).toMatch(/Rien n'a été modifié/); }
});
