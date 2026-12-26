import { v } from 'convex/values';
import { components } from './_generated/api';
import { getAuthUserId } from '@convex-dev/auth/server';
import { internalMutation, mutation, query } from './_generated/server';

export const createUser = internalMutation({
  args: {
    method: v.object({ name: v.literal('usernamePassword'), profile: v.object({}) }),
  },
  returns: v.id('users'),
  handler: async (ctx) => {
    return await ctx.db.insert('users', {
      role: 'user',
    });
  },
});

export const setRole = internalMutation({
  args: { userId: v.id('users'), role: v.union(v.literal('user'), v.literal('admin')) },
  returns: v.null(),
  handler: async (ctx, { userId, role }) => {
    if (!(await ctx.db.get(userId))) throw new Error('User was not found.');
    await ctx.db.patch(userId, { role });
    return null;
  },
});

// One-time, username-bound bootstrap for the first migration administrator.
export const bootstrapMigrationAdmin = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    const configuredUsername = process.env.MIGRATION_ADMIN_USERNAME?.trim();
    if (!userId || !configuredUsername) {
      throw new Error('This account is not configured as the migration administrator.');
    }
    const username = await ctx.runQuery(components.authUsername.public.getUsername, { userId });
    if (username !== configuredUsername) throw new Error('This account is not configured as the migration administrator.');
    const user = await ctx.db.get(userId);
    if (!user) throw new Error('User was not found.');
    await ctx.db.patch(userId, { role: 'admin' });
    return null;
  },
});

export const loggedInUser = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    const username = await ctx.runQuery(components.authUsername.public.getUsername, { userId });
    return user ? { ...user, username } : { _id: userId, role: 'user' as const, displayName: '', email: '', emailVerified: false, avatarUrl: '', username };
  },
});

export const updateProfile = mutation({
  args: { displayName: v.optional(v.string()), email: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { displayName, email }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error('Authentication required.');
    const patch: { displayName?: string; email?: string } = {};
    if (displayName !== undefined) {
      const normalized = displayName.trim();
      if (normalized.length > 120) throw new Error('Display name must be 120 characters or fewer.');
      patch.displayName = normalized;
    }
    if (email !== undefined) {
      const normalized = email.trim().toLowerCase();
      if (normalized.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        throw new Error('Enter a valid email address.');
      }
      patch.email = normalized;
    }
    await ctx.db.patch(userId, patch);
    return null;
  },
});
