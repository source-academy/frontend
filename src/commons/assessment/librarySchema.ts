import { z } from 'zod';

import { castLibrary } from '../utils/CastBackend';

export const librarySchema = z
  .object({
    chapter: z.number(),
    language: z.string().nullish(),
    evaluator: z.string().nullish(),
    execTimeMs: z.number().nullish(),
    external: z.object({
      name: z.string(),
      symbols: z
        .array(z.string())
        .nullish()
        .transform(symbols => symbols ?? []),
    }),
    globals: z.record(z.string(), z.unknown()),
  })
  .transform(castLibrary);
