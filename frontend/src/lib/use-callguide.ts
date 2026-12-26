'use client';

import { useAction, useConvex, useMutation } from 'convex/react';
import { useMemo } from 'react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import type { Call, CallAnalytics, CallDetail, CallListFilters, CallListPage, CallOutcome, CallStageResult, CallSummary, QuestionGenerationResult, StageQuestion } from './types';

type ConvexCall = {
  _id: Id<'calls'>; legacyId?: string; contactName: string | null; companyName: string | null; contactRole: string | null;
  callPurpose: string | null; initialContext: string | null; status: Call['status']; finalOutcome: Call['final_outcome'];
  doNotCallConfirmed: boolean; finalNotes: string | null; callbackAt: number | null; startedAt: number; completedAt: number | null;
  createdAt: number; updatedAt: number; stage_count?: number; summary_preview?: string | null;
};
type ConvexStage = {
  _id: Id<'callStageResults'>; legacyId?: string; callId: Id<'calls'>; stageNumber: number; stageStatus: CallStageResult['stage_status'];
  structuredResult: Record<string, unknown>; notes: string | null; createdAt: number; updatedAt: number;
  questions?: Array<{ _id: Id<'callStageQuestions'>; legacyId?: string; questionText: string; source: StageQuestion['source']; asked: boolean; response: string | null; position: number }>;
};
type ConvexSummary = { _id: Id<'callSummaries'>; callId: Id<'calls'>; summaryText: string; modelName: string | null; sourceSnapshot: Record<string, unknown>; sourceHash: string | null; createdAt: number };

const iso = (value: number | null) => value === null ? null : new Date(value).toISOString();
function mapCall(call: ConvexCall): Call {
  return {
    id: call._id, contact_name: call.contactName, company_name: call.companyName, contact_role: call.contactRole,
    call_purpose: call.callPurpose, initial_context: call.initialContext, status: call.status,
    final_outcome: call.finalOutcome, do_not_call_confirmed: call.doNotCallConfirmed, final_notes: call.finalNotes,
    callback_at: iso(call.callbackAt), started_at: new Date(call.startedAt).toISOString(), completed_at: iso(call.completedAt),
    created_at: new Date(call.createdAt).toISOString(), updated_at: new Date(call.updatedAt).toISOString(),
    stage_count: call.stage_count, summary_preview: call.summary_preview ?? undefined,
  };
}
function mapStage(stage: ConvexStage): CallStageResult {
  return {
    id: stage._id, call_id: stage.callId, stage_number: stage.stageNumber, stage_status: stage.stageStatus,
    structured_result: stage.structuredResult, notes: stage.notes, created_at: new Date(stage.createdAt).toISOString(),
    updated_at: new Date(stage.updatedAt).toISOString(),
    questions: stage.questions?.map((question) => ({ id: question._id, question_text: question.questionText, source: question.source, asked: question.asked, response: question.response, position: question.position })),
  };
}
function mapSummary(summary: ConvexSummary | null): CallSummary | null {
  return summary ? { id: summary._id, call_id: summary.callId, summary_text: summary.summaryText, model_name: summary.modelName, source_snapshot: summary.sourceSnapshot, source_hash: summary.sourceHash, created_at: new Date(summary.createdAt).toISOString() } : null;
}
function timestamp(date: string) { return new Date(date).getTime(); }

export function useCallGuide() {
  const convex = useConvex();
  const createMutation = useMutation(api.calls.create);
  const saveMutation = useMutation(api.stages.save);
  const closeMutation = useMutation(api.calls.close);
  const questionsAction = useAction(api.questions.generate);
  const summaryAction = useAction(api.summaries.generate);

  return useMemo(() => ({
    async createCall(input: Record<string, string>) {
      const call = await createMutation({ contactName: input.contact_name ?? '', companyName: input.company_name ?? '', contactRole: input.contact_role ?? '', callPurpose: input.call_purpose ?? '', initialContext: input.initial_context ?? null });
      return mapCall(call as ConvexCall);
    },
    async loadCall(id: string): Promise<CallDetail> {
      const detail = await convex.query(api.calls.getById, { callId: id as Id<'calls'> });
      return { ...mapCall(detail as ConvexCall), stageResults: (detail.stageResults as ConvexStage[]).map(mapStage), summary: mapSummary(detail.summary as ConvexSummary | null) };
    },
    async listCallsPage(filters: CallListFilters, cursor?: string | null): Promise<CallListPage> {
      const result = await convex.query(api.calls.list, {
        query: filters.query.trim(), ...(filters.status === 'all' ? {} : { status: filters.status }),
        ...(filters.outcome === 'all' ? {} : { outcome: filters.outcome }),
        ...(filters.dateFrom ? { startedAfter: timestamp(`${filters.dateFrom}T00:00:00`) } : {}),
        ...(filters.dateTo ? { startedBefore: timestamp(`${filters.dateTo}T00:00:00`) + 86_400_000 } : {}),
        sort: filters.sort, limit: 10, cursor: cursor ?? null,
      });
      return { calls: (result.calls as ConvexCall[]).map(mapCall), nextCursor: result.nextCursor, totalCount: result.totalCount, pageCount: result.calls.length, hasMore: result.hasMore };
    },
    async listUpcomingCallbacks() {
      return (await convex.query(api.callbacks.list, {})).map((call) => mapCall(call as ConvexCall));
    },
    async loadCallAnalytics(period: 'daily' | 'weekly', timeZone: string, dateFrom?: string, dateTo?: string): Promise<CallAnalytics> {
      return await convex.query(api.analytics.get, { period, timeZone, ...(dateFrom ? { dateFrom } : {}), ...(dateTo ? { dateTo } : {}) }) as CallAnalytics;
    },
    async saveStage(callId: string, stageNumber: number, notes: string, structuredResult: Record<string, unknown>, stageStatus: 'in_progress' | 'completed' = notes.trim() ? 'completed' : 'in_progress', questions?: StageQuestion[], callbackAt?: string | null) {
      const result = await saveMutation({ callId: callId as Id<'calls'>, stageNumber, notes, structuredResult, stageStatus, ...(questions === undefined ? {} : { questions: questions.map(({ question_text, source, asked, response, position }) => ({ questionText: question_text, source, asked, response, position })) }), ...(callbackAt === undefined ? {} : { callbackAt: callbackAt === null ? null : timestamp(callbackAt) }) });
      return mapStage(result as ConvexStage);
    },
    async closeCall(callId: string, finalOutcome: CallOutcome, finalNotes?: string, doNotCallConfirmed?: boolean, callbackAt?: string | null) {
      const result = await closeMutation({ callId: callId as Id<'calls'>, finalOutcome, finalNotes: finalNotes ?? null, ...(doNotCallConfirmed ? { doNotCallConfirmed: true } : {}), ...(callbackAt === undefined ? {} : { callbackAt: callbackAt === null ? null : timestamp(callbackAt) }) });
      return mapCall(result as ConvexCall);
    },
    generateQuestions(callId: string, stageNumber: number, forceRefresh = false) {
      return questionsAction({ callId: callId as Id<'calls'>, stageNumber, forceRefresh }) as Promise<QuestionGenerationResult>;
    },
    async generateSummary(callId: string): Promise<CallSummary> {
      const summary = mapSummary(await summaryAction({ callId: callId as Id<'calls'> }) as ConvexSummary);
      if (!summary) throw new Error('Summary generation returned no summary.');
      return summary;
    },
  }), [convex, createMutation, saveMutation, closeMutation, questionsAction, summaryAction]);
}
