# Architecture audit

## Scope and evidence

Reviewed the root, `frontend/`, `backend/`, and `database/` package manifests and lockfiles; frontend source and `frontend/AGENTS.md`; Express routes and backend services; SQL schema and migrations; environment examples; README deployment instructions; and the backend test suite. No live Render, Vercel, Supabase, Convex, or mail-provider deployment was inspected. Existing working-tree change `ARCHITECTURE_REPORT.md` predates this migration phase and is not part of the migration implementation.

## Current architecture

- Frontend: `frontend/`, Next.js 16.4.3, React 19.3, TypeScript, Tailwind CSS. The browser calls Express using the build-time `NEXT_PUBLIC_API_BASE_URL`.
- Backend: `backend/`, Express 5 + TypeScript. Production instructions use a Render Web Service with `backend` as root, `npm ci --include=dev && npm run build`, and `npm start`.
- Persistence: `backend/src/store.ts` selects PostgreSQL when `DATABASE_URL` exists; local JSON is development-only; production startup fails without the URL. PostgreSQL TLS verification is enabled for remote endpoints.
- Database: PostgreSQL schema in `database/schema.sql`, with three additive migrations for workflow fields/questions, summary hashes, and indexes. README describes Supabase hosting.
- AI: backend-only OpenRouter calls from `backend/src/openrouter.ts`, summary and question services; deterministic fallbacks are implemented.
- Security baseline: no login or ownership. README explicitly says anyone reaching the API can read and change records. CORS is configured but is not authorization.

## Existing application data model

See [database-mapping.md](database-mapping.md). Four SQL tables are in use: `calls`, `call_stage_results`, `call_stage_questions`, and `call_summaries`. IDs are UUIDs. Child rows reference parents with cascading foreign keys. Stage results are unique per call/stage; questions are unique per stage-result/position. Summary source hashes are unique per call when non-null.

## Frontend dependencies on REST

`frontend/src/lib/api.ts` exports REST wrappers for call create/load/list, health, questions, callback list, analytics, stage save, close, and summary generation. Pages/components call these wrappers directly. Call history uses cursor and count headers, filters, analytics, and callback data; call detail saves stages and questions; review generates summaries. Migrating this helper and its callers is required to eliminate the REST dependency. Existing UI components/styles should be retained.

## Deployment and environment assumptions

Backend variables: `PORT`, `NODE_ENV`, `FRONTEND_ORIGIN`, `DATABASE_URL`, `DATABASE_SSL_CA`, `AI_PROVIDER`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, optional OpenRouter attribution and timeout. The active frontend needs `NEXT_PUBLIC_CONVEX_URL`; Convex username/password auth does not need provider or email delivery credentials. The legacy frontend API variable `NEXT_PUBLIC_API_BASE_URL` is not needed by the active UI.

## Test coverage found

Backend tests: `server.test.js`, `openrouter.test.js`, `questions.test.js`, `summary.test.js`, and `hygiene.test.js`; backend `npm test` builds then runs Node's test runner. Frontend scripts expose lint/build but no test script. No migration/import verification test or authentication test exists yet. User requested migration testing; tests will be added after relevant implementation.

## Risks and dependencies

1. PostgreSQL backup and production data export require verified production credentials/access. Neither is present in the inspected repository.
2. Existing records have no owner field. The target needs a chosen migration administrator identity before import; no such identity was provided.
3. The target authentication flow uses Convex Auth username/password, which handles password hashing and rate limiting without an email provider or OAuth configuration.
4. Current call history is global. Ownership-aware filtering changes the query boundary and requires carefully preserving each existing filter/pagination behavior.
5. Convex query limits and pagination semantics differ from the existing PostgreSQL keyset/snapshot cursor implementation; equivalent behavior needs explicit design and tests.
6. PostgreSQL transactions and advisory locks do not transfer directly. Convex mutations are transactional for Convex data; external OpenRouter actions need snapshot/hash rechecks and idempotent persistence.
7. SQL permits historical outcomes beyond the current API's accepted outcomes. Migration must preserve historical strings while new writes retain current validation.
8. Auth and ownership are a security boundary. Old public API should remain available until the new deployment is verified, but dual-write/read cutover requires a deliberate operational plan.
9. No verified production backup or deployment may be claimed from local source inspection.

## Current phase result

Audit only. No Express backend, database, frontend runtime, dependency manifest, or production resource was changed in this phase.
