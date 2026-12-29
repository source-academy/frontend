import { isEqual } from 'lodash-es';
import { useState } from 'react';
import type { LanguageConfig } from 'src/features/directory/languageMenu';

/** The unsaved edit of a course's languages, dropped once the course has it. */
export default function useLanguageDraft(
  courseId: number | undefined,
  savedConfig: LanguageConfig | null | undefined,
) {
  const [edit, setEdit] = useState<{ courseId?: number; config?: LanguageConfig }>({});
  const draft = edit.courseId === courseId ? edit.config : undefined;
  // Not before the course has it, so that a failed save loses nothing.
  if (draft !== undefined && isEqual(draft, savedConfig)) {
    setEdit({});
  }
  const setDraft = (config: LanguageConfig | undefined) => setEdit({ courseId, config });
  return [draft, setDraft] as const;
}
