'use node';

import { v } from 'convex/values';
import { internalAction } from './_generated/server';
import { generateCallSummary } from './lib/summary';
import { generateLiveQuestions } from './lib/questions';
import type { Call, CallStageResult } from './lib/domainTypes';

const contextArgs = { call: v.any(), stages: v.array(v.any()) };

export const generateSummaryText = internalAction({
  args: { ...contextArgs, forceFallback: v.optional(v.boolean()) },
  handler: async (_ctx, { call, stages, forceFallback }) => generateCallSummary(call as Call, stages as CallStageResult[], forceFallback ? { apiKey: '' } : {}),
});

export const generateQuestionSuggestions = internalAction({
  args: { ...contextArgs, stageNumber: v.number() },
  handler: async (_ctx, { call, stages, stageNumber }) => generateLiveQuestions(call as Call, stages as CallStageResult[], stageNumber),
});
