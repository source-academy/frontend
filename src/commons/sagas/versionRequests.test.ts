import { beforeEach, describe, expect, test, vi } from 'vitest';

import { actions } from '../utils/ActionsHelper';
import {
  answer,
  dispatch,
  resetBackend,
  sent,
  sentRequests,
  store,
  warnings,
} from './__fixtures__/fakeBackend';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const VERSIONS = 'courses/1/assessments/question/31/versions';
const history = () => store.getState().workspaces.assessment.versionHistory;
const stored = { id: '4', name: 'First', timestamp: Date.parse('2030-01-01T00:00:00Z') };

beforeEach(() => {
  resetBackend();
  store.dispatch(
    actions.updateAssessment({ id: 8, questions: [{ id: 31, type: 'programming' }] } as any),
  );
  store.dispatch(actions.updateCurrentAssessmentId(8, 0));
});

const fetchHistory = () => {
  answer(`GET ${VERSIONS}`, {
    json: [{ id: 4, name: 'First', inserted_at: '2030-01-01T00:00:00Z' }],
  });
  return dispatch(actions.fetchVersionHistory('assessment', true));
};

describe('the versions of an answer', () => {
  test('are fetched for the question on the screen', async () => {
    await fetchHistory();

    expect(sentRequests()).toEqual([{ request: `GET ${VERSIONS}`, token: 'access' }]);
    expect(history().versions).toEqual([stored]);
  });

  test('are reported when they cannot be fetched', async () => {
    answer(`GET ${VERSIONS}`, { status: 500 });
    await dispatch(actions.fetchVersionHistory('assessment', true));

    expect(history().versions).toEqual([]);
    expect(warnings()).not.toEqual([]);
  });

  test('give their code when selected', async () => {
    answer(`GET ${VERSIONS}/4`, {
      json: { id: 4, inserted_at: '2030-01-01T00:00:00Z', content: { code: 'runes;' } },
    });
    await dispatch(actions.selectVersion('assessment', stored));

    expect(sentRequests()).toEqual([{ request: `GET ${VERSIONS}/4`, token: 'access' }]);
    expect(history().selectedVersionCode).toBe('runes;');
  });

  test('can be named', async () => {
    await fetchHistory();
    await dispatch(actions.nameVersion('assessment', '4', 'Best'));

    expect(sentRequests()[1]).toEqual({
      request: `PUT ${VERSIONS}/4/name`,
      token: 'access',
      body: { name: 'Best' },
    });
    expect(history().versions[0].name).toBe('Best');
  });

  test('go back to their old name if the backend refuses the new one', async () => {
    await fetchHistory();
    answer(`PUT ${VERSIONS}/4/name`, { status: 400 });
    await dispatch(actions.nameVersion('assessment', '4', 'Best'));

    expect(sent()).toEqual([`GET ${VERSIONS}`, `PUT ${VERSIONS}/4/name`, `GET ${VERSIONS}`]);
    expect(history().versions[0].name).toBe('First');
    expect(warnings()).not.toEqual([]);
  });
});
