"use node";
import { v } from 'convex/values';
import { action, internalAction } from './_generated/server';
import { api, internal } from './_generated/api';
import { createSummaryContext } from './lib/summary';
import type { Call, CallStageResult } from './lib/domainTypes';
import type { Doc } from './_generated/dataModel';

type CallDetail = Doc<'calls'> & { stageResults: Array<Doc<'callStageResults'> & { questions: Doc<'callStageQuestions'>[] }>; summary: Doc<'callSummaries'> | null };

function asLegacyCall(call: Doc<'calls'>): Call {
  return {
    id: call.legacyId ?? call._id,
    contact_name: call.contactName, company_name: call.companyName, contact_role: call.contactRole,
    call_purpose: call.callPurpose, initial_context: call.initialContext, status: call.status,
    final_outcome: call.finalOutcome, do_not_call_confirmed: call.doNotCallConfirmed,
    final_notes: call.finalNotes, callback_at: call.callbackAt === null ? null : new Date(call.callbackAt).toISOString(),
    started_at: new Date(call.startedAt).toISOString(), completed_at: call.completedAt === null ? null : new Date(call.completedAt).toISOString(),
    created_at: new Date(call.createdAt).toISOString(), updated_at: new Date(call.updatedAt).toISOString(),
  };
}

function asLegacyStages(detail: CallDetail, call: Call): CallStageResult[] {
  return detail.stageResults.map((stage) => ({
    id: stage.legacyId ?? stage._id, call_id: call.id, stage_number: stage.stageNumber,
    stage_status: stage.stageStatus, structured_result: stage.structuredResult, notes: stage.notes,
    created_at: new Date(stage.createdAt).toISOString(), updated_at: new Date(stage.updatedAt).toISOString(),
    questions: stage.questions.map((question) => ({ id: question.legacyId ?? question._id, question_text: question.questionText, source: question.source, asked: question.asked, response: question.response, position: question.position })),
  }));
}

export const generate = action({
  args: { callId: v.id('calls') },
  handler: async (ctx, { callId }): Promise<Doc<'callSummaries'>> => {
    const user = await ctx.runQuery(api.users.loggedInUser, {});
    if (!user) throw new Error('Authentication required.');
    const detail = await ctx.runQuery(api.calls.getById, { callId }) as CallDetail;
    if (detail.status !== 'completed') throw new Error('A summary is available after the call is completed.');
    const call = asLegacyCall(detail);
    const stages = asLegacyStages(detail, call);
    const context = await createSummaryContext(call, stages);
    const existing = detail.summary;
    if (existing && existing.sourceHash === context.sourceHash && existing.modelName && existing.modelName !== 'local-deterministic-summary') return existing;
    const generated = await ctx.runAction(internal.ai.generateSummaryText, { call, stages });
    const snapshot = {
      call_id: call.id, stage_count: stages.length, final_outcome: call.final_outcome,
      prompt_version: context.promptVersion, output_contract_version: context.outputContractVersion,
      source_hash: context.sourceHash,
    };
    const saved = await ctx.runMutation(internal.summaryStorage.saveGenerated, {
      callId, ownerId: user._id, expectedUpdatedAt: detail.updatedAt, sourceHash: context.sourceHash,
      summaryText: generated.summary, modelName: generated.modelName, sourceSnapshot: snapshot,
    });
    if (!saved) throw new Error('Unable to save generated summary.');
    return saved;
  },
});

export const saveFallback = internalAction({
  args: { callId: v.id('calls') },
  handler: async (ctx, { callId }): Promise<Doc<'callSummaries'> | null> => {
    const source = await ctx.runQuery(internal.summaryStorage.readSource, { callId });
    if (!source || source.call.status !== 'completed') return null;
    const call = asLegacyCall(source.call);
    const stages = source.stageResults.map((stage) => ({
      id: stage.legacyId ?? stage._id, call_id: call.id, stage_number: stage.stageNumber,
      stage_status: stage.stageStatus, structured_result: stage.structuredResult, notes: stage.notes,
      created_at: new Date(stage.createdAt).toISOString(), updated_at: new Date(stage.updatedAt).toISOString(),
      questions: stage.questions.map((question) => ({ id: question.legacyId ?? question._id, question_text: question.questionText, source: question.source, asked: question.asked, response: question.response, position: question.position })),
    })) as CallStageResult[];
    const context = await createSummaryContext(call, stages);
    const existing = await ctx.runQuery(internal.summaryStorage.getBySourceHash, { callId, sourceHash: context.sourceHash });
    if (existing) return existing;
    const generated = await ctx.runAction(internal.ai.generateSummaryText, { call, stages, forceFallback: true });
    const saved = await ctx.runMutation(internal.summaryStorage.saveGenerated, {
      callId, ownerId: source.call.ownerId, expectedUpdatedAt: source.call.updatedAt,
      sourceHash: context.sourceHash, summaryText: generated.summary, modelName: generated.modelName,
      sourceSnapshot: { call_id: call.id, stage_count: stages.length, final_outcome: call.final_outcome, prompt_version: context.promptVersion, output_contract_version: context.outputContractVersion, source_hash: context.sourceHash },
    });
    if (!saved) throw new Error('Unable to save fallback summary.');
    return saved;
  },
});
