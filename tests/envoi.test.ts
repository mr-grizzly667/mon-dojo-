import { beforeEach, expect, it, vi } from "vitest";

const rpc = vi.fn(), envoyer = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));
vi.mock("@/server/push", () => ({ envoyer, etatCle: () => "ok" }));

const JETON = "0".repeat(72), appareil = (n: string) => ({ endpoint: `https://fcm.googleapis.com/${n}`, p256dh: "p", auth: "a" });
const rappel = [{ jour: "2027-01-04", missions: [{ objectif: "Sport", titre: "Courir", minutes: 30 }], appareils: [appareil("a")] }];
const avis = [{ appareils: [appareil("a"), appareil("b")], avis: [{ type: "tache_confiee", titre: "Logo", acteur: "Awa", equipe: "E", workspace_id: "e", project_id: "p", task_id: "t", event_id: null, donnees: {} }] }];
const appeler = async (jeton: string) => { const { POST } = await import("@/app/api/rappels/route"); const r = await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ jeton }) })); return [r.status, await r.json()]; };
const repondre = (r: Record<string, unknown>) => rpc.mockImplementation(async (nom: string) => r[nom] ?? { data: null, error: null });
beforeEach(() => { rpc.mockReset(); envoyer.mockReset(); envoyer.mockResolvedValue("ok"); });

it("envoie les rappels de missions et les notifications, et oublie un appareil perdu une seule fois", async () => {
  repondre({ prendre_rappels: { data: rappel, error: null }, prendre_avis: { data: avis, error: null } });
  envoyer.mockImplementation(async (a: { endpoint: string }) => (a.endpoint.endsWith("a") ? "perdu" : "ok"));
  expect(await appeler(JETON)).toEqual([200, { envoyes: 1, perdus: 1 }]);
  expect(envoyer.mock.calls.map(([a, n]) => [a.endpoint.at(-1), n.titre, n.url])).toEqual([["a", expect.stringContaining("pour avancer"), "/"], ["a", "Awa t'a confié une tâche", "/projets/p/taches/t"], ["b", "Awa t'a confié une tâche", "/projets/p/taches/t"]]);
  expect(rpc).toHaveBeenLastCalledWith("oublier_appareils", { p_jeton: JETON, p_endpoints: [appareil("a").endpoint] });
});
it("après une absence, le rappel envoyé propose 12 minutes", async () => {
  repondre({ prendre_rappels: { data: [{ ...rappel[0], retour: true }], error: null } });
  expect(await appeler(JETON)).toEqual([200, { envoyes: 1, perdus: 0 }]); expect(envoyer.mock.calls[0][1].titre).toBe("12 minutes pour reprendre");
});
it("une panne des notifications ne bloque pas les rappels", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  repondre({ prendre_rappels: { data: rappel, error: null }, prendre_avis: { data: null, error: { message: "absente" } } });
  expect(await appeler(JETON)).toEqual([200, { envoyes: 1, perdus: 0 }]);
});
it("refuse un laissez-passer faux ou déjà utilisé, sans rien envoyer", async () => {
  repondre({}); expect((await appeler("faux"))[0]).toBe(403); expect(rpc).not.toHaveBeenCalled();
  expect((await appeler(JETON))[0]).toBe(403); expect(rpc).toHaveBeenCalledTimes(1); expect(envoyer).not.toHaveBeenCalled();
});
