import { v } from 'convex/values';
import { action } from './_generated/server';
import { internal } from './_generated/api';
import { api } from './_generated/api';
import type { Call, CallStageResult } from './lib/domainTypes';
import type { QuestionGenerationResult } from './lib/questions';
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

export const generate = action({
  args: { callId: v.id('calls'), stageNumber: v.number(), forceRefresh: v.optional(v.boolean()) },
  handler: async (ctx, { callId, stageNumber }): Promise<QuestionGenerationResult> => {
    if (!Number.isInteger(stageNumber) || stageNumber < 1 || stageNumber > 8) throw new Error('Stage number must be between 1 and 8.');
    const detail = await ctx.runQuery(api.calls.getById, { callId }) as CallDetail;
    const call = asLegacyCall(detail);
    const stages: CallStageResult[] = detail.stageResults.map((stage) => ({
      id: stage.legacyId ?? stage._id, call_id: call.id, stage_number: stage.stageNumber,
      stage_status: stage.stageStatus, structured_result: stage.structuredResult, notes: stage.notes,
      created_at: new Date(stage.createdAt).toISOString(), updated_at: new Date(stage.updatedAt).toISOString(),
      questions: stage.questions.map((question) => ({ id: question.legacyId ?? question._id, question_text: question.questionText, source: question.source, asked: question.asked, response: question.response, position: question.position })),
    }));
    return await ctx.runAction(internal.ai.generateQuestionSuggestions, { call, stages, stageNumber });
  },
});
