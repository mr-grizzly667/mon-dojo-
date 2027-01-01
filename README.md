# Mon Dojo

Étapes a à g : compte, démarrage, objectifs, missions du jour, évolution, ceintures, binôme, rappels, import par texte collé, PDF, Word, Excel, CSV ou TXT (10 Mo maximum).

Pour mettre le site en ligne pas à pas, lis [GUIDE.md](GUIDE.md).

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
2. Ouvre **SQL Editor**. Colle et exécute `supabase/migrations/0001_socle.sql`, puis `0002_modeles.sql`, `0003_import.sql`, `0004_fichiers.sql`, `0005_progression.sql`, `0006_binome.sql`, `0007_rappels.sql`, `0008_compte.sql`, `0009_espaces.sql`, `0010_projets.sql`, `0011_productivite.sql`, `0012_collaboration.sql`, `0013_assistant.sql`, `0014_offres.sql`, `0015_mode_extreme.sql` et `0016_rappels_retour.sql`, dans cet ordre et une seule fois chacun. Pour une mise à jour, exécute seulement les nouveaux fichiers, **avant** de mettre le code en ligne.
3. Dans **Authentication > URL Configuration**, mets `http://localhost:3000` comme Site URL et ajoute `http://localhost:3000/**` aux Redirect URLs.
4. Copie `.env.example` sous le nom `.env.local`. Remplis l'adresse du projet et la clé **publishable**. N'y mets jamais la clé secrète.
5. Lance `npm run dev`.

L'envoi d'e-mails intégré à Supabase est limité et réservé aux essais : inscris-toi avec l'adresse de ton compte Supabase.
Ouvre le lien de confirmation dans le même navigateur que celui de l'inscription.

## 3. Vérifications

| Commande | Rôle |
|---|---|
| `npm test` | Règles de calcul et sécurité de la base |
| `npm run parcours` | Parcours complets dans Chrome, sur téléphone, tablette et ordinateur, avec un contrôle d'accessibilité. Lance `npm run build` avant, et arrête la démo |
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

### Évolution et ceintures

- Termine les missions de la première étape sans valider son critère : aucune ceinture n'arrive.
- Valide ensuite l'étape dans la page de l'objectif : Sensei Kaze fête ta ceinture.
- Ouvre « Évolution » : série, avance ou retard, calendrier du mois et temps par semaine.
- Laisse passer un jour prévu : le joker protège ta série une fois par semaine.
- Dans la page de l'objectif, crée une carte à partager, avec ou sans le nom de l'objectif.

### Binôme

`npm run essai` lance l'app sur une base jetable avec deux comptes : `awa@exemple.test` et `koffi@exemple.test`, mot de passe `essai-dojo-1`.
Ouvre `http://awa.localhost:3000` et `http://koffi.localhost:3000` pour jouer les deux personnes à la fois.

- Avec Awa, crée une invitation. Ouvre le lien avec Koffi, puis accepte.
- Rien n'est partagé au départ : coche un objectif de chaque côté.
- Envoie un encouragement : il apparaît sur l'accueil de l'autre, et dans la discussion en 20 secondes au plus.
- Permets la copie du programme : l'autre peut le suivre à partir d'aujourd'hui.
- Bloque l'autre personne : elle ne peut plus t'inviter.

Les signalements se lisent dans Supabase, table `reports`.

### Rappels et bilan

1. Lance `npm run cle-rappels` : une clé privée est créée dans `.env.local`.
2. Copie la valeur de `VAPID_PRIVATE_KEY` dans Vercel, réglage **Secret**, puis redéploie. Ne la change plus : tous les appareils perdraient leurs rappels.
3. Dans Supabase, exécute `supabase/planifier-rappels.sql` après avoir vérifié l'adresse du site dans `0012_collaboration.sql`.

## Assistant IA (facultatif)

Sans clé, la page Sensei Kaze montre les conseils calculés par le site. Pour brancher l'IA, suis « Brancher l'IA » dans [GUIDE.md](GUIDE.md). Le quota de chaque offre et le plafond du site se règlent dans l'administration.

## Offres et administration

Il n'y a aucun paiement automatique. Une personne envoie une demande depuis Plus > Mon offre, tu reçois l'argent toi-même, puis tu donnes l'offre dans `/administration`. Pour ouvrir l'administration la première fois, suis « Ouvrir l'administration » dans [GUIDE.md](GUIDE.md).
4. Dans l'app, ouvre Profil > Régler mes rappels, active l'appareil, puis touche « Envoyer un essai ».

- Choisis une heure proche : le rappel arrive 5 minutes plus tard au plus.
- Aucun rappel un jour de repos, en pause, ou quand la mission est faite.
- Après 3 jours sans séance, l'accueil propose de reprendre avec 12 minutes.
- Le dimanche et le lundi, l'accueil propose le bilan de la semaine.

### Assistant IA

`npm run essai` lance une fausse IA, gratuite, avec les comptes écrits dans `dev/essai.mjs`. `SANS_IA=1 npm run essai` montre l'app sans clé.

- Ouvre Plus > Sensei Kaze, active l'IA, demande un planning, coche deux lignes et enregistre.
- Écris « panne », « refus », « longue » ou « credit » dans la question : chaque message doit être clair, et la demande n'est pas comptée.

### Offres et administration

`npm run essai` crée aussi `ama@exemple.test`, qui administre le site d'essai.

- Avec Awa, crée un 6e projet actif : l'app refuse, et tout le reste marche encore. Envoie une demande d'offre.
- Avec Ama, ouvre `/administration`, relie un téléphone, réponds à la demande, puis lis le journal.
- Avec Awa ou Koffi, ouvre `/administration` : la page n'existe pas.

### Hors ligne et compte

Le mode hors ligne marche sur le site en ligne, pas avec `npm run dev` ni `npm run demo`.

- Ouvre l’accueil avec du réseau, attends quelques secondes, puis passe en mode avion.
- Coche une mission : elle part toute seule au retour du réseau.
- Dans Profil, télécharge tes données.
- Avec un compte d’essai, supprime le compte : la reconnexion est refusée.

## 5. Où trouver quoi

- `src/domain` : règles de calcul, sans base ni réseau
- `src/domain/analyse` : lecture des programmes. `index.ts` est le seul point d'entrée, à remplacer pour ajouter une IA
- `src/domain/progression` : série, joker, points, ceintures, avance ou retard
- `src/server/fichiers` : contrôle et lecture des PDF, Word et Excel
- `src/server` : accès aux données et actions
- `src/app`, `src/components` : écrans
- `supabase/migrations` : tables et règles d'accès
- `e2e` : parcours complets dans un navigateur
- `dev` : mode démo, base d'essai et sauvegarde
