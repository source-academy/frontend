import { act, fireEvent, screen } from '@testing-library/react';
import {
  answer,
  resetBackend,
  sentRequests,
  settle,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { captureDownloads } from 'src/commons/utils/__fixtures__/downloads';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import LeaderboardExportButton from './LeaderboardExportButton';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

beforeEach(() => resetBackend());

const everyone = Number.MAX_SAFE_INTEGER;

const click = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Export as CSV' }));
  await act(settle);
};

const cases = [
  {
    type: 'overall',
    request: 'GET courses/1/leaderboards/xp_all',
    json: { users: [{ rank: 1, name: 'Ada', username: 'e1', total_xp: 900 }] },
    file: 'Overall Leaderboard.csv',
    csv: 'Rank,Name,Username,XP,Achievements\n1,Ada,e1,900,',
  },
  {
    type: 'score',
    request: `GET courses/1/assessments/4/contest_score_leaderboard?count=${everyone}`,
    json: {
      leaderboard: [
        { rank: 1, student_name: 'Grace', student_username: 'e2', final_score: 8, answer: 'a;' },
      ],
    },
    file: 'Runes Score Leaderboard.csv',
    csv: 'Rank,Name,Username,Score,Code\n1,Grace,e2,8,"a;"',
  },
  {
    type: 'popularvote',
    request: `GET courses/1/assessments/4/contest_popular_leaderboard?count=${everyone}`,
    json: {
      leaderboard: [
        { rank: 2, student_name: 'Alan', student_username: 'e3', final_score: 7, answer: '"b";' },
      ],
    },
    file: 'Runes Popular Vote Leaderboard.csv',
    csv: 'Rank,Name,Username,Score,Code\n2,Alan,e3,7,"""b"";"',
  },
] as const;

describe.each(cases)('exporting the $type leaderboard', ({ type, request, json, file, csv }) => {
  const open = () =>
    renderWithBackend(<LeaderboardExportButton type={type} contest="Runes" contestID={4} />);

  test('saves what the backend lists', async () => {
    const downloads = captureDownloads();
    answer(request, { json });
    open();
    await click();

    expect(sentRequests()).toEqual([{ request, token: 'access' }]);
    expect(downloads.names).toEqual([file]);
    expect(await downloads.contents()).toEqual([csv]);
  });

  test('saves nothing and says so when the backend fails', async () => {
    const downloads = captureDownloads();
    answer(request, { status: 500 });
    open();
    await click();

    expect(downloads.names).toEqual([]);
    expect(warnings()).toHaveLength(1);
  });
});
