import { v } from 'convex/values';

export const callStatusValidator = v.union(v.literal('in_progress'), v.literal('completed'));
export const stageStatusValidator = v.union(v.literal('not_started'), v.literal('in_progress'), v.literal('completed'));
export const callOutcomeValidator = v.union(
  v.literal('next_step_agreed'), v.literal('agreed_to_receive_report'), v.literal('interested'),
  v.literal('follow_up'), v.literal('call_again'), v.literal('not_interested'), v.literal('do_not_call'),
  v.literal('wrong_person'), v.literal('moved_company'), v.literal('follow_up_agreed'),
  v.literal('meeting_agreed'), v.literal('information_requested'), v.literal('no_contact_made'),
  v.literal('no_clear_outcome'), v.literal('other'),
);
export const questionInputValidator = v.object({
  questionText: v.string(),
  source: v.union(v.literal('suggested'), v.literal('custom')),
  asked: v.boolean(),
  response: v.union(v.string(), v.null()),
  position: v.number(),
});

export const callInputValidator = v.object({
  contactName: v.string(),
  companyName: v.string(),
  contactRole: v.string(),
  callPurpose: v.string(),
  initialContext: v.union(v.string(), v.null()),
});
