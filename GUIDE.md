# Guide pour débutant : mettre Mon Dojo en ligne

Trois services gratuits travaillent ensemble :

- **GitHub** garde le code.
- **Supabase** garde les comptes et les données.
- **Vercel** affiche le site.

Ton site : https://mon-dojo-smoky.vercel.app

## A. Ce qu'il te reste à faire

### 1. Allumer les rappels (5 minutes)

La clé privée est déjà créée sur ton ordinateur. Personne d'autre ne doit la voir.

1. Dans le dossier `mon-dojo`, ouvre le fichier `.env.local` avec le Bloc-notes.
2. Trouve la ligne `VAPID_PRIVATE_KEY=`. Copie seulement ce qui suit le signe `=`.
3. Sur https://vercel.com, ouvre ton projet, puis **Settings > Environment Variables**.
4. Ajoute une variable. Nom : `VAPID_PRIVATE_KEY`. Valeur : ce que tu as copié. Coche **Production**, puis enregistre.
5. Va dans **Deployments**. Sur la première ligne, ouvre le menu **…** et choisis **Redeploy**.
6. Dans Mon Dojo : **Profil > Régler mes rappels > Activer les rappels**, puis **Envoyer un essai**.

Garde toujours la même clé. Si tu la changes, chaque personne devra réactiver ses rappels.

### 2. Permettre à tout le monde de s'inscrire

Sans service d'envoi, Supabase n'envoie des e-mails qu'aux membres de ton projet. Les autres personnes ne recevront pas leur lien de confirmation.

1. Crée un compte chez un service d'envoi d'e-mails, par exemple Brevo ou Resend.
2. Suis ses étapes pour valider ton adresse ou ton nom de domaine.
3. Note ses réglages **SMTP** : serveur, port, identifiant, mot de passe.
4. Dans Supabase, ouvre **Authentication > Emails > SMTP Settings**. Active l'envoi personnalisé et remplis les cases.
5. Inscris-toi avec une autre adresse pour vérifier que l'e-mail arrive.

### 3. Afficher une adresse de contact (conseillé)

Dans Vercel, ajoute ces variables, puis redéploie :

| Variable | Où elle s'affiche |
|---|---|
| `CONTACT_EMAIL` | Pages Contact et Confidentialité. Choisis une adresse que tu acceptes de rendre publique |
| `RESPONSABLE` | Conditions d'utilisation : ton nom ou celui de ton entreprise |
| `PAYS` | Conditions d'utilisation : le pays dont la loi s'applique |

Avant de vendre une offre, fais relire la page **Conditions** par une personne compétente.

## B. Installer l'app sur un téléphone

- **Android (Chrome)** : ouvre le site, puis **Profil > Installer**.
- **iPhone (Safari)** : touche le bouton de partage, puis **Sur l'écran d'accueil**. Ouvre ensuite l'app depuis cette icône. Sans cela, iPhone ne permet pas les rappels. Il faut iOS 16.4 ou plus.

Ouvre l'app une fois avec du réseau. Tes missions du jour marcheront ensuite sans connexion.

## C. Changer quelque chose plus tard

1. Modifie le code, puis vérifie-le :

```powershell
npm test
```
```powershell
npm run types
```
```powershell
npm run build
```

2. S'il y a un nouveau fichier dans `supabase/migrations`, exécute-le **d'abord** dans Supabase, menu **SQL Editor**. Chaque fichier s'exécute une seule fois.
3. Envoie ensuite le code sur la branche `main` de GitHub. Vercel met le site à jour tout seul, en une minute environ.

Si la nouvelle version a un problème : Vercel > **Deployments**, choisis l'ancienne version, menu **…**, puis **Instant Rollback**.

## D. Tout refaire depuis zéro

1. **Supabase** : crée un projet. Dans **SQL Editor**, exécute les fichiers de `supabase/migrations` dans l'ordre, de `0001` à `0014`.
2. **GitHub** : crée un dépôt et envoie le code. Le fichier `.env.local` ne part jamais : c'est voulu.
3. **Vercel** : **Add New > Project**, choisis le dépôt, puis ajoute ces variables.

| Nom | Où trouver la valeur |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase > Project Settings > Data API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase > Project Settings > API Keys, clé **publishable** |
| `NEXT_PUBLIC_SITE_URL` | l'adresse du site, sans `/` à la fin |
| `VAPID_PRIVATE_KEY` | `npm run cle-rappels`, puis le fichier `.env.local` |

4. **Supabase > Authentication > URL Configuration** : mets l'adresse du site dans **Site URL**. Ajoute la même adresse suivie de `/**` dans **Redirect URLs**.
5. **Rappels** : dans `0012_collaboration.sql`, vérifie l'adresse du site dans `declencher_rappels`. Puis exécute `supabase/planifier-rappels.sql` dans **SQL Editor**.

N'utilise jamais la clé **secret** de Supabase : l'app n'en a pas besoin.

## E. En cas de problème

| Ce que tu vois | Quoi faire |
|---|---|
| « Internal Server Error » | Vérifie les variables dans Vercel, puis redéploie. |
| « Les notifications ne sont pas encore disponibles » | La clé `VAPID_PRIVATE_KEY` manque, ou tu n'as pas redéployé. |
| L'essai arrive, mais pas le rappel du jour | Vérifie l'heure choisie. Il n'y a pas de rappel un jour de repos, ni quand la mission est faite. |
| Pas d'e-mail de confirmation | Regarde les indésirables, puis la partie A.2. |
| Le lien de l'e-mail a expiré | Demande un nouveau lien avec « Mot de passe oublié ». |
| Le site ne répond plus après une longue absence | Supabase met en pause les projets gratuits inactifs. Ouvre ton projet et réactive-le. |

Pour lire les signalements entre binômes : Supabase > **Table Editor** > `reports`.

## Sauvegarder les données

L'offre gratuite de Supabase ne fait **aucune sauvegarde**. Fais-en une chaque semaine, et avant chaque migration.

### La première fois

1. Dans Supabase, ouvre ton projet et clique sur **Connect**. Choisis **Direct**, puis **Session pooler**, et copie le lien.
2. Dans le fichier `.env.local`, écris `SAUVEGARDE_LIEN=` suivi de ce lien. Enlève `:[YOUR-DATABASE-PASSWORD]`.
3. Mot de passe de la base oublié ? Supabase > **Database** > **Settings** > **Reset database password**. Le site ne s'en sert pas : il continue de marcher.

### Faire une sauvegarde

```powershell
npm run sauvegarde
```

Écris le mot de passe de la base. Il reste invisible. L'outil copie la base sans rien y changer, la remet dans une base d'essai pour vérifier la copie, puis affiche **SAUVEGARDE RÉUSSIE**.

- Le fichier va dans `Documents\Sauvegardes Mon Dojo`.
- Il contient les données de tout le monde : garde-le pour toi. Copie-le aussi sur une clé USB rangée en lieu sûr.
- Les copies de plus de 30 jours sont effacées de ce dossier à chaque sauvegarde réussie, comme promis dans la page Confidentialité. Efface aussi celles de la clé USB.
- Si une personne supprime son compte, ne remets pas ses données après une restauration.

### Remettre une sauvegarde

À faire seulement si le projet Supabase est perdu ou abîmé. L'outil refuse une base qui contient déjà des comptes.

1. Crée un **nouveau** projet Supabase, région **Ireland**. Exécute toutes les migrations dans l'ordre (partie D).
2. Lance la commande avec le nom de ton fichier, puis colle le lien du nouveau projet :

```powershell
npm run sauvegarde -- restaurer "C:\chemin\vers\mon-dojo-2026-12-31-180000.json.gz"
```

3. Refais les réglages Supabase de la partie D (adresses, e-mails, rappels), change les deux clés Supabase dans Vercel, puis redéploie.
4. Chacun se reconnecte avec son mot de passe habituel. Avant une vraie urgence, entraîne-toi une fois sur un projet de test.

## Brancher l'IA (facultatif et payant)

L'app marche sans cette étape.

1. Crée un compte sur [platform.claude.com](https://platform.claude.com). Vérifie d'abord que ton pays est accepté.
2. Dans **Billing**, achète le plus petit crédit. Laisse la recharge automatique désactivée.
3. Dans **Limits**, fixe une dépense maximale par mois.
4. Dans **API Keys**, crée une clé. Ne l'envoie à personne.
5. Dans Vercel, ajoute la variable `ANTHROPIC_API_KEY` avec cette clé. Coche **Production** et choisis **Secret**, puis redéploie.

Le site a aussi ses propres limites : un nombre de demandes par personne selon l'offre, et 5 $ pour tout le site, chaque mois. Tu les changes dans l'administration.

## Ouvrir l'administration

À faire une seule fois, après la mise en ligne de la migration `0014`.

1. Crée ton compte dans l'app, avec un mot de passe long que tu n'utilises nulle part ailleurs.
2. Dans Supabase, ouvre **SQL Editor** et exécute ceci avec ton adresse :

```sql
insert into public.admins (user_id) select id from auth.users where email = 'ton-adresse@example.com';
```

3. **Tout de suite après**, ouvre `/administration` sur ton site et touche « Relier mon téléphone ». Tant que ce n'est pas fait, une personne qui a ton mot de passe pourrait relier le sien à ta place.
4. Scanne l'image avec Google Authenticator ou Microsoft Authenticator, puis écris le code affiché.

Le code est redemandé au bout de 12 heures. L'adresse n'est montrée à personne d'autre : un compte ordinaire voit « Cette page n'existe pas ».

### Vendre une offre

1. La personne envoie sa demande depuis Plus > Mon offre. Tu reçois une notification.
2. Tu lui réponds par e-mail et tu reçois l'argent toi-même.
3. Dans sa fiche, choisis l'offre et le dernier jour, puis enregistre. Elle est prévenue.

Rien ne se renouvelle tout seul. Le texte « Comment payer » se règle dans **Offres et réglages** : n'y mets jamais de code secret.

**Avant ton premier client payant** : l'offre gratuite de Vercel interdit l'usage commercial, il faut passer à l'offre Pro. Renseigne-toi aussi sur les règles et les impôts de ton pays.

### Téléphone perdu

Exécute ceci dans **SQL Editor** avec ton adresse, puis relie ton nouveau téléphone tout de suite :

```sql
delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'ton-adresse@example.com');
```

### Retirer un administrateur

```sql
delete from public.admins where user_id = (select id from auth.users where email = 'son-adresse@example.com');
```
