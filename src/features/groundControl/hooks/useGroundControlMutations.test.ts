import { renderHook } from '@testing-library/react';
import { resetBackend, sent, settle, warnings } from 'src/commons/sagas/__fixtures__/fakeBackend';
import { backendWrapper } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import Constants from 'src/commons/utils/Constants';
import { beforeEach, expect, test, vi } from 'vitest';

import { useDeleteAssessment } from './useGroundControlMutations';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

beforeEach(resetBackend);

test.each([
  { useBackend: true, requests: ['DELETE courses/1/admin/assessments/7'] },
  { useBackend: false, requests: [] },
])('with useBackend $useBackend, a change sends $requests', async ({ useBackend, requests }) => {
  vi.spyOn(Constants, 'useBackend', 'get').mockReturnValue(useBackend);
  const { result } = renderHook(useDeleteAssessment, { wrapper: backendWrapper() });
  result.current(7);
  await settle();

  expect(sent()).toEqual(requests);
  expect(warnings()).toEqual([]);
});
