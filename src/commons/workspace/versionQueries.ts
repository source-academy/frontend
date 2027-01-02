import { createQueryKeys } from '@lukemorales/query-key-factory';

import { getVersionCode, getVersionHistory } from './api';

type Id = number | undefined;

/** The versions that the backend keeps of the answer to a question, newest first */
export const versionQueries = createQueryKeys('versions', {
  list: (courseId: Id, questionId: number) => ({
    queryKey: [courseId, questionId],
    queryFn: async () => getVersionHistory(questionId, courseId),
  }),
  code: (courseId: Id, questionId: number, versionId: string) => ({
    queryKey: [courseId, questionId, versionId],
    queryFn: async () => getVersionCode(questionId, versionId, courseId),
  }),
});
