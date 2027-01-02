/** Toutes les tâches sont faites. Un projet sans tâche n'est pas fini : il n'a pas commencé. */
export const toutFait = (r: { total: number; terminees: number } | null | undefined) => !!r && r.total > 0 && r.terminees === r.total;
