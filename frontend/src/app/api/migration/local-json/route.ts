import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { ConvexHttpClient } from 'convex/browser';
import { api } from '../../../../../convex/_generated/api';
import type { Doc } from '../../../../../convex/_generated/dataModel';
import { convexAuthNextjsAccessToken } from '@/lib/convexAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function timestamp(value: unknown, field: string, nullable = false): number | null {
  if ((value === null || value === undefined) && nullable) return null;
  const number = new Date(value as string | number | Date).getTime();
  if (!Number.isFinite(number)) throw new Error(`Invalid timestamp in ${field}.`);
  return number;
}

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function exactTimestamps(row: Record<string, unknown>, fields: string[]) {
  return Object.fromEntries(fields.filter((field) => row[field] !== null && row[field] !== undefined).map((field) => [field, String(row[field])]));
}

async function readLocalData() {
  const candidates = [
    path.resolve(process.cwd(), 'backend/data/calls.json'),
    path.resolve(process.cwd(), '../backend/data/calls.json'),
  ];
  for (const candidate of candidates) {
    try {
      return JSON.parse(await readFile(candidate, 'utf8')) as {
        calls: Record<string, unknown>[];
        stageResults: Record<string, unknown>[];
        summaries: Record<string, unknown>[];
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  throw new Error('Local call data file was not found.');
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) return NextResponse.json({ error: 'Request origin was rejected.' }, { status: 403 });
  let body: { expectedUserId?: string };
  try { body = await request.json() as { expectedUserId?: string }; }
  catch { return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 }); }
  if (!body.expectedUserId) return NextResponse.json({ error: 'Signed-in user ID is required.' }, { status: 400 });

  const token = await convexAuthNextjsAccessToken();
  if (!token) return NextResponse.json({ error: 'Sign in before importing local data.' }, { status: 401 });
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!convexUrl) return NextResponse.json({ error: 'Convex is not configured.' }, { status: 503 });
  const client = new ConvexHttpClient(convexUrl);
  client.setAuth(token);
  const user = await client.query(api.users.loggedInUser, {});
  if (!user || user._id !== body.expectedUserId) return NextResponse.json({ error: 'The signed-in account changed. Reload the page and try again.' }, { status: 403 });

  try {
    const source = await readLocalData();
    const calls = source.calls.map((row) => ({
      legacyId: String(row.id), contactName: text(row.contact_name), companyName: text(row.company_name), contactRole: text(row.contact_role),
      callPurpose: text(row.call_purpose), initialContext: text(row.initial_context), status: row.status as Doc<'calls'>['status'],
      finalOutcome: text(row.final_outcome) as Doc<'calls'>['finalOutcome'], doNotCallConfirmed: row.do_not_call_confirmed === true,
      finalNotes: text(row.final_notes), callbackAt: timestamp(row.callback_at, `calls.${String(row.id)}.callback_at`, true),
      startedAt: timestamp(row.started_at, `calls.${String(row.id)}.started_at`)!,
      completedAt: timestamp(row.completed_at, `calls.${String(row.id)}.completed_at`, true),
      createdAt: timestamp(row.created_at, `calls.${String(row.id)}.created_at`)!,
      updatedAt: timestamp(row.updated_at, `calls.${String(row.id)}.updated_at`)!,
      legacyTimestamps: exactTimestamps(row, ['started_at', 'completed_at', 'created_at', 'updated_at', 'callback_at']),
    }));
    const stages = source.stageResults.map((row) => ({
      legacyId: String(row.id), callLegacyId: String(row.call_id), stageNumber: Number(row.stage_number), stageStatus: row.stage_status as Doc<'callStageResults'>['stageStatus'],
      structuredResult: row.structured_result && typeof row.structured_result === 'object' ? row.structured_result as Record<string, unknown> : {}, notes: text(row.notes),
      createdAt: timestamp(row.created_at, `call_stage_results.${String(row.id)}.created_at`)!,
      updatedAt: timestamp(row.updated_at, `call_stage_results.${String(row.id)}.updated_at`)!,
      legacyTimestamps: exactTimestamps(row, ['created_at', 'updated_at']),
    }));
    const questions = source.stageResults.flatMap((stage) => {
      const stageQuestions = Array.isArray(stage.questions) ? stage.questions as Record<string, unknown>[] : [];
      return stageQuestions.map((row) => ({
        legacyId: String(row.id), stageResultLegacyId: String(stage.id), questionText: String(row.question_text ?? ''),
        source: row.source as Doc<'callStageQuestions'>['source'], asked: row.asked === true, response: text(row.response), position: Number(row.position),
        createdAt: timestamp(row.created_at ?? stage.created_at, `call_stage_questions.${String(row.id)}.created_at`)!,
        updatedAt: timestamp(row.updated_at ?? stage.updated_at, `call_stage_questions.${String(row.id)}.updated_at`)!,
        legacyTimestamps: exactTimestamps(row, ['created_at', 'updated_at']),
      }));
    });
    const summaries = source.summaries.map((row) => ({
      legacyId: String(row.id), callLegacyId: String(row.call_id), summaryText: String(row.summary_text ?? ''),
      modelName: text(row.model_name), sourceSnapshot: row.source_snapshot && typeof row.source_snapshot === 'object' ? row.source_snapshot as Record<string, unknown> : {}, sourceHash: text(row.source_hash),
      createdAt: timestamp(row.created_at, `call_summaries.${String(row.id)}.created_at`)!,
      legacyTimestamps: exactTimestamps(row, ['created_at']),
    }));
    const result = await client.mutation(api.migration.importLocalSnapshot, { calls, stages, questions, summaries });
    return NextResponse.json({ result });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Local data import failed.' }, { status: 400 });
  }
}
