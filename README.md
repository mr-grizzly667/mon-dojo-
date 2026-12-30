# Mon Dojo

Étapes a, b et c : compte, démarrage, objectifs, missions du jour, import par texte collé, PDF, Word, Excel, CSV ou TXT (10 Mo maximum).

## 1. Essayer tout de suite, sans compte Supabase

Il faut Node.js 20.9 ou plus. Dans le dossier `mon-dojo` :

```powershell
npm install
```
```powershell
npm run demo
```

Ouvre ensuite http://localhost:3000 et crée un compte avec une adresse inventée, par exemple `moi@example.test`.
Les données restent sur cet ordinateur, dans le dossier `.demo`. Supprime ce dossier pour repartir de zéro.
Le mode démo n'envoie aucun e-mail. Il ne doit jamais être mis en ligne. `Ctrl + C` l'arrête.

## 2. Utiliser le vrai Supabase

1. Crée un projet sur https://supabase.com et garde le mot de passe de la base en lieu sûr.
2. Ouvre **SQL Editor**. Colle et exécute `supabase/migrations/0001_socle.sql`, puis `0002_modeles.sql`, `0003_import.sql` et `0004_fichiers.sql`, dans cet ordre et une seule fois chacun. Le dernier crée le stockage privé `programmes`.
3. Dans **Authentication > URL Configuration**, mets `http://localhost:3000` comme Site URL et ajoute `http://localhost:3000/**` aux Redirect URLs.
4. Copie `.env.example` sous le nom `.env.local`. Remplis l'adresse du projet et la clé **publishable**. N'y mets jamais la clé secrète.
5. Lance `npm run dev`.

L'envoi d'e-mails intégré à Supabase est limité et réservé aux essais : inscris-toi avec l'adresse de ton compte Supabase.
Ouvre le lien de confirmation dans le même navigateur que celui de l'inscription.

## 3. Vérifications

| Commande | Rôle |
|---|---|
| `npm test` | Règles de calcul et sécurité de la base |
| `npm run types` | Erreurs de code |
| `npm run build` | Compilation de production (demande `.env.local`) |

## 4. À essayer à la main

- Écrire « Être meilleur » comme objectif : l'app aide à préciser.
- Choisir une date très proche avec un modèle : l'app donne les chiffres et propose des solutions.
- Toucher « J'ai moins de temps aujourd'hui » : elle propose quoi reporter.
- Créer un 4e objectif : il est créé en pause.
- Mettre un objectif en pause : ses missions quittent l'écran du jour, puis reviennent à la reprise.
- Changer les jours ou la durée : les missions à venir changent, pas les missions terminées.

### Import d'un programme

Dans « Nouvel objectif », réponds aux questions, puis choisis « Oui, importer mon programme ». Colle par exemple :

```
Programme de comptabilité
Chapitre 1 : Le bilan
- Lire le cours (1h)
- Exercices 1 à 5
Chapitre 2 : Le résultat (3h)
Chapitre 3 : La TVA
- Sujet complet (4h)
```

- Choisis une date de fin proche : l'app donne les chiffres et 3 solutions.
- Dans l'aperçu, déplace, divise, fusionne ou supprime une mission, puis annule.
- Télécharge le tableau CSV, remplis-le, puis importe-le.
- Importe les fichiers du dossier `exemples` : `planning-bac.pdf`, `anglais.docx`, `sport.xlsx`.
- Importe `exemples/document-scanne.pdf` : l'app explique pourquoi elle ne peut pas le lire.
- Renomme une photo en `.pdf` et importe-la : l'app la refuse.
- Laisse passer un jour : le lendemain, l'app propose de décaler ou de répartir le retard.

## 5. Où trouver quoi

- `src/domain` : règles de calcul, sans base ni réseau
- `src/domain/analyse` : lecture des programmes. `index.ts` est le seul point d'entrée, à remplacer pour ajouter une IA
- `src/server/fichiers` : contrôle et lecture des PDF, Word et Excel
- `src/server` : accès aux données et actions
- `src/app`, `src/components` : écrans
- `supabase/migrations` : tables et règles d'accès
- `dev` : mode démo
