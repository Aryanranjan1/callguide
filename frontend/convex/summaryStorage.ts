import { v } from 'convex/values';
import { internalMutation, internalQuery } from './_generated/server';

export const readSource = internalQuery({
  args: { callId: v.id('calls') },
  handler: async (ctx, { callId }) => {
    const call = await ctx.db.get(callId);
    if (!call) return null;
    const stageResults = await ctx.db.query('callStageResults').withIndex('by_call_stage', (q) => q.eq('callId', callId)).collect();
    const stages = await Promise.all(stageResults.map(async (stage) => ({
      ...stage,
      questions: await ctx.db.query('callStageQuestions').withIndex('by_stage_result_position', (q) => q.eq('stageResultId', stage._id)).collect(),
    })));
    return { call, stageResults: stages };
  },
});

export const getBySourceHash = internalQuery({
  args: { callId: v.id('calls'), sourceHash: v.string() },
  handler: async (ctx, args) => ctx.db.query('callSummaries').withIndex('by_call_source_hash', (q) => q.eq('callId', args.callId).eq('sourceHash', args.sourceHash)).unique(),
});

export const saveGenerated = internalMutation({
  args: {
    callId: v.id('calls'), ownerId: v.id('users'), expectedUpdatedAt: v.number(), sourceHash: v.string(),
    summaryText: v.string(), modelName: v.string(), sourceSnapshot: v.record(v.string(), v.any()),
  },
  handler: async (ctx, args) => {
    const call = await ctx.db.get(args.callId);
    if (!call || call.ownerId !== args.ownerId || call.status !== 'completed') throw new Error('Call not found or no longer available.');
    if (call.updatedAt !== args.expectedUpdatedAt) throw new Error('Call data changed during summary generation. Please retry.');
    if (!args.summaryText.trim() || args.summaryText.length > 6000) throw new Error('Summary output is invalid.');
    const existing = await ctx.db.query('callSummaries').withIndex('by_call_source_hash', (q) => q.eq('callId', args.callId).eq('sourceHash', args.sourceHash)).unique();
    if (existing) {
      await ctx.db.patch(existing._id, {
        summaryText: args.summaryText,
        modelName: args.modelName,
        sourceSnapshot: args.sourceSnapshot,
        sourceUpdatedAt: args.expectedUpdatedAt,
        createdAt: Date.now(),
      });
      return await ctx.db.get(existing._id);
    }
    const id = await ctx.db.insert('callSummaries', {
      callId: args.callId, summaryText: args.summaryText, modelName: args.modelName,
      sourceSnapshot: args.sourceSnapshot, sourceHash: args.sourceHash, sourceUpdatedAt: args.expectedUpdatedAt, createdAt: Date.now(),
    });
    return await ctx.db.get(id);
  },
});
