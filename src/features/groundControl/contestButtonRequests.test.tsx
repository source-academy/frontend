import { act, fireEvent, screen } from '@testing-library/react';
import { initializeAgGridModules } from 'src/bootstrap/agGrid';
import {
  answer,
  resetBackend,
  sentRequests,
  settle,
  store,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { captureDownloads } from 'src/commons/utils/__fixtures__/downloads';
import { actions } from 'src/commons/utils/ActionsHelper';
import { beforeEach, expect, test, vi } from 'vitest';

import CalculateContestScoreButton from './configureControls/CalculateContestScoreButton';
import DispatchContestXpButton from './configureControls/DispatchContestXpButton';
import ExportScoreLeaderboardButton from './configureControls/ExportScoreLeaderboardButton';
import ExportVoteLeaderboardButton from './configureControls/ExportVoteLeaderboardButton';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

initializeAgGridModules();
beforeEach(() => resetBackend());

const click = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await act(settle);
};

test.each([
  [CalculateContestScoreButton, 'Calculate Contest Score', 'contest_calculate_score'],
  [DispatchContestXpButton, 'Dispatch Contest XP', 'contest_dispatch_xp'],
])('%o asks the backend', async (Button, label, path) => {
  renderWithBackend(<Button assessmentId={4} />);
  await click(label);

  expect(sentRequests()).toEqual([
    { request: `POST courses/1/admin/assessments/4/${path}`, token: 'access' },
  ]);
});

test.each([
  [ExportScoreLeaderboardButton, 'Export Score Leaderboard', 'contest_score_leaderboard'],
  [ExportVoteLeaderboardButton, 'Export Popular Vote Leaderboard', 'contest_popular_leaderboard'],
])(
  '%o asks for as many entries as the course shows and saves a CSV',
  async (Button, label, path) => {
    store.dispatch(actions.setCourseConfiguration({ topContestLeaderboardDisplay: 3 }));
    const downloads = captureDownloads();
    const request = `GET courses/1/assessments/4/${path}?count=3`;
    answer(request, {
      json: {
        leaderboard: [{ rank: 1, student_name: 'Ada', final_score: 9, answer: 'runes;' }],
      },
    });
    renderWithBackend(<Button assessmentId={4} />);
    await click(label);

    expect(sentRequests()).toEqual([{ request, token: 'access' }]);
    const [csv] = await downloads.contents();
    expect(csv).toContain('"Student_name","Answer","Final_score"\r\n"Ada","runes;","9"');
  },
);
