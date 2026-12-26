# Legacy API inventory

Every API response uses `{ data, error }`; backend validation failures return safe messages. UUID route IDs are checked. The UI consumes the frontend wrapper in `frontend/src/lib/api.ts`.

| HTTP route | Current behavior and input | Validation / behavior notes | Frontend usage |
| --- | --- | --- | --- |
| `GET /health` | Status, persistence mode, PostgreSQL health, OpenRouter configuration | Health can be OK while AI is unconfigured; DB status is separately reported | Startup/system health in app shell |
| `POST /calls` | Creates call from `contact_name`, `contact_role`, `company_name`, `call_purpose`, optional `initial_context` | Required first four strings; max lengths 255/255/255/2000/4000 | Start-call panel |
| `GET /calls` | Call history; `limit`, cursor, `q`, status, outcome, `started_after`, `started_before`, sort | Limit 1–200; default 100. Stable snapshot cursor tied to filters; exposes count/cursor headers | History page requests 10 at a time and walks pages |
| `GET /calls/callbacks` | Upcoming callback records | Separate query across records; frontend may page locally | History/dashboard callback section |
| `GET /calls/analytics` | Daily or weekly call counts and outcome distribution; timezone/from/to | Validates period, IANA timezone, and date range | History dashboard analytics |
| `GET /calls/:id` | Call and stage detail plus current valid summary | UUID required; 404 if missing; stale source-hash summary omitted | Call workflow and review pages |
| `POST /calls/:id/questions` | `{ stage_number, force_refresh? }`; contextual question suggestions | Stage 1–8; live generation has rate limit/cache and deterministic fallback | Call stage interface |
| `POST /calls/:id/stages` | `{ stage_number, stage_status, notes, structured_result, questions?, callback_at? }` | Stage 1–8; notes <=4000; structured fields validated by stage; up to 40 questions, text <=240, response <=1000; writes stage/questions and call timestamp transactionally | Call workflow autosave/navigation |
| `POST /calls/:id/close` | Outcome, final notes, optional do-not-call confirmation and callback time | Outcome allowlist; final notes <=2000; do-not-call requires explicit confirmation; completed call cannot be closed again | Call close action |
| `POST /calls/:id/summary` | No body; generate/reuse summary from saved call and stages | Requires completed call; five uncached generations/IP/minute/process; bounded output, fallback and source hash; retries snapshot change | Review page |

## Validation and business rules

- Request bodies reject unsupported keys on write routes.
- Text values are length-limited; required call fields cannot be blank.
- Stage structured fields are validated against stage-specific supported keys and limits; stage number must be 1 through 8.
- Questions retain text, source (`suggested` or `custom`), asked flag, response, position, and timestamps.
- Calls move from `in_progress` to `completed`; closure records outcome and completion time. A do-not-call outcome requires explicit confirmation.
- Summary generation uses normalized prompt input and versioned SHA-256 source identity; cached summary validity tracks source and model. AI does not alter call/stage/outcome data.
- Question generation has strict structured output and deterministic fallback. Both AI features stay server-side.
- History filters include search/status/outcome/date/sort; pagination is stable using a snapshot-bound cursor. This behavior must be mapped explicitly to Convex pagination.

## Migration target mapping

See [database-mapping.md](database-mapping.md) for table/document relationships. REST read routes become Convex queries; writes become mutations; OpenRouter calls become actions calling internal mutations to persist bounded results. All private functions must derive owner identity from Convex auth context.
