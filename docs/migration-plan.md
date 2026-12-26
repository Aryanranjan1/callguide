# Convex migration plan

## Status snapshot (2026-12-26)

- Audit and local implementation scaffolding: done in this repository.
- Local frontend typecheck/lint and legacy backend tests: passed (see [verification report](migration-verification-report.md)).
- Convex CLI-generated types, a deployed Convex app, end-to-end auth/workflow tests, production import, and Vercel cutover: pending.
- The import administrator can bootstrap only the account whose username matches the Convex `MIGRATION_ADMIN_USERNAME` environment setting.

## Guardrails

- Keep PostgreSQL and the Express service intact until the Convex application and production cutover have been verified.
- Do not run a production export/import without verified backup, migration administrator identity, and explicit operational readiness.
- Preserve the existing UI and every call workflow behavior; add auth around it.
- All private Convex functions derive identity from server context and verify ownership. Frontend-supplied IDs never prove authorization.
- Use OpenRouter only from server actions; persist results through validated internal mutations.

## Stages

### 1. Audit (current)

Create architecture, legacy API, database mapping, and migration plan documents. No runtime replacement or legacy backend deletion.

### 2. Convex foundation

Add Convex package and generated types, schema, validators, auth configuration, local development scripts, and deployment environment examples. Verify compatible current Next.js and Convex Auth v2 guidance before implementation. Keep old app operable.

### 3. Authentication and ownership

Implement username/password sign-up/sign-in/out and protected screens using the currently documented Convex Auth v2 API. Authentication does not require email delivery or an OAuth provider. Add roles (`user`, `admin`) and server helpers. Test unauthenticated access and cross-user isolation before migrating records.

### 4. Convex domain functions

Implement calls, stages, questions, summaries, callback, analytics and AI modules. Preserve existing validation and pagination/filter semantics. Add tests for each route-equivalent operation and owner checks. Keep Express as fallback.

### 5. Frontend integration

Add provider/auth routes and replace REST wrappers with generated Convex references/hooks. Protect dashboard/profile and preserve existing components/styling. Run frontend lint/type/build and workflow checks.

### 6. Read-only migration tooling

Build repeatable export/import tooling with legacy IDs and migration report. First use a development copy, verify counts/relationships/value fidelity and rerun idempotency. Never target production in this stage.

### 7. Production migration and cutover (blocked on external prerequisites)

Requires a verified full backup, read-only export access to the actual database, a designated Convex migration admin, configured Convex production deployment, and a planned write freeze/cutover. Import without deleting PostgreSQL. Verify owner access and every data count/value. Deploy frontend only after Convex production validation.

### 8. Retirement and rollback

Only after end-to-end production verification, disable the old service and remove Express/REST code in a separate reviewable change. Keep the PostgreSQL backup and documented rollback procedure. Rollback must point the frontend back to the retained API and avoid divergent writes; define cutover timing before enabling writes.

## Verification gates

- Convex schema and strict TypeScript build pass.
- Username/password auth flows and session behavior pass against the configured deployment.
- Every private query/mutation/action rejects unauthenticated calls and enforces ownership.
- Call lifecycle, all eight stages, question generation, callbacks, analytics, summaries, filters, search, and pagination match current behavior.
- AI key never appears in browser output; timeout/malformed/fallback behavior is tested.
- Import is repeatable and reports zero missing references, duplicates, mismatched field values, or count deltas.
- Responsive UI remains intact; lint, types, build, automated tests, and end-to-end verification pass.
- Production health and real workflow verified before old service retirement.

## External prerequisites not present in the repository

Actual PostgreSQL backup/export access, migration administrator username, Convex deployment URL, Vercel project, production OpenRouter secrets/model, and production test identities. Their absence blocks production import and production success claims, but does not block local implementation.
