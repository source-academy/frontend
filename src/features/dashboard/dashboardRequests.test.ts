import { resetBackend, store } from 'src/commons/sagas/__fixtures__/fakeBackend';
import { type FetchCase, testFetches } from 'src/commons/sagas/__fixtures__/requestCases';
import { beforeEach, vi } from 'vitest';

import DashboardActions from './DashboardActions';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const state = () => store.getState();

beforeEach(resetBackend);

const summary = { cols: ['groupName'], rows: [{ groupName: 'A' }] };

const cases: FetchCase[] = [
  {
    name: 'the grading summary',
    action: DashboardActions.fetchGroupGradingSummary(),
    request: 'GET courses/1/admin/grading/summary',
    json: summary,
    stored: () => state().dashboard.gradingSummary,
    expected: summary,
  },
];

testFetches(cases);
