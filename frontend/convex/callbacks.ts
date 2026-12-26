import { query } from './_generated/server';
import { requireUser } from './lib/auth';

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const calls = await ctx.db.query('calls').withIndex('by_owner_callback', (q) => q.eq('ownerId', user._id)).collect();
    const now = Date.now();
    return calls.filter((call) => call.callbackAt !== null).sort((a, b) => {
      const overdueDiff = Number(b.callbackAt! < now) - Number(a.callbackAt! < now);
      return overdueDiff || a.callbackAt! - b.callbackAt! || a._id.localeCompare(b._id);
    });
  },
});
