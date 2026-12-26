# Convex migration verification report

**Status:** Local implementation in progress; production migration not run.  
**Last checked:** 2026-12-26

## Verified in this workspace

- Repository audit, legacy API inventory, and PostgreSQL-to-Convex field mapping are documented in this directory.
- Convex schema, auth configuration, owner-scoped functions, AI actions, frontend integration, and a guarded import script are present under `frontend/`.
- Frontend TypeScript and ESLint checks passed after the initial integration. Backend TypeScript and all 77 existing backend tests passed.
- The PostgreSQL importer refuses to run without an operator-verified backup file and requires an additional explicit flag for production.

## Not verified

- Convex Auth username/password no longer requires an external provider or mail-service credential. A Convex sync and live auth check still need to complete against the configured deployment.
- A direct public query to the deployment still returned `Could not find public function for 'auth:isAuthenticated'`, so the active app is not yet connected to deployed functions.
- The OpenRouter key in the legacy backend environment was accepted by OpenRouter, and the configured model appeared in its model list. Those settings have not been copied to the Convex deployment; auto-review rejected transmitting the local API credential to that remote deployment without more specific authorization.
- A read-only connection attempt to the configured Supabase pooler failed with `XX000` / tenant-user not found. No export or backup was created, and no data was imported.
- Frontend production build: Next build attempts failed in this environment (sandbox process/port restriction; webpack retries reported a generic build error). This is not a successful build verification.
- Username/password sign-up/sign-in, sign-out, session refresh, and protected-route behavior against a synced deployment.
- Convex ownership isolation with multiple real accounts, UI end-to-end behavior, question rate limits/cache parity, or production AI configuration.
- Source PostgreSQL backup, production export, row counts, checksums, import idempotency against a development deployment, production import, or Vercel cutover.
- Render and Supabase deployment state. Repository files alone do not establish whether those services are currently running or what they contain.

## Required next gates

1. Sync the auth changes to the development deployment. No Google or email delivery variables are needed. Set OpenRouter variables there as needed. OpenRouter variables are present in `backend/.env`, but transferring the API key to Convex requires explicit authorization because it sends a secret to the Convex deployment.
2. Test username/password sign-up/sign-in, sign-out, session refresh, protected routes, profile, owner isolation, all call workflows, callbacks, analytics, and AI behavior on the development deployment.
3. Correct the Supabase pooler tenant/user connection settings, then create and verify a full backup. Run a read-only export and dry-run import against a disposable database copy; verify counts, values, relationships, and rerun idempotency.
4. Obtain and verify a full production PostgreSQL backup and read-only credentials; set the designated migration username and complete the guarded import only after development verification.
5. Deploy the frontend to Vercel and verify real production auth and workflows before any old-service retirement. Keep the old backend and backup available for rollback.

No production success or data parity claim is made by this report.
