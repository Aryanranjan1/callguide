import type { CallSummary } from './types';

export function isAiGeneratedSummary(summary: CallSummary | null | undefined) {
  return Boolean(summary?.model_name && summary.model_name !== 'local-deterministic-summary');
}
