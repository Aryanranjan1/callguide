import { v } from 'convex/values';
import { query } from './_generated/server';
import { requireUser } from './lib/auth';

function localDate(timestamp: number, timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(timestamp));
}
function monday(date: Date) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() - ((result.getUTCDay() + 6) % 7));
  return result;
}

export const get = query({
  args: {
    period: v.union(v.literal('daily'), v.literal('weekly')),
    timeZone: v.string(),
    dateFrom: v.optional(v.string()),
    dateTo: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    if (args.timeZone.length > 100) throw new Error('Timezone is invalid.');
    let todayText: string;
    try { todayText = localDate(Date.now(), args.timeZone); } catch { throw new Error('Timezone is invalid.'); }
    const today = new Date(`${todayText}T00:00:00.000Z`);
    const currentWeek = monday(today);
    const defaultFrom = args.period === 'daily' ? new Date(today.getTime() - 6 * 86_400_000) : new Date(currentWeek.getTime() - 7 * 7 * 86_400_000);
    const defaultTo = args.period === 'daily' ? today : new Date(currentWeek.getTime() + 6 * 86_400_000);
    const firstDay = args.dateFrom ? new Date(`${args.dateFrom}T00:00:00.000Z`) : defaultFrom;
    const lastDay = args.dateTo ? new Date(`${args.dateTo}T00:00:00.000Z`) : defaultTo;
    if (!Number.isFinite(firstDay.getTime()) || !Number.isFinite(lastDay.getTime()) || firstDay > lastDay) throw new Error('Date range is invalid.');
    const records = await ctx.db.query('calls').withIndex('by_owner', (q) => q.eq('ownerId', user._id)).collect();
    const calls = records.filter((call) => {
      const date = localDate(call.startedAt, args.timeZone);
      return date >= firstDay.toISOString().slice(0, 10) && date <= lastDay.toISOString().slice(0, 10);
    });
    const bucketMap = new Map<string, number>();
    const outcomes = new Map<string, number>();
    for (const call of calls) {
      const date = localDate(call.startedAt, args.timeZone);
      const week = monday(new Date(`${date}T00:00:00.000Z`)).toISOString().slice(0, 10);
      const key = args.period === 'daily' ? date : week;
      bucketMap.set(key, (bucketMap.get(key) ?? 0) + 1);
      if (call.status === 'completed') { const outcome = call.finalOutcome ?? 'unrecorded'; outcomes.set(outcome, (outcomes.get(outcome) ?? 0) + 1); }
    }
    const bucketStart = args.period === 'weekly' ? monday(firstDay) : firstDay;
    const bucketStep = args.period === 'daily' ? 86_400_000 : 7 * 86_400_000;
    const bucketCount = Math.floor((lastDay.getTime() - bucketStart.getTime()) / bucketStep) + 1;
    const buckets = Array.from({ length: Math.max(0, Math.min(bucketCount, 400)) }, (_, index) => {
      const start = new Date(bucketStart.getTime() + index * bucketStep).toISOString().slice(0, 10);
      const label = args.period === 'daily'
        ? new Intl.DateTimeFormat('en-US', { timeZone: args.timeZone, month: 'short', day: 'numeric' }).format(new Date(`${start}T12:00:00.000Z`))
        : `Week of ${new Intl.DateTimeFormat('en-US', { timeZone: args.timeZone, month: 'short', day: 'numeric' }).format(new Date(`${start}T12:00:00.000Z`))}`;
      return { label, start, count: bucketMap.get(start) ?? 0 };
    });
    return {
      total: calls.length,
      completed: calls.filter((call) => call.status === 'completed').length,
      in_progress: calls.filter((call) => call.status === 'in_progress').length,
      follow_ups: calls.filter((call) => call.callbackAt !== null).length,
      buckets,
      outcomes: [...outcomes].map(([outcome, count]) => ({ outcome, count })),
    };
  },
});
