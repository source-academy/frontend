import { z } from 'zod';

const userSchema = z.object({
  rank: z.number(),
  name: z.string().nullable(),
  username: z.string(),
  total_xp: z.number(),
});

export const usersSchema = z.object({ users: z.array(userSchema) });

export const usersPageSchema = usersSchema.extend({ total_count: z.number() });

export const contestLeaderboardSchema = z.object({
  leaderboard: z.array(
    z.object({
      rank: z.number(),
      student_name: z.string().nullable(),
      student_username: z.string(),
      final_score: z.number(),
      answer: z.string(),
    }),
  ),
  /** Left out by backends whose contest is itself the assessment to vote in */
  voting_id: z.number().nullish(),
});

export const contestsSchema = z.array(
  z.object({
    contest_id: z.number(),
    title: z.string(),
    published: z.boolean().nullish(),
  }),
);

export type LeaderboardContestDetails = z.infer<typeof contestsSchema>[number];
