# CRM

Un CRM léger et indépendant pour suivre ses prospects : fiches leads, pipeline, historique des échanges saisi à la main, et rendez-vous Google Agenda en un clic.

Il tourne sans aucun service externe (sa base de données est embarquée) et se branche sur n'importe quel Postgres quand on veut l'héberger.

## Ce qu'il fait

- **Pipeline** : six étapes (Nouveau, Contacté, Qualifié, Opportunité, Client, Perdu), des tuiles de comptage, une vue tableau (recherche, filtres, tri) et une vue kanban en glisser-déposer.
- **Fiche lead** : coordonnées, qualification par badges, prochaine action (en rouge quand elle est en retard), notes enregistrées automatiquement.
- **Interactions** : appel, email, visio, rendez-vous, message, LinkedIn, note. Chaque échange peut faire avancer l'étape et planifier la suite. Tout alimente l'historique de la fiche, y compris les changements d'étape.
- **Google Agenda** (facultatif) : depuis une fiche, ajoutez un rappel dans votre agenda ou envoyez au lead une invitation visio avec lien Google Meet.
- **Paramètres** : nom de l'espace, connexion Google, message envoyé avec les invitations visio (avec variables et aperçu), badges de qualification (nom, icône, couleur, ordre).
- **Export CSV** de toutes les fiches, lisible directement dans Excel.

## Démarrage rapide

Prérequis : Node.js 20.9 ou plus récent.

```sh
npm install
npm run dev
```

Ouvrez http://localhost:3000 : au premier lancement, l'app vous demande de créer votre compte. Les données sont stockées dans le dossier `data/` (exclu du dépôt git).

## Configuration

Copiez `.env.example` en `.env.local` et remplissez ce dont vous avez besoin :

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | Vide : base embarquée dans `data/`. Rempli : n'importe quel Postgres (Supabase, Neon, serveur perso). |
| `AUTH_SECRET` | Chiffre les accès Google stockés en base. **Obligatoire en production.** Générer : `openssl rand -base64 32`. |
| `APP_URL` | Adresse publique de l'app, utilisée pour l'adresse de retour Google. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Identifiants OAuth Google, pour l'agenda (voir ci-dessous). |

## Connecter Google Agenda

Une seule fois par installation, environ 10 minutes :

1. Dans la [console Google Cloud](https://console.cloud.google.com/projectcreate), créez un projet et activez l'API **Google Calendar**.
2. Configurez l'écran de consentement OAuth (type « Externe ») avec le droit `https://www.googleapis.com/auth/calendar.events`. Tant que l'app est en mode test, ajoutez les adresses des utilisateurs comme « utilisateurs test ».
3. Créez un **ID client OAuth** de type « Application Web » avec l'URI de redirection `<APP_URL>/api/google/callback` (en local : `http://localhost:3000/api/google/callback`). La page Paramètres affiche l'adresse exacte à copier.
4. Renseignez `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` dans `.env.local`, puis redémarrez l'app.
5. Dans **Paramètres → Google Agenda**, cliquez sur « Connecter Google Agenda ».

Chaque utilisateur relie son propre agenda. L'app ne demande que le droit de créer des événements : elle ne lit ni vos mails ni vos contacts.

## Personnaliser

- **Badges de qualification et message de visio** : dans l'app, page Paramètres.
- **Étapes du pipeline** : une seule liste, dans `src/lib/pipeline.ts`.
- **Types d'interaction** : `src/lib/interactions.ts`.

## Déployer

- **Sur un serveur (VPS, Docker…)** : `npm run build` puis `npm start`. La base embarquée suffit, à condition que le dossier `data/` soit sur un disque persistant et sauvegardé.
- **Sur Vercel ou une plateforme similaire** : le disque n'y est pas persistant, renseignez donc `DATABASE_URL` vers un Postgres hébergé (Neon, Supabase…). Les tables se créent toutes seules au premier démarrage (ou avec `npm run db:migrate`).

Dans tous les cas, définissez `AUTH_SECRET` et `APP_URL`.

## Commandes

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` / `npm start` | Build et serveur de production |
| `npm test` | Tests (Vitest) |
| `npm run lint` | Lint (ESLint) |
| `npm run typecheck` | Vérification des types |
| `npm run db:generate` | Génère une migration après un changement de `src/db/schema.ts` |
| `npm run db:migrate` | Applique les migrations sans démarrer l'app |

## Stack

Next.js 16 (App Router, Server Actions) · React 19 · TypeScript · Tailwind CSS 4 · Drizzle ORM · PGlite ou Postgres · Google Calendar API (sans SDK) · Vitest.
