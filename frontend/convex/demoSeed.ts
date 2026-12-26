import { mutation } from './_generated/server';
import { requireUser } from './lib/auth';

const seedVersion = 'callguide-demo-v2';

const demoCalls = [
  { contactName: 'Maya Chen', companyName: 'Northstar Analytics', contactRole: 'VP of Operations', purpose: 'Explore reporting workflow automation', outcome: 'meeting_agreed', need: 'The team spends too much time stitching weekly reports together.', nextStep: 'Product walkthrough next Tuesday', dayOffset: 0 },
  { contactName: 'Ethan Brooks', companyName: 'Harbor & Pine', contactRole: 'Head of Sales', purpose: 'Understand sales coaching process', outcome: 'agreed_to_receive_report', need: 'Managers need a consistent way to review discovery calls.', nextStep: 'Send the call review overview', dayOffset: 1 },
  { contactName: 'Priya Nair', companyName: 'Brightline Health', contactRole: 'Director of Partnerships', purpose: 'Discuss partner onboarding', outcome: 'follow_up', need: 'New partners need clearer handoffs during onboarding.', nextStep: 'Reconnect after the quarterly planning meeting', dayOffset: 2 },
  { contactName: 'Leo Martinez', companyName: 'Fieldnote Systems', contactRole: 'Founder', purpose: 'Learn about customer feedback workflows', outcome: 'interested', need: 'Customer feedback is spread across several tools.', nextStep: 'Share a short workflow outline', dayOffset: 3 },
  { contactName: 'Ava Patel', companyName: 'Juniper Works', contactRole: 'Customer Success Lead', purpose: 'Review customer conversation insights', outcome: 'not_interested', need: 'Their team is committed to an existing internal process this quarter.', nextStep: '', dayOffset: 5 },
  { contactName: 'Noah Kim', companyName: 'Cedarcloud', contactRole: 'Revenue Operations Manager', purpose: 'Map call review and follow-up process', outcome: null, need: 'They want action items to be easier to find after calls.', nextStep: '', dayOffset: 0 },
] as const;

const stageFixtures = [
  { stageNumber: 1, interaction: 'right_person', note: 'Confirmed the contact and their responsibility for this workflow.', question: 'Are you the right person to speak with about this process?', response: 'Yes, I own the process.' },
  { stageNumber: 2, interaction: 'understood', note: 'Briefly explained the reason for the conversation.', question: 'What prompted this conversation?', response: 'We are comparing ways to make reviews more consistent.' },
  { stageNumber: 3, interaction: 'clear_yes', note: 'The prospect agreed to continue.', question: 'Is now a good time to continue?', response: 'Yes, I have a few minutes.' },
  { stageNumber: 4, interaction: 'described_work', note: 'Discussed the team and current workflow.', question: 'How does your team handle this today?', response: 'The team reviews calls during a weekly meeting.' },
  { stageNumber: 5, interaction: 'stated_goal', note: 'Captured the prospect’s stated need.', question: 'What would you most like to improve?', response: 'Make follow-up actions easier to find and track.' },
  { stageNumber: 6, interaction: 'has_provider', note: 'Acknowledged the existing approach and timing.', question: 'What is the main consideration before changing?', response: 'We already have a process in place and need to compare carefully.' },
  { stageNumber: 7, interaction: 'time_agreed', note: 'Recorded the agreed next action.', question: 'What is the agreed next step?', response: 'Schedule a short walkthrough with the team.' },
  { stageNumber: 8, interaction: null, note: 'Closed the conversation and confirmed the outcome.', question: 'Did we agree on a follow-up?', response: 'Yes, the follow-up is recorded above.' },
] as const;

export const seedProfileDemoData = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const now = Date.now();
    const batchId = `${seedVersion}:${user._id}:${now}`;
    const insertedCallIds = [];
    for (let index = 0; index < 250; index += 1) {
      const fixture = demoCalls[index % demoCalls.length]!;
      const completed = index % 10 !== 0;
      const startedAt = now - (index % 60) * 86_400_000 - (index % 23) * 3_600_000;
      const recordId = `${batchId}:${index + 1}`;
      const callbackAt = fixture.outcome === 'follow_up' ? now + 2 * 86_400_000 : null;
      const callId = await ctx.db.insert('calls', {
        ownerId: user._id,
        legacyId: `${recordId}:call`,
        contactName: `${fixture.contactName} ${String(index + 1).padStart(3, '0')}`,
        companyName: `${fixture.companyName} · Demo ${Math.floor(index / demoCalls.length) + 1}`,
        contactRole: fixture.contactRole,
        callPurpose: fixture.purpose,
        initialContext: `Temporary CallGuide demo batch ${batchId}. Synthetic sample data.`,
        status: completed ? 'completed' : 'in_progress',
        finalOutcome: completed ? fixture.outcome ?? 'no_clear_outcome' : null,
        doNotCallConfirmed: false,
        finalNotes: completed ? `Demo record. ${fixture.need}${fixture.nextStep ? ` Agreed next step: ${fixture.nextStep}.` : ''}` : null,
        callbackAt: completed ? callbackAt : null,
        startedAt,
        completedAt: completed ? startedAt + 12 * 60_000 : null,
        createdAt: startedAt,
        updatedAt: startedAt + (completed ? 12 * 60_000 : 0),
      });
      insertedCallIds.push(callId);

      const includedStages = completed
        ? stageFixtures.filter((stage) => [1, 2, 5, 7].includes(stage.stageNumber))
        : stageFixtures.filter((stage) => [1, 2, 5].includes(stage.stageNumber));
      for (const stage of includedStages) {
        const stageResultId = await ctx.db.insert('callStageResults', {
          callId,
          legacyId: `${recordId}:stage:${stage.stageNumber}`,
          stageNumber: stage.stageNumber,
          stageStatus: 'completed',
          structuredResult: stage.stageNumber === 1
            ? { interaction: stage.interaction, flags: { language_handoff: false, poor_line: false } }
            : stage.stageNumber === 5
              ? { interaction: stage.interaction, need: fixture.need }
              : stage.stageNumber === 6
                ? { interaction: stage.interaction, objection: 'The team wants to compare this with its current process.' }
                : stage.stageNumber === 7
                  ? { interaction: stage.interaction, next_step: fixture.nextStep || 'Confirm a useful next action', next_step_owner: 'caller' }
                  : stage.interaction === null ? {} : { interaction: stage.interaction },
          notes: stage.note,
          createdAt: startedAt,
          updatedAt: startedAt,
        });
        await ctx.db.insert('callStageQuestions', {
          callId,
          stageResultId,
          legacyId: `${recordId}:question:${stage.stageNumber}`,
          stageNumber: stage.stageNumber,
          questionText: stage.question,
          source: 'suggested',
          asked: true,
          response: stage.response,
          position: 0,
          createdAt: startedAt,
          updatedAt: startedAt,
        });
      }

      if (completed) {
        await ctx.db.insert('callSummaries', {
          callId,
          legacyId: `${recordId}:summary`,
          summaryText: `Demo summary (sample data): ${fixture.contactName} at ${fixture.companyName} discussed ${fixture.purpose.toLowerCase()}. Their stated need was: ${fixture.need}${fixture.nextStep ? ` The recorded next step is: ${fixture.nextStep}.` : ''} This summary is seeded sample content, not generated by an AI provider.`,
          modelName: null,
          sourceSnapshot: { demoSeed: seedVersion, batchId, sample: true },
          sourceHash: null,
          sourceUpdatedAt: startedAt + 12 * 60_000,
          createdAt: startedAt + 12 * 60_000,
        });
      }
    }
    return { batchId, insertedCount: insertedCallIds.length };
  },
});
