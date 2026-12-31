import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRIVES, PUBLICS, acces } from "@/domain/acces";

describe("adresses publiques et privées", () => {
  it("chaque dossier de src/app est rangé une seule fois, et rien d'autre", () => {
    const dossiers = (d: string) => readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
    const vrais = dossiers("src/app").flatMap((n) => (n.startsWith("(") ? dossiers(`src/app/${n}`) : n));
    expect([...PUBLICS, ...PRIVES].filter((n) => !n.includes(".")).sort()).toEqual(vrais.sort());
  });
  it("protège l'app, ouvre le site public et reconnaît une adresse inconnue", () => {
    for (const c of ["/", "/projets", "/projets/1", "/administration/journal", "/api/export", "/nouveau-mot-de-passe"]) expect(acces(c), c).toBe("prive");
    for (const c of ["/tarifs", "/api/rappels", "/invitation/ABC", "/robots.txt"]) expect(acces(c), c).toBe("public");
    for (const c of ["/inconnu", "/tarifss", "/projetsx/1"]) expect(acces(c), c).toBe("absent");
  });
});
