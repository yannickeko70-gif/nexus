# Palabre

Application de chat en temps réel : messages privés, groupes, photos et fichiers.

![La discussion de groupe dans Palabre](docs/apercu.png)

## Fonctions

- Comptes : inscription, connexion, profil, photo, changement de mot de passe
- Messages privés et groupes de 100 personnes maximum, avec administrateurs
- Images et fichiers (5 par message, 4 Mo au total ; les photos sont réduites avant l'envoi), par bouton, glisser-déposer ou collage
- Réactions, réponses, modification et suppression
- En ligne, vu à, en train d'écrire, lu, compteur de messages non lus
- Envoi avec reprise en cas de coupure, thème clair ou sombre, écran mobile

## Technologies

| Partie | Outils |
| --- | --- |
| Interface (`frontend/`) | React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query, Zustand |
| API (`backend/`) | Laravel 13, Sanctum, PHPUnit |
| Temps réel | Laravel Echo, avec Pusher en ligne ou Laravel Reverb en local |
| Données et fichiers | Supabase (PostgreSQL et Storage) |
| Hébergement | Vercel |

## Installation

Il faut **PHP 8.3 ou plus**, **Composer**, **Node.js 22.12 ou plus** et **Git**. `php -m` doit afficher `curl`, `fileinfo`, `pdo_pgsql`, `pdo_sqlite` et `zip` ; sinon, retire le `;` devant `extension=…` dans `php.ini` (`php --ini` donne son emplacement).

### 1. Supabase (base de données et fichiers)

1. Crée un projet, région **West EU (Paris)**, avec un mot de passe fait seulement de lettres et de chiffres. Désactive **Data API** : l'application n'en a pas besoin.
2. **Connect > Transaction pooler** : copie l'adresse (port 6543).
3. **Storage** : crée un bucket privé nommé `palabre`.
4. **Storage > S3** : active la connexion S3, copie l'endpoint et la région, puis crée une clé d'accès.

### 2. Pusher (temps réel)

1. Crée une application **Channels**, cluster **eu**.
2. **App Settings** : active **Enable client events** (pour « est en train d'écrire »).
3. **App Keys** : copie les quatre valeurs.

### 3. Lancer sur ton ordinateur

```bash
npm run setup     # installe tout et crée backend/.env
```

Remplis le haut de `backend/.env`, puis :

```bash
npm run db        # crée les tables et les comptes de démonstration
npm run dev       # ouvre ensuite http://localhost:5173
```

Comptes de démonstration : `awa@palabre.test`, `lucas@palabre.test`, `ines@palabre.test`, `thomas@palabre.test` et `mei@palabre.test`, mot de passe `password`.

> Ton ordinateur et le site en ligne utilisent la même base : un message écrit d'un côté apparaît de l'autre.

### Sans Supabase ni Pusher

Le bas de `backend/.env` explique comment tout garder en local, avec `docker compose up -d` pour PostgreSQL et `npm run dev:local` pour lancer aussi Reverb.

## Mise en ligne sur Vercel

1. Envoie le projet sur GitHub. Les fichiers `.env` sont exclus par `.gitignore`.
2. `npm run vercel:env` crée `vercel.env`, avec les seules variables nécessaires.
3. Sur Vercel, importe le dépôt en gardant la racine du projet, importe `vercel.env` dans **Environment Variables**, puis déploie.
4. Supprime `vercel.env` : il contient tes secrets.

Ensuite, chaque `git push` sur `main` met le site à jour. Après une nouvelle migration, relance `npm run db`.

`vercel.json` déclare deux services sous la même adresse : `web` (React) et `api` (Laravel dans un conteneur, voir `backend/Dockerfile`). Les services et les conteneurs sont en bêta chez Vercel.

## Comment ça marche

1. L'interface envoie un message à l'API, qui vérifie les droits et l'enregistre.
2. L'API prévient Pusher, qui le transmet au canal privé `user.{id}` de chaque membre.
3. L'interface de chaque membre ajoute le message à son cache, sans recharger.

Quelques choix à connaître :

- **Un canal par personne** plutôt que par conversation : un seul abonnement suffit, et une nouvelle conversation arrive tout de suite.
- **Pas de doublon** : chaque message porte un identifiant créé par le navigateur, donc un renvoi après une coupure ne l'enregistre qu'une fois.
- **Fichiers privés** : ils passent par l'API, qui vérifie que la personne est membre de la conversation.
- **Cookie de session** plutôt que jeton dans le navigateur : un script malveillant ne peut pas le lire.
- **Temps réel en panne** : les messages sont quand même enregistrés, puis récupérés à la reconnexion.

| Pour modifier… | Regarde… |
| --- | --- |
| Les adresses de l'API | `backend/routes/api.php` |
| Les règles d'envoi, de modification et de suppression | `backend/app/Services/MessageService.php` |
| Qui a le droit de faire quoi | `backend/app/Policies/` |
| Les événements reçus en direct | `frontend/src/hooks/useRealtime.ts` |
| Les couleurs | `frontend/src/index.css` |

## Tests

```bash
npm run test
```

Les tests utilisent SQLite en mémoire : ils ne touchent pas à ta base.

## Pas encore inclus

Mot de passe oublié et vérification de l'e-mail (il faut un service d'envoi d'e-mails), blocage d'une personne, recherche dans les messages, notifications du navigateur.
