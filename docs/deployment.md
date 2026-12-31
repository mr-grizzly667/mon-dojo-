# Mise en ligne

Le guide pas à pas est dans [GUIDE.md](../GUIDE.md).

1. Le code part d'abord sur la branche `etapes`. GitHub lance « Vérifier ».
2. Si une migration est nouvelle, elle est exécutée dans Supabase **avant** le code.
3. Le code part sur `main` seulement quand tout est vert. Vercel met alors le site à jour.

## Retour en arrière

- **Code** : Vercel > Deployments > ancienne version > **Instant Rollback**.
- **Données** : voir « Sauvegarder les données » dans [GUIDE.md](../GUIDE.md#sauvegarder-les-données). Fais une sauvegarde avant chaque migration.

## Site de test

Il faut un **deuxième projet Supabase** : les essais ne doivent jamais toucher les vrais comptes.

1. Dans Supabase, crée un projet `mon-dojo-test`, puis exécute les migrations dans l'ordre.
2. Dans Vercel, ajoute pour **Preview** seulement `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` du projet de test. N'y mets jamais celles du vrai projet.
3. Dans le projet Supabase de test, ajoute l'adresse de test aux **Redirect URLs**.

Chaque envoi sur `etapes` donne ensuite une adresse de test, visible dans Vercel > Deployments.
