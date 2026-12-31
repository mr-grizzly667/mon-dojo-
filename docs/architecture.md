# Architecture

Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, Supabase, Vercel.

| Dossier | Rôle |
|---|---|
| `src/app` | Écrans. `(dojo)` regroupe les pages privées |
| `src/components` | Éléments partagés |
| `src/domain` | Règles de calcul, sans base ni réseau |
| `src/server` | Lecture des données et actions |
| `supabase/migrations` | Tables, droits d'accès et fonctions |
| `dev` | Base locale pour la démo et les essais, sauvegarde |
| `tests` | Règles de calcul et sécurité de la base |
| `e2e` | Parcours complets dans un navigateur, avec contrôle d'accessibilité |

## Choix importants

- **Next.js est gardé** à la place de Vite : le changer obligerait à tout réécrire sans gain.
- **La base décide des droits.** Chaque table a RLS. L'app n'utilise jamais la clé secrète de Supabase.
- **Les objectifs appartiennent à une personne, les projets à un espace**.
- **Une seule source pour les chiffres.** Statistiques et cibles lisent `activite_par_jour`, calculée sur les données réelles.
- **Une notification, un seul texte** (`src/domain/equipe/avis.ts`), dans l'app comme sur l'écran verrouillé. La pastille du menu se compte en arrière-plan par `/api/avis`.
- **Un seul minuteur** (`src/components/useChrono.ts`) sert aux missions et à la concentration libre.
- **L'IA propose, la personne décide.** `src/domain/assistant` calcule d'abord priorités, retards et bilans sans IA (`regles.ts`), prépare ce qui part (`contexte.ts`), puis vérifie chaque proposition (`propositions.ts`). `src/server/ia.ts` est le seul fichier qui appelle Anthropic. Rien n'est modifié avant la confirmation, et la base applique tout ou rien.
- **L'app marche sans IA.** Sans `ANTHROPIC_API_KEY`, ou quand une limite est atteinte, les conseils calculés restent là.
- **Pendant `npm run essai`, l'IA est fausse** (`dev/fausse-ia.mjs`) : ses réponses commencent par « [Réponse d'essai, sans vraie IA] » et ne coûtent rien.
- **Les limites d'une offre sont dans la base** (`plans`), vérifiées à l'ajout seulement. Dépasser une limite n'efface rien et ne bloque ni la lecture, ni la modification, ni l'export.
- **L'administration est à part** : `src/app/administration`, avec ses propres lectures et actions. L'entrée est décidée par la base (`est_admin`) : nom dans `admins` et code du téléphone de moins de 12 heures. Chaque changement est noté dans `admin_logs`.
- **Aucun paiement dans l'app.** Une offre se donne à la main. Un prestataire de paiement pourra plus tard remplir la même table `subscriptions`.
- **Un nouveau module** prend place dans `src/app`, `src/domain` et `src/server` : on ne déplace pas l'existant.

## Adresses

`src/domain/acces.ts` range chaque premier mot d'adresse dans « public » ou « privé ». Une page privée renvoie un visiteur vers l'accueil public. Une adresse inconnue affiche « Cette page n'existe pas ». Un test refuse un nouveau dossier de `src/app` qui n'est pas rangé.

## Vitesse

La base Supabase est en Irlande (`eu-west-1`). `vercel.json` place le site à Dublin (`dub1`), dans la même région : chaque lecture évite un aller-retour vers l'Amérique. Si la base change de région, change aussi cette ligne.
