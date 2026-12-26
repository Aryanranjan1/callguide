import { getAuthUserId } from '@convex-dev/auth/server';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import type { Id } from '../_generated/dataModel';

type AuthContext = QueryCtx | MutationCtx;

export async function requireUser(ctx: AuthContext) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new Error('Authentication required.');
  const user = await ctx.db.get(userId);
  // The signed Convex Auth session is the authorization boundary. Keep normal
  // user-owned operations available if an older/orphaned session has no
  // profile row; default it to a non-admin account. Ownership still uses this
  // authenticated user ID, and privileged operations still require a profile
  // row with an explicit admin role.
  return user ?? { _id: userId, role: 'user' as const };
}

export async function requireOwnedCall(ctx: AuthContext, callId: Id<'calls'>) {
  const user = await requireUser(ctx);
  const call = await ctx.db.get(callId);
  if (!call || call.ownerId !== user._id) throw new Error('Call not found.');
  return { user, call };
}

export async function requireAdmin(ctx: AuthContext) {
  const user = await requireUser(ctx);
  if (user.role !== 'admin') throw new Error('Administrator access required.');
  return user;
}
