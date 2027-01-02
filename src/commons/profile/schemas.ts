import { z } from 'zod';

export const totalXpSchema = z.object({ totalXp: z.number() });
