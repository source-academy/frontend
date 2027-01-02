import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import {
  answer,
  resetBackend,
  sent,
  store,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { backendWrapper } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { Component as ContestPage } from './contests/[contest-id]/[leaderboard-type]';
import { Component as OverallPage } from './overall';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('ag-grid-react', async () => ({
  AgGridReact: (await import('src/commons/utils/__fixtures__/AgGridTable')).default,
}));

const OVERALL = '/courses/1/leaderboard/overall';
const CONTESTS = 'GET courses/1/all_contests';
const firstPage = 'GET courses/1/leaderboards/xp?offset=0&page_size=25';
const secondPage = 'GET courses/1/leaderboards/xp?offset=25&page_size=25';
const scores = (contest: number, count = 10) =>
  `GET courses/1/assessments/${contest}/contest_score_leaderboard?count=${count}`;
const votes = (contest: number) =>
  `GET courses/1/assessments/${contest}/contest_popular_leaderboard?count=10`;

const user = (rank: number) => ({
  rank,
  name: `User ${rank}`,
  username: `e${rank}`,
  total_xp: 1000 - rank,
  user_id: rank,
});
const entry = (rank: number, name = `Entrant ${rank}`) => ({
  rank,
  student_name: name,
  student_username: `e${rank}`,
  final_score: 10 - rank,
  answer: `entry(${rank});`,
  submission_id: 100 + rank,
});
const contests = [
  { contest_id: 4, title: 'Runes', published: true },
  { contest_id: 5, title: 'Curves', published: true },
  { contest_id: 6, title: 'Secret', published: false },
];

function open(url: string) {
  const router = createMemoryRouter(
    [
      { path: '/courses/:courseId/leaderboard/overall', element: <OverallPage /> },
      {
        path: '/courses/:courseId/leaderboard/contests/:contestId/:leaderboardType',
        element: <ContestPage />,
      },
      { path: '*', element: null },
    ],
    { initialEntries: [url] },
  );
  const view = render(<RouterProvider router={router} />, { wrapper: backendWrapper() });
  return { ...view, router };
}

const cells = (text: string) => screen.findAllByRole('cell', { name: text });

beforeEach(() => {
  resetBackend();
  store.dispatch(
    actions.setCourseConfiguration({
      enableOverallLeaderboard: true,
      enableContestLeaderboard: true,
      topLeaderboardDisplay: 30,
      topContestLeaderboardDisplay: 10,
    } as any),
  );
  answer(CONTESTS, { json: contests });
  answer(firstPage, { json: { users: [], total_count: 0 } });
});

describe('the overall leaderboard', () => {
  test('shows the best three apart, and the others a page at a time', async () => {
    answer(firstPage, { json: { users: [1, 2, 3, 4].map(user), total_count: 60 } });
    answer(secondPage, { json: { users: [user(26)], total_count: 60 } });
    open(OVERALL);

    await cells('User 4');
    expect(screen.getAllByText('User 1')).toHaveLength(2);
    expect(screen.getAllByText('User 4')).toHaveLength(1);
    expect(screen.getByText('999 XP')).toBeInTheDocument();
    // The course shows 30 of the 60
    expect(screen.getByRole('table')).toHaveAttribute('data-count', '30');

    fireEvent.click(screen.getByText('Next page'));
    await cells('User 26');
    expect(screen.queryByRole('cell', { name: 'User 1' })).toBeNull();
    expect(screen.getByText('User 1')).toBeInTheDocument();
  });

  test('finishes loading when nobody is on it', async () => {
    open(OVERALL);

    await vi.waitFor(() => expect(screen.getByRole('table')).toHaveAttribute('data-count', '0'));
  });

  test('a page that cannot be fetched is reported', async () => {
    answer(firstPage, { status: 500 });
    open(OVERALL);

    await vi.waitFor(() => expect(warnings()).not.toEqual([]));
  });

  test('leads to the contests that are published', async () => {
    open(OVERALL);

    await screen.findByText('Curves (Score)');
    const options = screen.getAllByRole('option').map(option => option.textContent);
    expect(options).toEqual([
      'Overall XP',
      'Runes (Score)',
      'Runes (Popular Vote)',
      'Curves (Score)',
      'Curves (Popular Vote)',
    ]);
  });
});

describe('the leaderboard of a contest', () => {
  /** Comes from the overall leaderboard, as the contests have to be known. */
  async function openContest(option: string) {
    const view = open(OVERALL);
    const choice = await screen.findByRole<HTMLOptionElement>('option', { name: option });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: choice.value } });
    return view;
  }

  test('shows the winners and the honourable mentions by score', async () => {
    answer(scores(4), {
      json: { leaderboard: [1, 2, 3, 4].map(rank => entry(rank)), voting_id: 8 },
    });
    await openContest('Runes (Score)');

    await cells('Entrant 4');
    const [winners, mentions] = screen.getAllByRole('table');
    expect(within(winners).getByText('Entrant 1')).toBeInTheDocument();
    expect(within(winners).getByText('9.00')).toBeInTheDocument();
    expect(within(winners).queryByText('Entrant 4')).toBeNull();
    expect(within(mentions).getByText('Entrant 4')).toBeInTheDocument();
    expect(sent()).not.toContain(votes(4));
  });

  test('shows the popular vote', async () => {
    answer(votes(5), { json: { leaderboard: [entry(1, 'Favourite')], voting_id: 9 } });
    await openContest('Curves (Popular Vote)');

    await cells('Favourite');
    expect(sent()).not.toContain(scores(5));
  });

  test('opens the code of an entry in the voting assessment', async () => {
    answer(scores(4), { json: { leaderboard: [entry(1, 'Coder')], voting_id: 8 } });
    const { router } = await openContest('Runes (Score)');
    await cells('Coder');
    fireEvent.click(screen.getByText(/Open Code/));

    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/courses/1/contests/8/0'));
    expect(store.getState().leaderboard.code).toBe('entry(1);');
  });

  test('opens the code in the contest itself if the backend names no other assessment', async () => {
    answer(scores(4), { json: { leaderboard: [entry(1, 'Coder')] } });
    const { router } = await openContest('Runes (Score)');
    await cells('Coder');
    fireEvent.click(screen.getByText(/Open Code/));

    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/courses/1/contests/4/0'));
  });

  test('a failure is reported', async () => {
    answer(scores(5), { status: 500 });
    await openContest('Curves (Score)');

    await vi.waitFor(() => expect(warnings()).not.toEqual([]));
    expect(sent()).toContain(scores(5));
  });
});
