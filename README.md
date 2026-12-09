# WikiGuessr

Un jeu de devinettes quotidien basé sur Wikipédia. Chaque jour, un article de Wikipédia en français est masqué mot par mot : proposez des mots pour le révéler et trouvez le titre.

![Bun](https://img.shields.io/badge/Bun-1.4-F9F1E1?logo=bun&logoColor=black)
![TanStack Start](https://img.shields.io/badge/TanStack_Start-SSR-FF4154)
![Elysia](https://img.shields.io/badge/Elysia-1.4-8B5CF6)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)

## Le jeu

- **Article du jour** tiré au hasard sur fr.wikipedia.org, identique pour tout le monde (fuseau `Europe/Paris`).
- **Mots révélés** : la casse et les accents sont ignorés (`eleve` révèle « Élève »), les formes fléchies révèlent leur famille (`cheval` → « chevaux », `chanter` → « chantait », `né` → « née »), et les fautes de frappe sur des mots qui n'existent pas sont corrigées (`helicoptre` → « hélicoptère »).
- **Proximité sémantique** façon Pédantix : un mot absent de l'article reçoit une température (0–99°), et les mots cachés dont le sens est proche affichent votre proposition en gris à leur place (`reine` s'affiche sur « roi »).
- **Mots inconnus** : un mot qui n'est ni dans l'article ni dans le dictionnaire n'est pas compté.
- **Indices images** floutés après 20 essais (+20 essais de pénalité chacun), mode **coop** en temps réel jusqu'à 4 joueurs, **historique**, **classements** et **profil** (connexion Discord).
- **Rappel quotidien** (notification Web Push à 9 h, sauf si l'article du jour est déjà trouvé) via la cloche de la barre de navigation ; sur iPhone/iPad, après ajout du site à l'écran d'accueil.

## Architecture

Monorepo Bun (workspaces) :

| Dossier | Rôle |
|---|---|
| `apps/web` | Front TanStack Start (SSR, Vite + Nitro preset `bun`), React 19, Tailwind 4, TanStack Query |
| `apps/api` | API Elysia (Bun) : jeu, coop (WebSocket natif), Better Auth, cron quotidien, indices images (sharp) |
| `packages/db` | Schéma Prisma 7, migrations, client (`@wikiguessr/db/client`) |
| `packages/shared` | Types des échanges web ↔ API et helpers purs (`@wikiguessr/shared/*`) |
| `docker/` | Postgres de dev, exemples de compose de prod et de Caddyfile |

En production, un seul domaine : le reverse proxy envoie `/api/*` (WebSocket compris) à l'API et le reste au front. Trois images sont publiées sur GHCR par la CI à chaque push sur `main` :

- `ghcr.io/wiibleyde/wikiguessr-api` (bundle de l'API + vecteurs de mots)
- `ghcr.io/wiibleyde/wikiguessr-api-migrate` (`prisma migrate deploy`, puis s'arrête)
- `ghcr.io/wiibleyde/wikiguessr-web` (serveur SSR)

### Moteur de proximité

`apps/api/src/game/` décide de ce que révèle une proposition :

1. correspondance exacte (casse, accents et ligatures ignorés) ;
2. flexion : racinisation française (Snowball, limitée aux pluriels, féminins et conjugaisons) validée par la proximité des vecteurs, pour éviter `mer` → « mère » ;
3. faute de frappe : distance de Damerau-Levenshtein (1 de 5 à 8 lettres, 2 au-delà), seulement si la proposition n'est pas un vrai mot (ou un mot rare très proche) : `mer` ne révèle jamais « mur » ;
4. proximité sémantique : cosinus entre vecteurs fastText (Common Crawl FR, 200 000 mots, quantifiés en int8, ~63 Mo), seuil 0,45 pour afficher un indice dans un mot caché.

Les vecteurs sont générés par `bun run embeddings` (télécharge ~200 Mo, une fois) dans `apps/api/data/fr-embeddings.bin`. Sans ce fichier, l'API fonctionne sans indices sémantiques ni détection des mots inconnus. `bun apps/api/scripts/tune-engine.ts` affiche ce que donne le moteur sur de vrais articles.

## Développement

Prérequis : Bun 1.4, Docker.

```bash
bun install
bun run dev:up        # .env depuis les exemples, Postgres (localhost:5434), migrations
bun run embeddings    # optionnel, vecteurs de mots pour la proximité sémantique
bun run dev           # API http://localhost:3001/api, web http://localhost:3000
```

Le serveur de dev du front proxifie `/api/**` (WebSocket compris) vers l'API : le navigateur ne voit qu'une origine, comme en production.

Pour la connexion Discord en local, renseignez `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` dans `apps/api/.env` et ajoutez `http://localhost:3000/api/auth/callback/discord` aux redirections de l'application Discord.

| Commande | Effet |
|---|---|
| `bun run dev` | API + web en watch |
| `bun run lint` / `bun run lint:fix` | Biome |
| `bun run typecheck` | `tsc` sur chaque package |
| `bun run test` | Tests Bun (l'API teste contre la base de dev) |
| `bun run build` | Build de production du front |
| `cd packages/db && bun run migrate:dev --name <nom>` | Nouvelle migration Prisma |
| `bun run db:studio` | Prisma Studio |

## Variables d'environnement

API (`apps/api/.env.example`) :

| Variable | Requis | Description |
|---|---|---|
| `DATABASE_URL` | oui | Connexion PostgreSQL |
| `APP_URL`, `BETTER_AUTH_URL` | oui | Origine publique du site (callback Discord : `BETTER_AUTH_URL/api/auth/callback/discord`) |
| `BETTER_AUTH_SECRET` | oui | Secret Better Auth (32 caractères min.), signe aussi les URL des indices images |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | en prod | Connexion Discord |
| `GAME_TIMEZONE` | non | Fuseau du jour de jeu, `Europe/Paris` par défaut |
| `EMBEDDINGS_PATH` | non | Fichier de vecteurs, `data/fr-embeddings.bin` par défaut |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | non | Rappel quotidien Web Push (les deux ou aucune ; sans elles la cloche est masquée). Générer une paire par environnement avec `bunx web-push generate-vapid-keys` et la conserver : la changer invalide tous les abonnements |
| `VAPID_SUBJECT` | non | Contact transmis aux services de push, `mailto:nathan@bonnell.fr` par défaut |
| `REMINDER_TIME` | non | Heure du rappel (`HH:MM`, dans `GAME_TIMEZONE`), `09:00` par défaut |
| `PORT` | non | `3001` par défaut |

Web (`apps/web/.env.example`) : `API_INTERNAL_URL` (adresse de l'API pour le rendu serveur et le proxy de dev), `SITE_URL` (URL absolues du sitemap), `PORT`.

## Déploiement

`docker/compose.prod.example.yml` décrit la stack (Postgres 18, migrate, api, web) et `docker/Caddyfile.example` le routage. Mettre à jour : `docker compose pull && docker compose up -d` (le service `migrate` applique les migrations avant que l'API ne démarre).

## Licence

Voir [LICENSE.md](LICENSE.md).
