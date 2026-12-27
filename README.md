# <img src="frontend/public/logo.svg" width="36" alt=""> Nexus

[![Tests](../../actions/workflows/tests.yml/badge.svg)](../../actions/workflows/tests.yml)

Application de chat en temps réel : messages privés, groupes, messages vocaux, photos et fichiers. Le bouton **Essayer la démo** permet de la découvrir sans créer de compte.

![Une discussion dans Nexus](docs/apercu.png)

## Fonctions

- **Messages** : texte, vocaux, images et fichiers, réactions, réponses, transfert, modification, suppression, recherche, messages importants
- **Statuts** : une coche (envoyé), deux coches (reçu), deux coches bleues (lu), en ligne, en train d'écrire ou d'enregistrer un vocal
- **Notifications** même quand Nexus est fermé, avec mise en sourdine par conversation
- **Appli installable** sur téléphone et ordinateur
- **Groupes** de 100 personnes maximum, avec photo, description et administrateurs
- **Vie de groupe** : sondages en direct, mentions `@pseudo`, message épinglé, invitation par lien ou QR code
- **Français et anglais** : langue du navigateur, ou au choix dans les réglages
- **Messages éphémères**, effacés après 24 heures ou 7 jours
- **Aperçu des liens** partagés, couleur et fond au choix pour chaque conversation
- **Sécurité** : double authentification (application et codes de secours), appareils connectés à déconnecter à distance
- **Médias partagés** : photos, fichiers et vocaux de chaque conversation au même endroit
- **Confidentialité** : présence et confirmations de lecture masquables, suppression du compte
- **Au doigt** : appui long pour les actions, glissement pour répondre
- **Comptes** : profil, photo, mot de passe oublié par code à 6 chiffres, blocage d'une personne
- **Démo** : un compte temporaire par visiteur, supprimé après 24 heures et isolé des vrais comptes

## Technologies

| Partie | Outils |
| --- | --- |
| Interface (`frontend/`) | React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query, Zustand, Font Awesome |
| API (`backend/`) | Laravel 13, Sanctum, PHPUnit |
| Temps réel | Laravel Echo, avec Pusher en ligne ou Laravel Reverb en local |
| Notifications | Web Push (chiffrement RFC 8291, clés VAPID) |
| Données et fichiers | Supabase (PostgreSQL et Storage) |
| Hébergement | Vercel, avec une tâche quotidienne qui fait le ménage et garde la base active |
| Qualité | 86 tests PHPUnit (SQLite et PostgreSQL), lancés par GitHub Actions à chaque envoi |

## Installation

Il faut **PHP 8.3 ou plus** (extensions `curl`, `fileinfo`, `mbstring`, `openssl`, `pdo_pgsql`, `pdo_sqlite`, `zip`, et `gd` pour les tests), **Composer**, **Node.js 22.12 ou plus** et **Git**.

1. **Supabase** : crée un projet, puis un bucket privé. Note l'adresse du *Transaction pooler* (port 6543) et une clé d'accès S3. Désactive *Data API*.
2. **Pusher** : crée une application *Channels*, cluster `eu`, et active *Enable client events*.
3. **Gmail** : active la validation en deux étapes, puis crée un [mot de passe d'application](https://myaccount.google.com/apppasswords) pour l'envoi des codes.
4. Lance `npm run setup`, puis remplis le haut de `backend/.env`.
5. Lance `npm run db`, puis `npm run dev`, et ouvre <http://localhost:5173>.

| Commande | Rôle |
| --- | --- |
| `npm run setup` | Installe tout, crée `backend/.env` et les clés |
| `npm run upgrade` | Après une mise à jour du code : paquets et nouvelles lignes de `.env` |
| `npm run db` | Crée ou met à jour les tables |
| `npm run check` | Essaie la base, les fichiers, le temps réel, les notifications et les e-mails |
| `npm run dev` | Lance l'API et l'interface |
| `npm run dev:local` | Idem, avec Reverb à la place de Pusher |
| `npm run test` | Tests de l'API et compilation de l'interface |
| `npm run vercel:env` | Prépare les variables à importer dans Vercel |

Pour travailler sans Supabase ni Pusher, suis le bas de `backend/.env` et lance `docker compose up -d` pour PostgreSQL.

## Mise en ligne sur Vercel

1. Envoie le projet sur GitHub. Les fichiers `.env` sont exclus.
2. Lance `npm run vercel:env`.
3. Importe le dépôt sur Vercel en gardant la racine, importe `vercel.env` dans **Environment Variables**, déploie, puis supprime `vercel.env`.

Chaque `git push` sur `main` met ensuite le site à jour. Si le changement contient une migration, lance d'abord `npm run db`.

## Comment ça marche

1. L'interface envoie le message à l'API, qui vérifie les droits et l'enregistre.
2. L'API prévient Pusher, qui le transmet au canal privé `user.{id}` de chaque membre. Elle envoie aussi une notification chiffrée à leurs appareils.
3. L'appareil qui reçoit le message le signale : l'expéditeur voit deux coches, puis deux coches bleues à la lecture.

Quelques choix à connaître :

- **Pas de doublon** : chaque message porte un identifiant créé par le navigateur, donc un renvoi après une coupure ne l'enregistre qu'une fois.
- **Fichiers privés** : ils passent par l'API, qui vérifie que la personne est membre de la conversation.
- **Code de réinitialisation** : valable 10 minutes, 5 essais, enregistré sous forme hachée, sans révéler si l'adresse a un compte.
- **Cookie de session** plutôt que jeton dans le navigateur : un script malveillant ne peut pas le lire.
- **Temps réel ou notifications en panne** : les messages sont quand même enregistrés, puis récupérés.

| Pour modifier… | Regarde… |
| --- | --- |
| Les adresses de l'API | `backend/routes/api.php` |
| Les messages, les notifications, la démo | `backend/app/Services/` |
| Qui a le droit de faire quoi | `backend/app/Policies/` |
| Les événements reçus en direct | `frontend/src/hooks/useRealtime.ts` |
| Les couleurs | `frontend/src/index.css` |

## Limites connues

- 4 Mo par message, à cause de la limite de Vercel. Les photos sont réduites avant l'envoi.
- Sur iPhone, les notifications demandent d'ajouter Nexus à l'écran d'accueil.
