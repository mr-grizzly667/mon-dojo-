# Base de données

Les migrations s'exécutent une seule fois, dans l'ordre, de `0001` à `0015`.

## Espaces et rôles (0009)

- `workspaces` : un espace personnel (`personnel_de` rempli) ou une équipe (`personnel_de` vide). Chaque compte reçoit son espace personnel.
- `workspace_members` : qui est dans quel espace, avec quel rôle.
- `audit_logs` : opérations sensibles, sans contenu ni adresse IP. Les lignes de plus d'un an sont effacées.

Ces tables sont en lecture seule pour l'app. Les équipes, invitations et rôles changent par des fonctions contrôlées (voir 0012).

| Rôle | Droits |
|---|---|
| `proprietaire` | Tout, y compris supprimer l'espace |
| `administrateur` | Inviter et gérer les membres et les lecteurs, effacer un commentaire, lire le journal |
| `membre` | Créer et modifier le travail |
| `lecteur` | Lire seulement |

Pour une nouvelle table liée à un espace : colonne `workspace_id`, RLS activée, lecture avec `mes_espaces()`, écriture avec `role_dans(workspace_id)`, et un test avec une personne extérieure.

## Projets (0010)

`projects` contient `tasks` (avec leurs `subtasks`), `milestones` et `activity_logs`. Une tâche ne peut viser qu'un jalon de son projet et un responsable de son espace.

- **Avancement** : une tâche terminée vaut 100 %. Sinon, ses sous-tâches faites comptent jusqu'à 90 %. Le projet prend la moyenne de ses tâches. Le calcul est dans `resume_projets`.
- **Date de fin d'une tâche** : remplie par la base, jamais par l'app.
- **Suppression d'un projet** : par la personne qui l'a créé, un administrateur ou un propriétaire de l'espace. Elle est notée dans le journal.

## Productivité (0011)

- `events` : événements d'un espace, avec ou sans heures, reliés au besoin à une tâche du même espace.
- `targets` et `target_entries` : cibles chiffrées personnelles, par jour, semaine, mois, trimestre ou année. Une cible `manuel` additionne ses saisies ; les autres se calculent depuis l'activité réelle. Le temps se garde en minutes.
- `focus_sessions` : séances libres personnelles. Écriture par `noter_concentration` et `supprimer_concentration` seulement, car le temps s'ajoute aussi à la tâche. L'identifiant vient de l'appareil : un second envoi ne crée pas de doublon.
- `activite_par_jour(de, a)` : seule source des statistiques et des cibles automatiques.

## Collaboration (0012)

- `workspace_invites` : un lien sert une fois, pendant 7 jours. Seul un propriétaire crée et voit un lien d'administrateur. Les liens d'une personne disparaissent quand elle perd le droit d'inviter.
- `mes_equipes()` : seule source des prénoms des membres. Aucune autre donnée du profil ne sort.
- `retirer_membre` : coupe l'accès, libère les tâches à finir et garde le travail. Une équipe garde toujours un propriétaire.
- `task_comments` : l'auteur est rempli par la base. `@Prénom` prévient la personne.
- `deplacer_projet` : change un projet d'espace avec tout son contenu. Les événements liés restent dans leur espace et perdent leur lien.
- `notifications` : écrites par la base seulement, effacées après 60 jours, 200 au plus par personne pour l'activité d'équipe. `preparer_avis` ajoute les échéances, retards, rappels d'événements et le résumé du lundi, jamais deux fois grâce à `cle`.
- `declencher_rappels` : appelée toutes les 5 minutes. Elle contient l'adresse du site.

## Assistant IA (0013)

- `profiles.ia_accord_le` : vide au départ. `accorder_ia(oui)` le change ; le retirer efface les conversations.
- `ai_settings` : une ligne, invisible pour l'app. `plafond_mois` (5 000 000 millionièmes de dollar, soit 5 $ pour tout le site), `modele`, ses deux prix et `actif`. Le plafond et l'interrupteur se changent dans l'administration, le modèle dans SQL Editor. Le quota par personne vient de son offre.
- `ai_usage` : une ligne par demande, sans contenu. `reserver_ia` vérifie accord, quota et plafond, puis met de côté le coût le plus haut. `conclure_ia` note le vrai coût. Un échec est rendu à la personne, dans la limite de deux fois son quota.
- `ai_conversations` et `ai_messages` : lisibles par leur auteur seulement, écrites par `conclure_ia`, effacées après 90 jours sans message. Ce nettoyage se fait à la demande suivante de la personne.
- `appliquer_propositions(message, choix)` : applique les lignes cochées avec les droits de la personne, toutes ou aucune. Elle refuse si l'élément a changé, si une date est passée ou après 3 jours.

Changer de modèle, par exemple pour Sonnet (2 $ et 10 $ par million de jetons) :

```sql
update public.ai_settings set modele = 'claude-sonnet-5-6', prix_entree = 2000000, prix_sortie = 10000000;
```

Voir la dépense du mois, en dollars :

```sql
select count(*) demandes, sum(cout) / 1000000.0 dollars from public.ai_usage where cree_le >= date_trunc('month', now());
```

## Offres et administration (0014)

- `plans` : les trois offres, leurs prix et leurs limites. Lisible par tous, modifiable dans l'administration.
- `subscriptions` : l'offre d'une personne, ses places et son dernier jour. Sans ligne, ou après ce jour, c'est l'offre gratuite. Les comptes créés avant la migration ont Premium pendant 3 mois.
- Un projet compte pour l'offre du propriétaire de son espace. Une équipe suit l'offre de son propriétaire, et une personne présente dans plusieurs de ses équipes prend une seule place.
- `offre_projets` et `offre_equipes` : refusent l'ajout au-delà de la limite. Seuls les projets actifs comptent.
- `offer_requests` : une demande en attente au plus par personne.
- `admins` : se remplit seulement dans SQL Editor. `exiger_admin` ouvre chaque fonction `admin_…`.
- Les fonctions `admin_…` donnent des nombres, jamais un titre, une note ou une conversation. Seule exception : les messages joints à un signalement.
- `profiles.suspendu_le` : le déclencheur `suspension`, posé sur chaque table, refuse toute écriture d'un compte suspendu. L'export et la suppression du compte restent possibles. **Une nouvelle table doit recevoir ce déclencheur** ; un test le vérifie.

## Mode Extrême (0015)

- `challenges` : un défi par ligne, lisible par son auteur, écrit seulement par `commencer_defi`, `gagner_defi` et `abandonner_defi`.
- La base mesure le temps : un défi est gagné seulement si la durée de la mission, notée au départ, est vraiment passée.
- Un seul défi en cours par personne, un seul bonus par mission, deux bonus par jour. Le bonus ne compte que si la mission est terminée.
- La sortie de l'écran est vue par l'appareil, pas par la base. Une personne qui appelle la base directement peut donc attendre le temps sans rester sur l'écran.

## Limites

100 objectifs par personne, 60 étapes et 5 000 missions par objectif, 20 fichiers en attente de lecture. 200 projets par espace en tout, 1 000 tâches et 50 jalons par projet, 50 sous-tâches par tâche. 5 000 événements par espace, 50 cibles par personne, 5 000 saisies par cible, 50 000 séances libres par personne. 20 équipes par personne, 50 personnes et 20 invitations en attente par équipe, 500 commentaires par tâche. Elles sont vérifiées par la base.

## Limite connue

Le mot de passe est redemandé par l'app avant de le changer ou de supprimer le compte. Quelqu'un qui volerait une session ouverte pourrait encore appeler Supabase directement. Activer « Secure password change » dans Supabase réduit ce risque.

## Avertissements du « Security Advisor »

Supabase affiche 0 erreur et environ 67 avertissements. Ils ont été relus un par un le 31 décembre 2026 :

| Avertissement | Pourquoi c'est voulu |
|---|---|
| Fonctions `SECURITY DEFINER` appelables par une personne connectée | C'est le chemin prévu : elles vérifient d'abord la personne (`auth.uid()`), son rôle dans l'équipe ou son droit d'administration. Toutes ont un `search_path` fixe |
| `prendre_rappels`, `prendre_avis`, `oublier_appareils` appelables sans compte | Le serveur les appelle pour envoyer les rappels. Elles ne font rien sans un jeton secret, valable peu de temps |
| `pg_net` dans le schéma public | Emplacement choisi par Supabase, nécessaire aux rappels |
| Tables protégées sans règle d'accès (information) | Fermées à tout le monde : seules les fonctions ci-dessus les lisent |

`tests/base.test.ts` refuse une nouvelle table sans protection ou une nouvelle fonction ouverte aux visiteurs.
