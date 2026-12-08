# CRM

CRM léger et indépendant (fiches leads, pipeline, interactions manuelles, Google Agenda). Né de l'onglet CRM du hub Colibrimo, mais **sans aucune dépendance** à Colibrimo : pas de vocabulaire métier, pas de ressource partagée (base, comptes, clés).

## Stack

- Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS 4.
- Drizzle ORM sur Postgres : **PGlite** embarqué par défaut (`data/pglite`), n'importe quel Postgres si `DATABASE_URL` est posé. Un seul code pour les deux (`src/db/index.ts`).
- Écritures par **Server Actions** (`src/actions/*`), lectures dans les pages serveur via `src/server/queries.ts`.
- Auth maison : comptes email + mot de passe (scrypt), sessions en base (empreinte SHA-256 du jeton du cookie `crm_session`). Le premier compte se crée sur `/setup`, fermé ensuite.
- Google : OAuth 2.0 et API Calendar appelés en `fetch`, sans SDK (`src/server/google.ts`). Jeton de rafraîchissement chiffré en AES-256-GCM avec une clé dérivée d'`AUTH_SECRET`.

## Structure

- `src/app/(app)/…` : pages connectées (`crm`, `crm/[id]`, `parametres`) ; `login`, `setup` ; `api/google/*`, `api/export`.
- `src/components/crm`, `src/components/settings`, `src/components/ui` (boutons, champs, fenêtres maison sur Radix).
- `src/lib/` : règles pures, testables sans base (pipeline, interactions, modèles de messages, contenu des événements Google, réglages).
- `src/server/` : code serveur uniquement (`server-only`) : auth, Google, requêtes, réglages.
- `src/db/schema.ts` : **source de vérité du schéma**. Après modification : `npm run db:generate`, ne jamais éditer une migration déjà générée dans `drizzle/`.

## Règles

- **Une seule liste par notion** : étapes du pipeline dans `src/lib/pipeline.ts`, types d'interaction dans `src/lib/interactions.ts`, icônes et couleurs de badges dans `src/lib/badge-icons.ts` / `badge-colors.ts`. Ne jamais recopier ces listes ailleurs.
- Classes Tailwind écrites **en entier** dans le code (jamais construites par concaténation), sinon Tailwind ne les génère pas.
- Couleurs de fond et de texte via les jetons (`bg-card`, `text-muted-foreground`, `border`…) définis dans `src/app/globals.css`.
- Chaque Server Action commence par `requireUser()` et renvoie un `ActionResult` (`{ ok, data, warnings? }` ou `{ ok: false, error }`), jamais une exception vers le client.
- Google est **best-effort** : un échec de l'agenda ne fait jamais perdre l'interaction enregistrée ; il revient en avertissement.
- Interface en français, code (identifiants, noms de fichiers) en anglais.

## Commandes

`npm run dev` · `npm test` · `npm run lint` · `npm run typecheck` · `npm run build`

Les tests d'intégration (`src/server/google.test.ts`) tournent sur une base PGlite en mémoire (`PGLITE_DIR=memory://`) avec un `fetch` simulé : aucun accès réseau.
