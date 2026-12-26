import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { callOutcomeValidator, callStatusValidator, stageStatusValidator } from './validators';

export default defineSchema({
  users: defineTable({
    role: v.optional(v.union(v.literal('user'), v.literal('admin'))),
    displayName: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerified: v.optional(v.boolean()),
    avatarUrl: v.optional(v.string()),
  }),
  calls: defineTable({
    ownerId: v.id('users'),
    legacyId: v.optional(v.string()),
    legacyTimestamps: v.optional(v.record(v.string(), v.string())),
    contactName: v.union(v.string(), v.null()),
    companyName: v.union(v.string(), v.null()),
    contactRole: v.union(v.string(), v.null()),
    callPurpose: v.union(v.string(), v.null()),
    initialContext: v.union(v.string(), v.null()),
    status: callStatusValidator,
    finalOutcome: v.union(callOutcomeValidator, v.null()),
    doNotCallConfirmed: v.boolean(),
    finalNotes: v.union(v.string(), v.null()),
    callbackAt: v.union(v.number(), v.null()),
    startedAt: v.number(),
    completedAt: v.union(v.number(), v.null()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_owner', ['ownerId'])
    .index('by_owner_created', ['ownerId', 'createdAt'])
    .index('by_owner_status', ['ownerId', 'status'])
    .index('by_owner_callback', ['ownerId', 'callbackAt'])
    .index('by_legacy_id', ['legacyId']),
  callStageResults: defineTable({
    callId: v.id('calls'),
    legacyId: v.optional(v.string()),
    legacyTimestamps: v.optional(v.record(v.string(), v.string())),
    stageNumber: v.number(),
    stageStatus: stageStatusValidator,
    structuredResult: v.record(v.string(), v.any()),
    notes: v.union(v.string(), v.null()),
    updatedAt: v.number(),
    createdAt: v.number(),
  })
    .index('by_call_stage', ['callId', 'stageNumber'])
    .index('by_legacy_id', ['legacyId']),
  callStageQuestions: defineTable({
    callId: v.id('calls'),
    stageResultId: v.id('callStageResults'),
    legacyId: v.optional(v.string()),
    legacyTimestamps: v.optional(v.record(v.string(), v.string())),
    stageNumber: v.number(),
    questionText: v.string(),
    source: v.union(v.literal('suggested'), v.literal('custom')),
    asked: v.boolean(),
    response: v.union(v.string(), v.null()),
    position: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_call_stage_position', ['callId', 'stageNumber', 'position'])
    .index('by_stage_result_position', ['stageResultId', 'position'])
    .index('by_legacy_id', ['legacyId']),
  callSummaries: defineTable({
    callId: v.id('calls'),
    legacyId: v.optional(v.string()),
    legacyTimestamps: v.optional(v.record(v.string(), v.string())),
    summaryText: v.string(),
    modelName: v.union(v.string(), v.null()),
    sourceSnapshot: v.record(v.string(), v.any()),
    sourceHash: v.union(v.string(), v.null()),
    sourceUpdatedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_call_created', ['callId', 'createdAt'])
    .index('by_call_source_hash', ['callId', 'sourceHash'])
    .index('by_legacy_id', ['legacyId']),
});
