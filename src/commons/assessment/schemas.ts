import { z } from 'zod';

import { type AssessmentOverview, AssessmentStatuses } from './AssessmentTypes';

const text = z
  .string()
  .nullable()
  .transform(value => value ?? '');
const optionalText = z
  .string()
  .nullish()
  .transform(value => value ?? undefined);
const flag = z
  .boolean()
  .nullish()
  .transform(value => value ?? false);

export const assessmentOverviewSchema: z.ZodType<AssessmentOverview> = z.object({
  id: z.number(),
  type: z.string(),
  title: z.string(),
  number: optionalText,
  reading: optionalText,
  story: z.string().nullable(),
  shortSummary: text,
  coverImage: text,
  openAt: z.string(),
  closeAt: z.string(),
  status: z.enum(AssessmentStatuses),
  private: z.boolean(),
  isPublished: flag,
  isManuallyGraded: flag,
  // Null without a submission
  isGradingPublished: flag,
  isVotingPublished: flag,
  hasVotingFeatures: flag,
  hasTokenCounter: flag,
  // Undefined means that autosave is on
  isAutosaveEnabled: z
    .boolean()
    .nullish()
    .transform(value => value ?? undefined),
  xp: z.number(),
  // Null without questions
  maxXp: z
    .number()
    .nullable()
    .transform(value => value ?? 0),
  earlySubmissionXp: z.number(),
  hoursBeforeEarlyXpDecay: z.number(),
  maxTeamSize: z.number(),
});
