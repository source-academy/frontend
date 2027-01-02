import {
  answer,
  resetBackend,
  sentRequests,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { toTxtPath } from './assets/TextAssets';
import { fetchGameChapters } from './chapter/GameChapterHelpers';
import { loadData, saveData } from './save/GameSaveRequests';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('./SourceAcademyGame', () => ({
  default: {
    getInstance: () => ({
      getAccountInfo: () => ({ accessToken: 'access', refreshToken: 'refresh' }),
    }),
  },
}));

beforeEach(resetBackend);

const chapters = [
  { title: 'B', openAt: '2030-01-02', filenames: ['b'] },
  { title: 'A', openAt: '2030-01-01', filenames: ['a'] },
];

describe('the game', () => {
  test('fetches its chapters, earliest first', async () => {
    answer('GET courses/1/stories', { json: chapters });
    const fetched = await fetchGameChapters();

    expect(fetched.map(c => c.title)).toEqual(['A', 'B']);
    expect(fetched.map(c => c.filenames)).toEqual([[toTxtPath('a')], [toTxtPath('b')]]);
  });

  test('has no chapters when they cannot be fetched', async () => {
    answer('GET courses/1/stories', { status: 500 });

    expect(await fetchGameChapters()).toEqual([]);
    expect(warnings()).not.toEqual([]);
  });

  test('loads the saved state of the user', async () => {
    const gameStates = { userSaveState: { settings: {} } };
    answer('GET user', { json: { courseRegistration: { gameStates } } });

    expect(await loadData()).toEqual(gameStates);
  });

  test('does not take a failure for an empty save', async () => {
    answer('GET user', { status: 500, text: 'Oops' });

    await expect(loadData()).rejects.toThrow();
  });

  test('saves, and carries on if the backend refuses', async () => {
    answer('PUT courses/1/user/game_states', { status: 500 });
    await saveData({ userSaveState: {} } as any);

    expect(sentRequests()).toEqual([
      {
        request: 'PUT courses/1/user/game_states',
        token: 'access',
        body: { gameStates: { userSaveState: {} } },
      },
    ]);
  });
});
