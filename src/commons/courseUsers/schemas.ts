import { z } from 'zod';

import { Role } from '../application/ApplicationTypes';

export const courseUserSchema = z.object({
  courseRegId: z.number(),
  /** Unknown until they have logged in */
  name: z.string().nullable(),
  username: z.string(),
  role: z.enum(Role),
  group: z.string().nullable(),
});

/** Someone who is enrolled in a course, in any role. */
export type CourseUser = z.infer<typeof courseUserSchema>;
