# Architecture

Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, Supabase, Vercel.

| Dossier | Rôle |
|---|---|
| `src/app` | Écrans. `(dojo)` regroupe les pages privées |
| `src/components` | Éléments partagés |
| `src/domain` | Règles de calcul, sans base ni réseau |
| `src/server` | Lecture des données et actions |
| `supabase/migrations` | Tables, droits d'accès et fonctions |
| `dev` | Base locale pour la démo et les essais |

## Choix importants

- **Next.js est gardé** à la place de Vite : le changer obligerait à tout réécrire sans gain.
- **La base décide des droits.** Chaque table a RLS. L'app n'utilise jamais la clé secrète de Supabase.
- **Les objectifs appartiennent à une personne, les projets appartiendront à un espace** (phase 3).
- **Aucune IA n'est branchée.** L'accord de la personne qui gère le projet est nécessaire avant tout service payant.
- **Un nouveau module** prend place dans `src/app`, `src/domain` et `src/server` : on ne déplace pas l'existant.
