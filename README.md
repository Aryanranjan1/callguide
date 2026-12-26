# CallGuide

CallGuide helps teams guide, record, and review sales conversations. A call is organized into eight stages, from opening and permission through needs, objections, next steps, and close.

## Current architecture

The active app is a Next.js frontend backed by Convex. The old Express/PostgreSQL implementation remains in `backend/` and `database/` as a legacy path; the frontend does not use it for normal operation.

```text
Browser → Next.js → Convex Auth and functions → Convex database
                                          └── Convex actions → OpenRouter (optional AI)
```

Convex owns authentication, data validation, user ownership, call records, and AI actions. OpenRouter requests run server-side from Convex. The app does not need a separate Render backend to run locally.

## Features

- Email and password sign-up and sign-in through Convex Auth. The email is used as the account identifier; there is no OAuth or email delivery dependency.
- Call history, search, analytics, and callback tracking.
- An eight-stage call workflow with saved notes and question responses.
- Call review and generated summaries based on saved call data.
- Account profile settings.
- A temporary profile-page demo seed button. Each click appends 250 sample calls and supporting demo records, and displays a batch ID for later identification. It does not overwrite existing records.

## Local development

Use Node.js and npm compatible with `frontend/package-lock.json`.

1. Install the frontend dependencies:

   ```bash
   cd frontend
   npm ci
   ```

2. Configure the Convex development deployment and frontend URL. From the repository root, run:

   ```bash
   npm run convex:dev
   ```

   Follow the Convex prompts if this is the first setup. The Convex CLI creates or updates `frontend/.env.local` with `NEXT_PUBLIC_CONVEX_URL`. Keep `.env.local` out of Git.

3. In a second terminal, start Next.js from the repository root:

   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000). Create an account at `/signup`, then sign in at `/signin`.

`npm run dev` starts the frontend. `npm run convex:dev` syncs and watches Convex functions; keep it running while changing backend functions. If the functions are already synced, the frontend can run without starting another watcher.

## Environment configuration

### Frontend

`frontend/.env.local` needs:

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CONVEX_URL` | Yes | Public URL for the Convex deployment used by this frontend. The value is safe to expose to the browser; it is not an API secret. |
| `MIGRATION_ADMIN_ACCESS_TOKEN` | Only for the guarded local migration route | A short-lived access token used by the migration importer. Keep it server-side and remove it after the import. |

### Convex deployment

Set these in the Convex dashboard under the deployment's environment variables. They do not belong in frontend `.env.local`:

| Variable | Required | Purpose |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | For AI generation | Secret OpenRouter credential. |
| `OPENROUTER_MODEL` | For AI generation | Model identifier accepted by OpenRouter. |
| `AI_PROVIDER` | No | Provider name; defaults to OpenRouter behavior. |
| `OPENROUTER_SITE_URL` | No | Optional OpenRouter site attribution. |
| `OPENROUTER_APP_NAME` | No | Optional OpenRouter application attribution. |
| `AI_REQUEST_TIMEOUT_MS` | No | Provider request timeout; defaults to 20,000 ms. |
| `MIGRATION_ADMIN_USERNAME` | Only for migration admin setup | Username allowed to bootstrap the migration administrator role. |

AI settings are optional for account creation and ordinary call entry. Without valid OpenRouter settings, AI-generated questions and summaries may use their fallback behavior. Never put OpenRouter credentials in a `NEXT_PUBLIC_*` variable.

## Commands

Run these from the repository root:

```bash
npm run dev             # Start Next.js
npm run build           # Build the frontend
npm run start           # Start the last production build
npm run lint            # Run ESLint
npm run typecheck       # Run TypeScript checks
npm run convex:dev      # Watch and sync development Convex functions
npm run convex:deploy   # Deploy Convex functions to the selected deployment
npm run convex:migrate  # Run the guarded legacy data migration tool
```

`convex:deploy` and `convex:migrate` can affect remote deployments or data. Select the intended Convex deployment and review the migration safeguards before running them.

## Main routes

| Route | Purpose |
| --- | --- |
| `/` | Call history and call creation |
| `/dashboard` | Dashboard and analytics |
| `/calls/[id]` | Active call workflow |
| `/calls/[id]/review` | Completed call review and summary |
| `/signin` | Sign in |
| `/signup` | Create an account |
| `/profile` | Profile settings and temporary demo seed tool |

## Repository layout

```text
.
├── backend/                  # Legacy Express/PostgreSQL backend
├── database/                 # Legacy PostgreSQL schema and migrations
├── docs/                     # Architecture, migration, and data mapping notes
├── frontend/
│   ├── convex/               # Convex schema, functions, and auth setup
│   ├── src/app/              # Next.js routes
│   ├── src/components/       # Shared UI and auth forms
│   └── .env.example          # Frontend environment template
├── ARCHITECTURE_REPORT.md
└── README.md
```

## Data and deployment notes

Convex development functions have been synced from this workspace. This does not mean legacy PostgreSQL data has been imported into production or that a production frontend cutover is complete. Review [the migration plan](docs/migration-plan.md) and [migration verification report](docs/migration-verification-report.md) before migrating or switching production traffic.

Use fictional data in development and demo environments. The temporary seed button appends data to the signed-in user's Convex account; repeated clicks create additional batches. Its batch ID is shown on the profile page so seeded records can be identified for cleanup.
