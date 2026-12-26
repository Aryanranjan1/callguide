import { createHash } from 'node:crypto';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import pg from 'pg';
import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api.js';

const { Client } = pg;
const batchSize = 50;
const now = new Date().toISOString();
const productionImport = process.env.CONVEX_DEPLOYMENT_KIND === 'production';
const apply = process.argv.includes('--apply');

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}
function timestamp(value, field, nullable = false) {
  if (value === null && nullable) return null;
  const number = new Date(value).getTime();
  if (!Number.isFinite(number)) throw new Error(`Invalid timestamp in ${field}.`);
  return number;
}
function exactTimestamps(row, fields) {
  return Object.fromEntries(fields.filter((field) => row[field] !== null).map((field) => [field, String(row[field])]));
}
function uniqueIds(rows, table) {
  const seen = new Set();
  for (const row of rows) {
    const id = String(row.id);
    if (seen.has(id)) throw new Error(`Duplicate id ${id} in ${table}.`);
    seen.add(id);
  }
}
function chunks(items) {
  const result = [];
  for (let index = 0; index < items.length; index += batchSize) result.push(items.slice(index, index + batchSize));
  return result;
}
function sha256(value) { return createHash('sha256').update(JSON.stringify(value)).digest('hex'); }

const backupVerified = process.env.BACKUP_VERIFIED === 'YES';
if (!backupVerified) throw new Error('Refusing to proceed: set BACKUP_VERIFIED=YES only after verifying a full PostgreSQL backup.');
const backupPath = path.resolve(required('SOURCE_BACKUP_FILE'));
const backupStat = await stat(backupPath);
if (!backupStat.isFile() || backupStat.size < 1) throw new Error('The verified backup file is missing or empty.');
if (productionImport && process.env.ALLOW_PRODUCTION_IMPORT !== 'YES') throw new Error('Production import requires ALLOW_PRODUCTION_IMPORT=YES after development migration verification.');

const sourceUrl = required('SOURCE_DATABASE_URL');
const convexUrl = required('NEXT_PUBLIC_CONVEX_URL');
const adminAccessToken = process.env.MIGRATION_ADMIN_ACCESS_TOKEN?.trim();
const source = new Client({
  connectionString: sourceUrl,
  ssl: process.env.SOURCE_DATABASE_SSL_CA ? { ca: process.env.SOURCE_DATABASE_SSL_CA, rejectUnauthorized: true } : undefined,
});
const convex = new ConvexHttpClient(convexUrl);
let connected = false;

try {
  await source.connect(); connected = true;
  await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const [callsResult, stagesResult, questionsResult, summariesResult] = await Promise.all([
    source.query('SELECT * FROM calls ORDER BY id'),
    source.query('SELECT * FROM call_stage_results ORDER BY id'),
    source.query('SELECT q.* , s.call_id FROM call_stage_questions q JOIN call_stage_results s ON s.id = q.stage_result_id ORDER BY q.id'),
    source.query('SELECT * FROM call_summaries ORDER BY id'),
  ]);
  await source.query('COMMIT');
  const calls = callsResult.rows, stages = stagesResult.rows, questions = questionsResult.rows, summaries = summariesResult.rows;
  for (const [table, rows] of [['calls', calls], ['call_stage_results', stages], ['call_stage_questions', questions], ['call_summaries', summaries]]) uniqueIds(rows, table);

  const callIds = new Set(calls.map((row) => String(row.id)));
  const stageIds = new Set(stages.map((row) => String(row.id)));
  const orphanStages = stages.filter((row) => !callIds.has(String(row.call_id)));
  const orphanQuestions = questions.filter((row) => !stageIds.has(String(row.stage_result_id)));
  const orphanSummaries = summaries.filter((row) => !callIds.has(String(row.call_id)));
  if (orphanStages.length || orphanQuestions.length || orphanSummaries.length) throw new Error(`Source relationships invalid: ${orphanStages.length} stages, ${orphanQuestions.length} questions, ${orphanSummaries.length} summaries lack parents.`);

  const callRows = calls.map((row) => ({
    legacyId: String(row.id), contactName: row.contact_name, companyName: row.company_name, contactRole: row.contact_role,
    callPurpose: row.call_purpose, initialContext: row.initial_context, status: row.status, finalOutcome: row.final_outcome,
    doNotCallConfirmed: row.do_not_call_confirmed, finalNotes: row.final_notes,
    callbackAt: timestamp(row.callback_at, `calls.${row.id}.callback_at`, true),
    startedAt: timestamp(row.started_at, `calls.${row.id}.started_at`), completedAt: timestamp(row.completed_at, `calls.${row.id}.completed_at`, true),
    createdAt: timestamp(row.created_at, `calls.${row.id}.created_at`), updatedAt: timestamp(row.updated_at, `calls.${row.id}.updated_at`),
    legacyTimestamps: exactTimestamps(row, ['started_at', 'completed_at', 'created_at', 'updated_at', 'callback_at']),
  }));
  const stageRows = stages.map((row) => ({
    legacyId: String(row.id), callLegacyId: String(row.call_id), stageNumber: row.stage_number, stageStatus: row.stage_status,
    structuredResult: row.structured_result ?? {}, notes: row.notes,
    createdAt: timestamp(row.created_at, `call_stage_results.${row.id}.created_at`), updatedAt: timestamp(row.updated_at, `call_stage_results.${row.id}.updated_at`),
    legacyTimestamps: exactTimestamps(row, ['created_at', 'updated_at']),
  }));
  const questionRows = questions.map((row) => ({
    legacyId: String(row.id), stageResultLegacyId: String(row.stage_result_id), questionText: row.question_text,
    source: row.source, asked: row.asked, response: row.response, position: row.position,
    createdAt: timestamp(row.created_at, `call_stage_questions.${row.id}.created_at`), updatedAt: timestamp(row.updated_at, `call_stage_questions.${row.id}.updated_at`),
    legacyTimestamps: exactTimestamps(row, ['created_at', 'updated_at']),
  }));
  const summaryRows = summaries.map((row) => ({
    legacyId: String(row.id), callLegacyId: String(row.call_id), summaryText: row.summary_text,
    modelName: row.model_name, sourceSnapshot: row.source_snapshot ?? {}, sourceHash: row.source_hash ?? null,
    createdAt: timestamp(row.created_at, `call_summaries.${row.id}.created_at`), legacyTimestamps: exactTimestamps(row, ['created_at']),
  }));

  const report = {
    startedAt: now,
    sourceCounts: { calls: calls.length, call_stage_results: stages.length, call_stage_questions: questions.length, call_summaries: summaries.length },
    sourceSha256: { calls: sha256(calls), call_stage_results: sha256(stages), call_stage_questions: sha256(questions), call_summaries: sha256(summaries) },
    backup: { path: backupPath, bytes: backupStat.size, verifiedByOperator: backupVerified },
    deploymentKind: process.env.CONVEX_DEPLOYMENT_KIND ?? 'development',
    dryRun: !apply,
    imported: {},
  };

  if (apply) {
    if (!adminAccessToken) throw new Error('MIGRATION_ADMIN_ACCESS_TOKEN is required for --apply. Sign in to the app with the configured migration administrator username and provide its current Convex access token.');
    convex.setAuth(adminAccessToken);
    for (const [name, rows, mutation] of [
      ['calls', callRows, api.migration.importCalls],
      ['call_stage_results', stageRows, api.migration.importStages],
      ['call_stage_questions', questionRows, api.migration.importQuestions],
      ['call_summaries', summaryRows, api.migration.importSummaries],
    ]) {
      report.imported[name] = { inserted: 0, skipped: 0 };
      for (const batch of chunks(rows)) {
        const result = await convex.mutation(mutation, { rows: batch });
        report.imported[name].inserted += result.inserted;
        report.imported[name].skipped += result.skipped;
      }
      const observed = report.imported[name].inserted + report.imported[name].skipped;
      if (observed !== rows.length) throw new Error(`Migration count mismatch for ${name}: source ${rows.length}, result ${observed}.`);
    }
  }

  report.finishedAt = new Date().toISOString();
  const reportDir = path.resolve(process.env.MIGRATION_REPORT_DIR ?? 'migration-reports');
  await mkdir(reportDir, { recursive: true });
  const reportFile = path.join(reportDir, `migration-${Date.now()}.json`);
  await writeFile(reportFile, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
  console.log(`Migration ${apply ? 'finished' : 'dry-run finished'}; report: ${reportFile}`);
  console.log(JSON.stringify(report.sourceCounts));
} catch (error) {
  if (connected) await source.query('ROLLBACK').catch(() => undefined);
  console.error(error instanceof Error ? error.message : 'Migration failed.');
  process.exitCode = 1;
} finally {
  if (connected) await source.end();
}
