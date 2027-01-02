import { z } from 'zod';

// Users have no name until they have logged in
const userName = z
  .string()
  .nullable()
  .transform(name => name ?? '');

export const teamSchema = z.object({
  teamId: z.number(),
  assessmentId: z.number(),
  assessmentName: z.string(),
  assessmentType: z.string(),
  studentIds: z.array(z.number()),
  studentNames: z.array(userName),
});

/** Information on a team, for a particular assessment. */
export type TeamFormationOverview = z.infer<typeof teamSchema>;

export const studentSchema = z.object({
  userId: z.number(),
  name: userName,
  username: z.string(),
});

export type Student = z.infer<typeof studentSchema>;
