import { z } from 'zod';

import { NotificationTypes } from './NotificationTypes';

export const notificationSchema = z
  .object({
    id: z.number(),
    type: z.enum(NotificationTypes),
    assessment_id: z.number().nullish(),
    submission_id: z.number().nullish(),
    assessment: z.object({ type: z.string(), title: z.string() }).nullish(),
  })
  .transform(({ id, type, assessment_id, submission_id, assessment }) => ({
    id,
    type,
    assessment_id: assessment_id ?? undefined,
    assessment_type: assessment?.type,
    assessment_title: assessment?.title,
    submission_id: submission_id ?? undefined,
  }));
