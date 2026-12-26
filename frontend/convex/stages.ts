import { v } from 'convex/values';
import { mutation } from './_generated/server';
import { requireOwnedCall } from './lib/auth';
import { questionInputValidator, stageStatusValidator } from './validators';

const interactions: Record<number, string[]> = {
  1: ['right_person', 'reception', 'cant_talk_now', 'wrong_number'],
  2: ['understood', 'asked_what_we_do', 'asked_why_free', 'asked_source_of_number'],
  3: ['clear_yes', 'call_later', 'clear_no', 'continued_without_yes'],
  4: ['described_work', 'corrected_us', 'asked_about_us', 'not_their_area'],
  5: ['stated_goal', 'no_need', 'only_yes_no', 'asked_what_we_can_do'],
  6: ['not_right_person', 'has_provider', 'send_details_first', 'no_reason'],
  7: ['time_agreed', 'agreed_to_receive', 'referred', 'nothing_agreed'],
};

function validateStructured(stage: number, data: Record<string, unknown>) {
  const keys = stage === 1 ? ['interaction', 'flags'] : stage === 5 ? ['interaction', 'need'] : stage === 6 ? ['interaction', 'objection'] : stage === 7 ? ['interaction', 'next_step', 'next_step_owner', 'next_step_channel', 'referral_details', 'referral_contact_provided'] : interactions[stage] ? ['interaction'] : [];
  if (Object.keys(data).some((key) => !keys.includes(key))) throw new Error('Structured stage data contains unsupported fields.');
  if (interactions[stage] && data.interaction !== undefined && data.interaction !== '' && !interactions[stage].includes(String(data.interaction))) throw new Error('Stage result is not valid for this stage.');
  if (!interactions[stage] && 'interaction' in data) throw new Error('This stage does not accept an interaction value.');
  if (stage === 1 && data.flags !== undefined) {
    const flags = data.flags as Record<string, unknown>;
    if (!flags || Object.keys(flags).some((key) => !['language_handoff', 'poor_line'].includes(key)) || Object.values(flags).some((value) => typeof value !== 'boolean')) throw new Error('Stage flags are invalid.');
  }
  for (const field of ['need', 'objection', 'next_step', 'referral_details']) if (data[field] !== undefined && (typeof data[field] !== 'string' || data[field].length > 1000)) throw new Error(`${field} must be text no longer than 1,000 characters.`);
  if (stage === 7) {
    const allowed: Record<string, string[]> = { next_step_owner: ['time_agreed'], next_step_channel: ['agreed_to_receive'], referral_details: ['referred'], referral_contact_provided: ['referred'], next_step: ['time_agreed', 'agreed_to_receive', 'referred'] };
    for (const [field, states] of Object.entries(allowed)) if (data[field] !== undefined && !states.includes(String(data.interaction))) throw new Error(`${field} is not valid for this stage result.`);
    if (data.next_step_owner !== undefined && !['prospect', 'caller'].includes(String(data.next_step_owner))) throw new Error('Next-step owner is invalid.');
    if (data.next_step_channel !== undefined && !['email', 'whatsapp'].includes(String(data.next_step_channel))) throw new Error('Next-step channel is invalid.');
    if (data.referral_contact_provided !== undefined && !['provided', 'vague'].includes(String(data.referral_contact_provided))) throw new Error('Referral contact status is invalid.');
  }
}

export const save = mutation({
  args: {
    callId: v.id('calls'), stageNumber: v.number(), stageStatus: stageStatusValidator,
    notes: v.union(v.string(), v.null()), structuredResult: v.record(v.string(), v.any()),
    questions: v.optional(v.array(questionInputValidator)), callbackAt: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, args) => {
    const { call } = await requireOwnedCall(ctx, args.callId);
    if (call.status === 'completed') throw new Error('Completed calls cannot be updated.');
    if (!Number.isInteger(args.stageNumber) || args.stageNumber < 1 || args.stageNumber > 8) throw new Error('Stage number must be between 1 and 8.');
    if (args.notes !== null && args.notes.length > 4000) throw new Error('Stage notes must be no longer than 4,000 characters.');
    validateStructured(args.stageNumber, args.structuredResult);
    if (args.questions && args.questions.length > 40) throw new Error('A stage can have no more than 40 questions.');
    for (const [position, question] of (args.questions ?? []).entries()) {
      if (!question.questionText.trim() || question.questionText.length > 240 || question.position !== position || (question.response !== null && question.response.length > 1000)) throw new Error('A stage question is invalid.');
    }
    if (args.callbackAt !== undefined) {
      const interaction = args.structuredResult.interaction;
      const valid = args.callbackAt === null || (args.stageNumber === 3 && interaction === 'call_later') || (args.stageNumber === 7 && interaction === 'time_agreed');
      if (!valid || ![3, 7].includes(args.stageNumber)) throw new Error('Callback time is only valid for a recorded call-later or agreed-time result.');
    }
    const now = Date.now();
    const existing = await ctx.db.query('callStageResults').withIndex('by_call_stage', (q) => q.eq('callId', call._id).eq('stageNumber', args.stageNumber)).unique();
    let stageResultId;
    if (existing) {
      stageResultId = existing._id;
      await ctx.db.patch(existing._id, { stageStatus: args.stageStatus, notes: args.notes?.trim() || null, structuredResult: args.structuredResult, updatedAt: now });
    } else {
      stageResultId = await ctx.db.insert('callStageResults', { callId: call._id, stageNumber: args.stageNumber, stageStatus: args.stageStatus, notes: args.notes?.trim() || null, structuredResult: args.structuredResult, createdAt: now, updatedAt: now });
    }
    if (args.questions !== undefined) {
      const existingQuestions = await ctx.db.query('callStageQuestions').withIndex('by_stage_result_position', (q) => q.eq('stageResultId', stageResultId)).collect();
      for (const question of existingQuestions) await ctx.db.delete(question._id);
      for (const question of args.questions) await ctx.db.insert('callStageQuestions', { ...question, callId: call._id, stageResultId, stageNumber: args.stageNumber, questionText: question.questionText.trim(), createdAt: now, updatedAt: now });
    }
    await ctx.db.patch(call._id, { updatedAt: now, ...(args.callbackAt === undefined ? {} : { callbackAt: args.callbackAt }) });
    return await ctx.db.get(stageResultId);
  },
});
