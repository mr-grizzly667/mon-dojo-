# Base de données

Les migrations s'exécutent une seule fois, dans l'ordre, de `0001` à `0009`.

## Espaces et rôles (0009)

- `workspaces` : un espace personnel (`personnel_de` rempli) ou une équipe (`personnel_de` vide). Chaque compte reçoit son espace personnel.
- `workspace_members` : qui est dans quel espace, avec quel rôle.
- `audit_logs` : opérations sensibles, sans contenu ni adresse IP. Les lignes de plus d'un an sont effacées.

Ces tables sont en lecture seule pour l'app. Les invitations et changements de rôle arriveront en phase 5, par des fonctions contrôlées.

| Rôle | Droits prévus |
|---|---|
| `proprietaire` | Tout, y compris supprimer l'espace |
| `administrateur` | Gérer les membres et lire le journal |
| `membre` | Créer et modifier le travail |
| `lecteur` | Lire seulement |

Pour une nouvelle table liée à un espace : colonne `workspace_id`, RLS activée, lecture avec `mes_espaces()`, écriture avec `role_dans(workspace_id)`, et un test avec une personne extérieure.

## Limites

100 objectifs par personne, 60 étapes et 5 000 missions par objectif, 20 fichiers en attente de lecture. Elles sont vérifiées par la base.

## Limite connue

Le mot de passe est redemandé par l'app avant de le changer ou de supprimer le compte. Quelqu'un qui volerait une session ouverte pourrait encore appeler Supabase directement. Activer « Secure password change » dans Supabase réduit ce risque.
