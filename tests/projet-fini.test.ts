import { expect, it } from "vitest";
import { toutFait } from "@/domain/projet/fini";

it("un projet est fini quand toutes ses tâches le sont, jamais quand il n'en a aucune", () => {
  expect([null, undefined, { total: 0, terminees: 0 }, { total: 2, terminees: 1 }, { total: 2, terminees: 2 }].map(toutFait)).toEqual([false, false, false, false, true]);
});
