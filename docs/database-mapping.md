# PostgreSQL to Convex database mapping

This mapping is derived from `database/schema.sql`, the three SQL migrations, backend TypeScript types/store, and frontend API usage. It does not assert production row counts or that a backup exists.

## Collections

| PostgreSQL table | Convex collection | Fields and preservation |
| --- | --- | --- |
| `calls` | `calls` | Preserve UUID as `legacyId`; `ownerId`; nullable contact/company/role/purpose/context; status; historical/current outcome; do-not-call confirmation; final notes; callback/start/completion/create/update timestamps. Keep timestamps as numeric milliseconds for Convex indexes while preserving original timestamp strings/values in migration metadata only if exact source representation is needed. |
| `call_stage_results` | `callStageResults` | Preserve UUID as `legacyId`; Convex `callId`; stage number/status; arbitrary structured JSON; notes; created/updated times. Unique call/stage remains an application invariant/index lookup. |
| `call_stage_questions` | `callStageQuestions` | Preserve UUID as `legacyId`; Convex `stageResultId` and `callId` (denormalized to support required call/stage index); text/source/asked/nullable response/position/times. Validate question's stage result and call owner on writes/reads. |
| `call_summaries` | `callSummaries` | Preserve UUID as `legacyId`; Convex `callId`; summary text/model; source snapshot/hash; created time. Preserve historical null hashes. Unique non-null call/hash becomes an application-level idempotency check. |
| Convex Auth tables | Auth-managed tables | Use exact tables/indexes required by the current Convex Auth v2 package; do not invent a replacement auth schema. Extend user records for role/profile only after checking current docs and generated types. |

## Index plan

- `calls.by_owner`: `[ownerId]`
- `calls.by_owner_created`: `[ownerId, createdAt]`
- `calls.by_owner_status`: `[ownerId, status]`
- `calls.by_owner_callback`: `[ownerId, callbackAt]`
- `calls.by_legacy_id`: `[legacyId]` for repeatable migration lookup
- `callStageResults.by_call_stage`: `[callId, stageNumber]`
- `callStageResults.by_legacy_id`: `[legacyId]`
- `callStageQuestions.by_call_stage_position`: `[callId, stageNumber, position]`
- `callStageQuestions.by_stage_result_position`: `[stageResultId, position]`
- `callStageQuestions.by_legacy_id`: `[legacyId]`
- `callSummaries.by_call_created`: `[callId, createdAt]`
- `callSummaries.by_call_source_hash`: `[callId, sourceHash]`
- `callSummaries.by_legacy_id`: `[legacyId]`

Convex indexes are ordered indexes, not relational constraints. Each operation must first establish that the parent call exists and belongs to the authenticated user. Child records must point to a stage/call relationship that agrees. Queries must scope calls by `ownerId` before returning data.

## Migration order and invariants

1. Verify and retain a full PostgreSQL backup outside the application migration process.
2. Resolve the migration administrator identity and map it to a Convex user ID before any import.
3. Export source tables read-only; record counts and checksums.
4. Import calls, storing original UUID in `legacyId` and assigning only to the designated admin.
5. Build UUID-to-Convex-ID maps and import stage results.
6. Import questions and summaries with relationship checks.
7. Re-run imports safely by looking up `legacyId`; do not create duplicates.
8. Compare counts, field values, timestamps, JSON payloads, outcomes, and every relationship; write a machine-readable migration report.

Never delete/update source PostgreSQL rows. This repository phase does not connect to production or perform import. Exact timestamp conversion and Convex document size limits must be validated against exported data before finalizing the import script.

## Known semantic difference

SQL `CHECK` constraints include historical outcomes retained by migrations, while API write validation has a narrower current allowlist. Convex validators must preserve existing records without widening new-write behavior. SQL foreign keys/cascades and unique constraints must be implemented with validated parent lookups and idempotent mutation logic.
