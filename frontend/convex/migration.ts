import { v } from 'convex/values';
import { mutation } from './_generated/server';
import { requireAdmin, requireUser } from './lib/auth';
import { callOutcomeValidator, callStatusValidator, stageStatusValidator } from './validators';

const legacyTimestamps = v.optional(v.record(v.string(), v.string()));
const batchLimit = 100;
function checkBatch(rows: unknown[]) {
  if (rows.length > batchLimit) throw new Error(`Migration batches may contain at most ${batchLimit} records.`);
}

const localCall = v.object({
  legacyId: v.string(), contactName: v.union(v.string(), v.null()), companyName: v.union(v.string(), v.null()),
  contactRole: v.union(v.string(), v.null()), callPurpose: v.union(v.string(), v.null()), initialContext: v.union(v.string(), v.null()),
  status: callStatusValidator, finalOutcome: v.union(callOutcomeValidator, v.null()), doNotCallConfirmed: v.boolean(),
  finalNotes: v.union(v.string(), v.null()), callbackAt: v.union(v.number(), v.null()), startedAt: v.number(), completedAt: v.union(v.number(), v.null()),
  createdAt: v.number(), updatedAt: v.number(), legacyTimestamps,
});
const localStage = v.object({
  legacyId: v.string(), callLegacyId: v.string(), stageNumber: v.number(), stageStatus: stageStatusValidator,
  structuredResult: v.record(v.string(), v.any()), notes: v.union(v.string(), v.null()), createdAt: v.number(), updatedAt: v.number(), legacyTimestamps,
});
const localQuestion = v.object({
  legacyId: v.string(), stageResultLegacyId: v.string(), questionText: v.string(), source: v.union(v.literal('suggested'), v.literal('custom')),
  asked: v.boolean(), response: v.union(v.string(), v.null()), position: v.number(), createdAt: v.number(), updatedAt: v.number(), legacyTimestamps,
});
const localSummary = v.object({
  legacyId: v.string(), callLegacyId: v.string(), summaryText: v.string(), modelName: v.union(v.string(), v.null()),
  sourceSnapshot: v.record(v.string(), v.any()), sourceHash: v.union(v.string(), v.null()), createdAt: v.number(), legacyTimestamps,
});

// Local JSON import is scoped to the signed-in owner. The server route reads
// the local file, while this mutation derives ownership from Convex auth.
export const importLocalSnapshot = mutation({
  args: {
    calls: v.array(localCall), stages: v.array(localStage), questions: v.array(localQuestion), summaries: v.array(localSummary),
  },
  handler: async (ctx, rows) => {
    const user = await requireUser(ctx);
    for (const batch of [rows.calls, rows.stages, rows.questions, rows.summaries]) checkBatch(batch);
    const result = {
      calls: { inserted: 0, skipped: 0 }, stages: { inserted: 0, skipped: 0 },
      questions: { inserted: 0, skipped: 0 }, summaries: { inserted: 0, skipped: 0 },
    };

    for (const row of rows.calls) {
      const tooLong = [row.contactName, row.companyName, row.contactRole].some((value) => value !== null && value.length > 255)
        || (row.callPurpose !== null && row.callPurpose.length > 2000)
        || (row.initialContext !== null && row.initialContext.length > 4000);
      if (tooLong) throw new Error(`Call ${row.legacyId} contains a field that exceeds its limit.`);
      const existing = await ctx.db.query('calls').withIndex('by_legacy_id', (q) => q.eq('legacyId', row.legacyId)).unique();
      if (existing) {
        if (existing.ownerId !== user._id) throw new Error(`Call ${row.legacyId} belongs to another owner.`);
        result.calls.skipped += 1;
      } else {
        await ctx.db.insert('calls', { ...row, ownerId: user._id });
        result.calls.inserted += 1;
      }
    }
    for (const row of rows.stages) {
      if (!Number.isInteger(row.stageNumber) || row.stageNumber < 1 || row.stageNumber > 8) throw new Error(`Invalid stage number in ${row.legacyId}.`);
      const existing = await ctx.db.query('callStageResults').withIndex('by_legacy_id', (q) => q.eq('legacyId', row.legacyId)).unique();
      if (existing) {
        const parent = await ctx.db.get(existing.callId);
        if (!parent || parent.ownerId !== user._id) throw new Error(`Stage ${row.legacyId} belongs to another owner.`);
        result.stages.skipped += 1;
        continue;
      }
      const call = await ctx.db.query('calls').withIndex('by_legacy_id', (q) => q.eq('legacyId', row.callLegacyId)).unique();
      if (!call || call.ownerId !== user._id) throw new Error(`Call ${row.callLegacyId} is missing or belongs to another owner.`);
      const conflict = await ctx.db.query('callStageResults').withIndex('by_call_stage', (q) => q.eq('callId', call._id).eq('stageNumber', row.stageNumber)).unique();
      if (conflict) throw new Error(`Call ${row.callLegacyId} already has stage ${row.stageNumber}.`);
      await ctx.db.insert('callStageResults', { ...row, callId: call._id });
      result.stages.inserted += 1;
    }
    for (const row of rows.questions) {
      if (!row.questionText.trim() || row.questionText.length > 240 || (row.response !== null && row.response.length > 1000) || !Number.isInteger(row.position) || row.position < 0) throw new Error(`Invalid question ${row.legacyId}.`);
      const existing = await ctx.db.query('callStageQuestions').withIndex('by_legacy_id', (q) => q.eq('legacyId', row.legacyId)).unique();
      if (existing) {
        const parent = await ctx.db.get(existing.callId);
        if (!parent || parent.ownerId !== user._id) throw new Error(`Question ${row.legacyId} belongs to another owner.`);
        result.questions.skipped += 1;
        continue;
      }
      const stage = await ctx.db.query('callStageResults').withIndex('by_legacy_id', (q) => q.eq('legacyId', row.stageResultLegacyId)).unique();
      if (!stage) throw new Error(`Stage ${row.stageResultLegacyId} is missing.`);
      const call = await ctx.db.get(stage.callId);
      if (!call || call.ownerId !== user._id) throw new Error(`Stage ${row.stageResultLegacyId} belongs to another owner.`);
      const conflict = await ctx.db.query('callStageQuestions').withIndex('by_stage_result_position', (q) => q.eq('stageResultId', stage._id).eq('position', row.position)).unique();
      if (conflict) throw new Error(`Stage ${row.stageResultLegacyId} already has question position ${row.position}.`);
      await ctx.db.insert('callStageQuestions', { ...row, callId: call._id, stageResultId: stage._id, stageNumber: stage.stageNumber });
      result.questions.inserted += 1;
    }
    for (const row of rows.summaries) {
      if (!row.summaryText.trim() || row.summaryText.length > 6000) throw new Error(`Invalid summary ${row.legacyId}.`);
      const existing = await ctx.db.query('callSummaries').withIndex('by_legacy_id', (q) => q.eq('legacyId', row.legacyId)).unique();
      if (existing) {
        const parent = await ctx.db.get(existing.callId);
        if (!parent || parent.ownerId !== user._id) throw new Error(`Summary ${row.legacyId} belongs to another owner.`);
        result.summaries.skipped += 1;
        continue;
      }
      const call = await ctx.db.query('calls').withIndex('by_legacy_id', (q) => q.eq('legacyId', row.callLegacyId)).unique();
      if (!call || call.ownerId !== user._id) throw new Error(`Call ${row.callLegacyId} is missing or belongs to another owner.`);
      await ctx.db.insert('callSummaries', { ...row, callId: call._id });
      result.summaries.inserted += 1;
    }
    return result;
  },
});

export const importCalls = mutation({
  args: { rows: v.array(v.object({
    legacyId: v.string(), contactName: v.union(v.string(), v.null()), companyName: v.union(v.string(), v.null()),
    contactRole: v.union(v.string(), v.null()), callPurpose: v.union(v.string(), v.null()), initialContext: v.union(v.string(), v.null()),
    status: callStatusValidator, finalOutcome: v.union(callOutcomeValidator, v.null()), doNotCallConfirmed: v.boolean(),
    finalNotes: v.union(v.string(), v.null()), callbackAt: v.union(v.number(), v.null()), startedAt: v.number(), completedAt: v.union(v.number(), v.null()),
    createdAt: v.number(), updatedAt: v.number(), legacyTimestamps,
  })) },
  handler: async (ctx, { rows }) => {
    const admin = await requireAdmin(ctx); checkBatch(rows);
    const ids = new Set<string>(); let inserted = 0; let skipped = 0;
    for (const row of rows) {
      if (ids.has(row.legacyId)) throw new Error(`Duplicate call legacyId in batch: ${row.legacyId}`);
      ids.add(row.legacyId);
      const existing = await ctx.db.query('calls').withIndex('by_legacy_id', (q) => q.eq('legacyId', row.legacyId)).unique();
      if (existing) { if (existing.ownerId !== admin._id) throw new Error(`Call ${row.legacyId} belongs to another owner.`); skipped += 1; continue; }
      await ctx.db.insert('calls', { ...row, ownerId: admin._id }); inserted += 1;
    }
    return { inserted, skipped };
  },
});

export const importStages = mutation({
  args: { rows: v.array(v.object({ legacyId: v.string(), callLegacyId: v.string(), stageNumber: v.number(), stageStatus: stageStatusValidator, structuredResult: v.record(v.string(), v.any()), notes: v.union(v.string(), v.null()), createdAt: v.number(), updatedAt: v.number(), legacyTimestamps })) },
  handler: async (ctx, { rows }) => {
    const admin = await requireAdmin(ctx); checkBatch(rows);
    let inserted = 0; let skipped = 0;
    for (const row of rows) {
      if (!Number.isInteger(row.stageNumber) || row.stageNumber < 1 || row.stageNumber > 8) throw new Error(`Invalid stage number in ${row.legacyId}.`);
      const existing = await ctx.db.query('callStageResults').withIndex('by_legacy_id', (q) => q.eq('legacyId', row.legacyId)).unique();
      if (existing) {
        const existingCall = await ctx.db.get(existing.callId);
        if (!existingCall || existingCall.ownerId !== admin._id) throw new Error(`Stage ${row.legacyId} belongs to another owner.`);
        skipped += 1; continue;
      }
      const call = await ctx.db.query('calls').withIndex('by_legacy_id', (q) => q.eq('legacyId', row.callLegacyId)).unique();
      if (!call) throw new Error(`Missing parent call ${row.callLegacyId} for stage ${row.legacyId}.`);
      if (call.ownerId !== admin._id) throw new Error(`Parent call ${row.callLegacyId} belongs to another owner.`);
      const conflict = await ctx.db.query('callStageResults').withIndex('by_call_stage', (q) => q.eq('callId', call._id).eq('stageNumber', row.stageNumber)).unique();
      if (conflict) throw new Error(`Call ${row.callLegacyId} already has stage ${row.stageNumber}.`);
      await ctx.db.insert('callStageResults', { callId: call._id, legacyId: row.legacyId, legacyTimestamps: row.legacyTimestamps, stageNumber: row.stageNumber, stageStatus: row.stageStatus, structuredResult: row.structuredResult, notes: row.notes, createdAt: row.createdAt, updatedAt: row.updatedAt });
      inserted += 1;
    }
    return { inserted, skipped };
  },
});

export const importQuestions = mutation({
  args: { rows: v.array(v.object({ legacyId: v.string(), stageResultLegacyId: v.string(), questionText: v.string(), source: v.union(v.literal('suggested'), v.literal('custom')), asked: v.boolean(), response: v.union(v.string(), v.null()), position: v.number(), createdAt: v.number(), updatedAt: v.number(), legacyTimestamps })) },
  handler: async (ctx, { rows }) => {
    const admin = await requireAdmin(ctx); checkBatch(rows);
    let inserted = 0; let skipped = 0;
    for (const row of rows) {
      const existing = await ctx.db.query('callStageQuestions').withIndex('by_legacy_id', (q) => q.eq('legacyId', row.legacyId)).unique();
      if (existing) {
        const existingCall = await ctx.db.get(existing.callId);
        if (!existingCall || existingCall.ownerId !== admin._id) throw new Error(`Question ${row.legacyId} belongs to another owner.`);
        skipped += 1; continue;
      }
      const stage = await ctx.db.query('callStageResults').withIndex('by_legacy_id', (q) => q.eq('legacyId', row.stageResultLegacyId)).unique();
      if (!stage) throw new Error(`Missing stage ${row.stageResultLegacyId} for question ${row.legacyId}.`);
      const parentCall = await ctx.db.get(stage.callId);
      if (!parentCall || parentCall.ownerId !== admin._id) throw new Error(`Parent stage ${row.stageResultLegacyId} belongs to another owner.`);
      if (row.questionText.length < 1 || row.questionText.length > 240 || (row.response !== null && row.response.length > 1000) || !Number.isInteger(row.position) || row.position < 0) throw new Error(`Invalid question ${row.legacyId}.`);
      const conflict = await ctx.db.query('callStageQuestions').withIndex('by_stage_result_position', (q) => q.eq('stageResultId', stage._id).eq('position', row.position)).unique();
      if (conflict) throw new Error(`Duplicate question position for stage ${row.stageResultLegacyId}.`);
      await ctx.db.insert('callStageQuestions', { callId: stage.callId, stageResultId: stage._id, stageNumber: stage.stageNumber, legacyId: row.legacyId, legacyTimestamps: row.legacyTimestamps, questionText: row.questionText, source: row.source, asked: row.asked, response: row.response, position: row.position, createdAt: row.createdAt, updatedAt: row.updatedAt });
      inserted += 1;
    }
    return { inserted, skipped };
  },
});

export const importSummaries = mutation({
  args: { rows: v.array(v.object({ legacyId: v.string(), callLegacyId: v.string(), summaryText: v.string(), modelName: v.union(v.string(), v.null()), sourceSnapshot: v.record(v.string(), v.any()), sourceHash: v.union(v.string(), v.null()), createdAt: v.number(), legacyTimestamps })) },
  handler: async (ctx, { rows }) => {
    const admin = await requireAdmin(ctx); checkBatch(rows);
    let inserted = 0; let skipped = 0;
    for (const row of rows) {
      const existing = await ctx.db.query('callSummaries').withIndex('by_legacy_id', (q) => q.eq('legacyId', row.legacyId)).unique();
      if (existing) {
        const existingCall = await ctx.db.get(existing.callId);
        if (!existingCall || existingCall.ownerId !== admin._id) throw new Error(`Summary ${row.legacyId} belongs to another owner.`);
        skipped += 1; continue;
      }
      const call = await ctx.db.query('calls').withIndex('by_legacy_id', (q) => q.eq('legacyId', row.callLegacyId)).unique();
      if (!call) throw new Error(`Missing parent call ${row.callLegacyId} for summary ${row.legacyId}.`);
      if (call.ownerId !== admin._id) throw new Error(`Parent call ${row.callLegacyId} belongs to another owner.`);
      if (!row.summaryText.trim() || row.summaryText.length > 6000) throw new Error(`Invalid summary ${row.legacyId}.`);
      await ctx.db.insert('callSummaries', { callId: call._id, legacyId: row.legacyId, legacyTimestamps: row.legacyTimestamps, summaryText: row.summaryText, modelName: row.modelName, sourceSnapshot: row.sourceSnapshot, sourceHash: row.sourceHash, createdAt: row.createdAt });
      inserted += 1;
    }
    return { inserted, skipped };
  },
});
