import { z } from 'zod';

import type { AchievementGoal, AchievementItem, GoalMeta } from './AchievementTypes';
import { GoalType } from './AchievementTypes';

const text = z
  .string()
  .nullable()
  .transform(value => value ?? '');

const date = z
  .string()
  .nullish()
  .transform(value => (value ? new Date(value) : undefined));

export const achievementSchema: z.ZodType<AchievementItem> = z.object({
  uuid: z.string(),
  title: text,
  xp: z.number(),
  isVariableXp: z.boolean(),
  deadline: date,
  release: date,
  isTask: z.boolean(),
  position: z.number(),
  prerequisiteUuids: z.array(z.string()),
  goalUuids: z.array(z.string()),
  cardBackground: text,
  view: z.object({ coverImage: text, description: text, completionText: text }),
});

const eventDates = z.object({
  release: date,
  deadline: date,
  observeFrom: date,
  observeTo: date,
});

// The backend keeps what it is given, so the rest of a goal's meta is not its to guarantee
const metaSchema = z
  .looseObject({ type: z.string() })
  .transform(
    meta =>
      (meta.type === GoalType.EVENT ? { ...meta, ...eventDates.parse(meta) } : meta) as GoalMeta,
  );

export const goalSchema: z.ZodType<AchievementGoal> = z
  .object({
    uuid: z.string(),
    text,
    achievementUuids: z.array(z.string()),
    meta: metaSchema,
    count: z.number(),
    targetCount: z.number(),
  })
  .transform(goal => ({ ...goal, completed: goal.count >= goal.targetCount }));
