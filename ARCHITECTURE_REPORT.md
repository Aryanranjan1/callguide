# CallGuide backend, frontend, and database report

**Reviewed:** 26 December 2026  
**Scope:** Repository configuration and source code. This report does not inspect the live Render, frontend-host, or Supabase dashboards.

## Executive summary

Yes: CallGuide is designed as a separately deployed frontend and backend. The browser runs the Next.js frontend; it sends JSON requests to an Express API, which owns the application logic and connects directly to PostgreSQL. The deployment guide names Render for the backend and Supabase for PostgreSQL. The frontend can be deployed separately to a host that runs Next.js; the repository does not establish which frontend host is currently used.

The source code confirms this intended architecture. It cannot confirm that the production services are currently deployed, healthy, or connected to each other. Check the live service settings and the API health endpoint for that.

```text
User's browser
  └─ Next.js frontend (separate web deployment)
       └─ HTTPS JSON requests to NEXT_PUBLIC_API_BASE_URL
            └─ Express API (Render Web Service, per deployment guide)
                 ├─ PostgreSQL via DATABASE_URL (Supabase, per deployment guide)
                 └─ OpenRouter (optional server-side AI summaries/questions)
```

## What each part does

### Frontend

- Located in `frontend/`; built with Next.js 16, React 19, and TypeScript.
- Renders the call-history dashboard, call workflow, and completed-call review screens in the browser.
- `frontend/src/lib/api.ts` sends requests to `NEXT_PUBLIC_API_BASE_URL`. In development, the default is `http://localhost:4000`; production builds require the variable to be set.
- This public URL is compiled into the frontend build. It is an API address, not a credential. Database credentials and AI keys must stay on the backend.

### Backend/API

- Located in `backend/`; built with Node.js, Express 5, and TypeScript.
- Binds to `0.0.0.0` and the `PORT` supplied by its host (default 4000 locally). The production setup in the README uses a Render Web Service rooted at `backend/`.
- Validates requests, applies call workflow rules, serves history/analytics/callback data, persists stage responses, closes calls, and creates summaries.
- Provides `GET /health`, which reports API status, persistence mode, database connection status, and whether OpenRouter is configured.
- Uses CORS with `FRONTEND_ORIGIN` in production. CORS only restricts browser origins; it does not authenticate callers.
- Calls OpenRouter from the server for AI summaries and suggested questions. Its API key is not sent to the browser. Deterministic local fallbacks exist when AI generation is unavailable.

Main API routes include:

| Route | Purpose |
| --- | --- |
| `GET /health` | API, storage, database, and AI configuration status |
| `POST /calls` | Create a call |
| `GET /calls` | Search, filter, and page through call history |
| `GET /calls/:id` | Load call details, stages, and a valid summary |
| `POST /calls/:id/questions` | Get suggested questions for a stage |
| `POST /calls/:id/stages` | Save stage notes, structured responses, and questions |
| `POST /calls/:id/close` | Complete a call and record its outcome |
| `POST /calls/:id/summary` | Generate or refresh a summary |
| `GET /calls/callbacks` | List upcoming callbacks |
| `GET /calls/analytics` | Return call analytics |

### Database and persistence

- The production database is PostgreSQL. The deployment guide specifically describes a Supabase PostgreSQL project.
- The backend connects directly to PostgreSQL using the private `DATABASE_URL` environment variable and the `pg` driver. It does not use the Supabase browser client or an anon/service-role key.
- The schema in `database/schema.sql` defines four main tables:
  - `calls`: contact/context, status, outcome, callback and timestamps.
  - `call_stage_results`: one saved result per call stage, with structured JSON and notes.
  - `call_stage_questions`: asked/custom/suggested questions and responses for a stage.
  - `call_summaries`: generated summary, model, source snapshot, and source hash.
- Foreign keys, uniqueness rules, checks, and indexes support stage limits, valid statuses/outcomes, relationships, and lookups. Stage saves use PostgreSQL transactions and upsert the stage result.
- For development only, when `DATABASE_URL` is missing, the backend stores data in `backend/data/calls.json`. Production refuses to start without `DATABASE_URL`; it does not silently switch to a local file.
- PostgreSQL connections use TLS with certificate verification for remote hosts. A provider CA can be supplied through `DATABASE_SSL_CA` when needed.

## How a normal request flows

1. The user opens the frontend URL. Next.js serves the interface.
2. The frontend reads the configured API base URL and sends an HTTP JSON request to the backend.
3. Express checks the request and applies the relevant route logic.
4. The backend reads or writes PostgreSQL. For example, a stage save updates the call and stage result in a transaction.
5. The API returns JSON in a `{ data, error }` envelope; the frontend displays the result.
6. When a summary or suggested-question request needs AI, only the backend contacts OpenRouter. The result is saved/validated server-side and returned to the frontend.

## Deployment configuration described by this repository

| Component | Expected host/configuration |
| --- | --- |
| Backend | Render Web Service, root directory `backend`, build `npm ci --include=dev && npm run build`, start `npm start` |
| Database | Supabase PostgreSQL, initialized with `database/schema.sql`; existing databases use the listed SQL migrations |
| Frontend | Separate Next.js deployment; set `NEXT_PUBLIC_API_BASE_URL` to the backend URL before building |
| Backend CORS | Set `FRONTEND_ORIGIN` to the exact deployed frontend origin |
| Private backend settings | Set `DATABASE_URL`, plus OpenRouter settings if AI features are enabled, in backend host environment settings |

Important: changing the frontend API URL requires a frontend rebuild because it is a `NEXT_PUBLIC_*` build-time setting. Changing the allowed frontend origin requires updating/redeploying the backend.

## What is and is not confirmed

**Confirmed from code and docs:** separate frontend and Express backend projects; direct backend-to-PostgreSQL access; production requires PostgreSQL; local JSON fallback; Render/Supabase deployment instructions; the environment variables and API routes above.

**Not confirmed from this workspace:** the actual Render service URL/status, the live frontend host/URL, whether a Supabase database exists and contains the schema, the production environment variable values, or whether frontend-to-backend-to-database requests currently succeed. The repository contains no live deployment credentials or dashboard connection in this review.

To confirm the live setup, open the Render backend service and verify its deploy state and environment variable names (`DATABASE_URL`, `FRONTEND_ORIGIN`, `NODE_ENV`); open the frontend host and verify `NEXT_PUBLIC_API_BASE_URL`; then request the deployed backend's `/health`. A healthy production response should report `persistence: "postgres"` and `database: "connected"`. Do not share or paste the secret values into a public report.

## Operational limitation to know

The README identifies this as a public no-login demo. Anyone who can reach the API can read and change call records. CORS is not access control. Use fictional demo information only unless authentication and authorization are added.
