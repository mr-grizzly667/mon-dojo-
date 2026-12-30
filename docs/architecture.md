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
- **Les objectifs appartiennent à une personne, les projets à un espace**.
- **Une seule source pour les chiffres.** Statistiques et cibles lisent `activite_par_jour`, calculée sur les données réelles.
- **Une notification, un seul texte** (`src/domain/equipe/avis.ts`), dans l'app comme sur l'écran verrouillé. La pastille du menu se compte en arrière-plan par `/api/avis`.
- **Un seul minuteur** (`src/components/useChrono.ts`) sert aux missions et à la concentration libre.
- **Aucune IA n'est branchée.** L'accord de la personne qui gère le projet est nécessaire avant tout service payant.
- **Un nouveau module** prend place dans `src/app`, `src/domain` et `src/server` : on ne déplace pas l'existant.
