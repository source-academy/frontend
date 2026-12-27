import { mergeQueryKeys } from '@lukemorales/query-key-factory';

import { contributors } from './contributors';
import { grading } from './grading';
import { sicp } from './sicp';

// Merge all query keys into a single store
export const queries = mergeQueryKeys(
  contributors,
  grading,
  sicp,
);
