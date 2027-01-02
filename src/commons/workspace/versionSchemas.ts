import { z } from 'zod';

/** Entries without an id or a date stand for no version, and are to be left out. */
export const codeVersionSchema = z
  .object({
    id: z.number().nullable(),
    name: z.string().nullish(),
    inserted_at: z.string().nullish(),
  })
  .transform(({ id, name, inserted_at }) =>
    id === null || inserted_at == null
      ? null
      : { id: String(id), name: name ?? undefined, timestamp: new Date(inserted_at).getTime() },
  );

export const versionCodeSchema = z
  .object({ content: z.object({ code: z.string() }) })
  .transform(({ content }) => content.code);
