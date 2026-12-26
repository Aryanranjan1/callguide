import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { requireOwnedCall, requireUser } from './lib/auth';
import { internal } from './_generated/api';
import { callInputValidator, callStatusValidator } from './validators';

const nullableText = (maximum: number, value: string | null) => {
  if (value !== null && value.length > maximum) throw new Error(`Text must be ${maximum} characters or fewer.`);
  return value?.trim() || null;
};

const filterArgs = {
  query: v.optional(v.string()),
  status: v.optional(callStatusValidator),
  outcome: v.optional(v.string()),
  startedAfter: v.optional(v.number()),
  startedBefore: v.optional(v.number()),
  sort: v.optional(v.union(v.literal('newest'), v.literal('oldest'))),
  limit: v.optional(v.number()),
  cursor: v.optional(v.union(v.string(), v.null())),
};

export const create = mutation({
  args: callInputValidator,
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const limits: Record<string, number> = { contactName: 255, companyName: 255, contactRole: 255, callPurpose: 2000, initialContext: 4000 };
    for (const [field, max] of Object.entries(limits)) {
      const value = args[field as keyof typeof args];
      if (value !== null && value.length > max) throw new Error(`${field} must be ${max} characters or fewer.`);
    }
    for (const field of ['contactName', 'companyName', 'contactRole', 'callPurpose'] as const) {
      if (!args[field].trim()) throw new Error(`${field} is required.`);
    }
    const now = Date.now();
    const id = await ctx.db.insert('calls', {
      ownerId: user._id,
      contactName: nullableText(255, args.contactName),
      companyName: nullableText(255, args.companyName),
      contactRole: nullableText(255, args.contactRole),
      callPurpose: nullableText(2000, args.callPurpose),
      initialContext: nullableText(4000, args.initialContext),
      status: 'in_progress', finalOutcome: null, doNotCallConfirmed: false,
      finalNotes: null, callbackAt: null, startedAt: now, completedAt: null,
      createdAt: now, updatedAt: now,
    });
    return await ctx.db.get(id);
  },
});

export const list = query({
  args: filterArgs,
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const limit = args.limit ?? 10;
    if (!Number.isInteger(limit) || limit < 1 || limit > 200) throw new Error('Limit must be from 1 to 200.');
    const queryText = (args.query ?? '').trim().toLocaleLowerCase();
    if (queryText.length > 255) throw new Error('Search query is too long.');
    if (args.startedAfter !== undefined && args.startedBefore !== undefined && args.startedAfter >= args.startedBefore) throw new Error('Date range is invalid.');
    const sort = args.sort ?? 'newest';
    const filterKey = JSON.stringify([queryText, args.status ?? null, args.outcome ?? null, args.startedAfter ?? null, args.startedBefore ?? null, sort]);
    const all = await ctx.db.query('calls').withIndex('by_owner', (q) => q.eq('ownerId', user._id)).collect();
    const filtered = all.filter((call) => {
      if (args.status && call.status !== args.status) return false;
      if (args.outcome && call.finalOutcome !== args.outcome) return false;
      if (args.startedAfter !== undefined && call.startedAt < args.startedAfter) return false;
      if (args.startedBefore !== undefined && call.startedAt >= args.startedBefore) return false;
      if (queryText && ![call.contactName, call.companyName, call.contactRole, call.callPurpose, call.initialContext, call.finalNotes].some((part) => part?.toLocaleLowerCase().includes(queryText))) return false;
      return true;
    });
    const compare = (a: { createdAt: number; _id?: string; id?: string }, b: { createdAt: number; _id?: string; id?: string }) => a.createdAt === b.createdAt ? (a._id ?? a.id ?? '').localeCompare(b._id ?? b.id ?? '') : a.createdAt - b.createdAt;
    let snapshot = filtered.reduce<typeof filtered[number] | null>((latest, call) => !latest || compare(call, latest) > 0 ? call : latest, null);
    let last: { createdAt: number; id: string } | null = null;
    if (args.cursor) {
      try {
        const decoded = JSON.parse(decodeURIComponent(args.cursor)) as { filterKey?: string; snapshotCreatedAt?: number; snapshotId?: string; createdAt?: number; id?: string };
        if (decoded.filterKey !== filterKey || !Number.isFinite(decoded.snapshotCreatedAt) || typeof decoded.snapshotId !== 'string' || !Number.isFinite(decoded.createdAt) || typeof decoded.id !== 'string') throw new Error('bad cursor');
        snapshot = filtered.find((call) => call._id === decoded.snapshotId && call.createdAt === decoded.snapshotCreatedAt) ?? null;
        if (!snapshot) return { calls: [], totalCount: 0, hasMore: false, nextCursor: null };
        last = { createdAt: decoded.createdAt!, id: decoded.id! };
      } catch { throw new Error('Call list cursor is invalid or does not match the filters.'); }
    }
    const withinSnapshot = snapshot ? filtered.filter((call) => compare(call, snapshot!) <= 0) : [];
    const pageRows = withinSnapshot.sort((a, b) => sort === 'newest' ? compare(b, a) : compare(a, b))
      .filter((call) => !last || (sort === 'newest' ? compare(call, last!) < 0 : compare(call, last!) > 0));
    const page = pageRows.slice(0, limit);
    const hasMore = pageRows.length > limit;
    const next = hasMore && page.length ? page[page.length - 1] : null;
    const calls = await Promise.all(page.map(async (call) => {
      const stages = await ctx.db.query('callStageResults').withIndex('by_call_stage', (q) => q.eq('callId', call._id)).collect();
      const summaries = await ctx.db.query('callSummaries').withIndex('by_call_created', (q) => q.eq('callId', call._id)).order('desc').take(1);
      return { ...call, stage_count: stages.length, summary_preview: summaries[0]?.summaryText.slice(0, 180) ?? null };
    }));
    const nextCursor = next && snapshot ? globalThis.encodeURIComponent(JSON.stringify({ filterKey, snapshotCreatedAt: snapshot.createdAt, snapshotId: snapshot._id, createdAt: next.createdAt, id: next._id })) : null;
    return { calls, totalCount: withinSnapshot.length, hasMore, nextCursor };
  },
});

export const getById = query({
  args: { callId: v.id('calls') },
  handler: async (ctx, { callId }) => {
    const { call } = await requireOwnedCall(ctx, callId);
    const stageResults = await ctx.db.query('callStageResults').withIndex('by_call_stage', (q) => q.eq('callId', callId)).collect();
    const stages = await Promise.all(stageResults.sort((a, b) => a.stageNumber - b.stageNumber).map(async (stage) => ({
      ...stage,
      questions: (await ctx.db.query('callStageQuestions').withIndex('by_stage_result_position', (q) => q.eq('stageResultId', stage._id)).collect()).sort((a, b) => a.position - b.position),
    })));
    const summary = await ctx.db.query('callSummaries').withIndex('by_call_created', (q) => q.eq('callId', callId)).order('desc').first();
    return { ...call, stageResults: stages, summary: summary && (summary.sourceUpdatedAt === undefined || summary.sourceUpdatedAt === call.updatedAt) ? summary : null };
  },
});

export const close = mutation({
  args: {
    callId: v.id('calls'), finalOutcome: v.union(
      v.literal('next_step_agreed'), v.literal('agreed_to_receive_report'), v.literal('interested'),
      v.literal('follow_up'), v.literal('call_again'), v.literal('not_interested'), v.literal('do_not_call'),
      v.literal('wrong_person'), v.literal('moved_company'),
    ),
    finalNotes: v.union(v.string(), v.null()), doNotCallConfirmed: v.optional(v.boolean()),
    callbackAt: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, args) => {
    const { call } = await requireOwnedCall(ctx, args.callId);
    if (call.status === 'completed') throw new Error('Call is already completed.');
    if (args.finalOutcome === 'do_not_call' && args.doNotCallConfirmed !== true) throw new Error('Confirm that the prospect requested no further calls.');
    if (args.doNotCallConfirmed && args.finalOutcome !== 'do_not_call') throw new Error('Do-not-call confirmation only applies to that outcome.');
    if (args.finalNotes !== null && args.finalNotes.length > 2000) throw new Error('Final notes must be 2,000 characters or fewer.');
    const now = Date.now();
    await ctx.db.patch(call._id, {
      status: 'completed', finalOutcome: args.finalOutcome, finalNotes: nullableText(2000, args.finalNotes),
      doNotCallConfirmed: args.doNotCallConfirmed === true,
      callbackAt: args.callbackAt === undefined ? call.callbackAt : args.callbackAt,
      completedAt: now, updatedAt: now,
    });
    await ctx.scheduler.runAfter(0, internal.summaries.saveFallback, { callId: call._id });
    return await ctx.db.get(call._id);
  },
});
