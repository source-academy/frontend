import { cleanup, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { TeamFormationOverview } from 'src/features/teamFormation/TeamFormationTypes';
import { afterEach, describe, expect, test, vi } from 'vitest';

import TeamFormationTable from './TeamFormationTable';

vi.mock('./TeamFormationActions', () => ({
  default: ({ teamId }: { teamId: number }) => <span>actions-{teamId}</span>,
}));

const makeTeam = (teamId: number): TeamFormationOverview => ({
  teamId,
  assessmentId: teamId,
  assessmentName: teamId % 2 === 0 ? 'Runes' : 'Curves',
  assessmentType: teamId <= 3 ? 'Paths' : 'Missions',
  studentIds: [teamId * 10, teamId * 10 + 1],
  studentNames: [`Student ${teamId}a`, `Student ${teamId}b`],
});

const teams = Array.from({ length: 23 }, (_, i) => makeTeam(i + 1));

const shownTeamIds = () =>
  screen.queryAllByText(/^actions-/).map(e => Number(e.textContent!.replace('actions-', '')));

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

const [previousPage, nextPage] = [0, 1].map(
  i => () =>
    within(screen.getByText(/^Page \d+ of/).parentElement!).getAllByRole('button')[
      i
    ] as HTMLButtonElement,
);

describe('TeamFormationTable', () => {
  afterEach(cleanup);

  test('shows ten teams per page', async () => {
    const user = userEvent.setup();
    render(<TeamFormationTable group={null} teams={teams} />);

    expect(shownTeamIds()).toEqual(range(1, 10));
    screen.getByText('Page 1 of 3');
    expect(previousPage().disabled).toBe(true);

    await user.click(nextPage());
    await user.click(nextPage());
    expect(shownTeamIds()).toEqual(range(21, 23));
    screen.getByText('Page 3 of 3');
    expect(nextPage().disabled).toBe(true);

    await user.click(previousPage());
    expect(shownTeamIds()).toEqual(range(11, 20));
  });

  test('filters by a clicked cell, and removes the filter by its badge', async () => {
    const user = userEvent.setup();
    render(<TeamFormationTable group={null} teams={teams} />);

    await user.click(nextPage());
    await user.click(screen.getAllByRole('button', { name: 'Runes' })[0]);
    expect(shownTeamIds()).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
    screen.getByText('Page 1 of 2');

    // The badge comes before the cells which have the same text.
    await user.click(screen.getAllByRole('button', { name: /Runes/ })[0]);
    expect(shownTeamIds()).toEqual(range(1, 10));
    screen.getByText(/No filters applied/);
  });

  test('filters by assessment type', async () => {
    const user = userEvent.setup();
    render(<TeamFormationTable group={null} teams={teams} />);

    await user.click(screen.getAllByText('Paths')[0]);
    expect(shownTeamIds()).toEqual([1, 2, 3]);
  });

  test('filters by exactly the clicked student', async () => {
    const user = userEvent.setup();
    render(<TeamFormationTable group={null} teams={teams} />);

    await user.click(screen.getByRole('button', { name: 'Student 1a' }));
    expect(shownTeamIds()).toEqual([1]);
  });

  test('searches all text values', async () => {
    const user = userEvent.setup();
    render(<TeamFormationTable group={null} teams={teams} />);
    const search = screen.getByPlaceholderText('Search for any value here...');

    await user.type(search, 'Student 2');
    expect(shownTeamIds()).toEqual([2, 20, 21, 22, 23]);

    await user.clear(search);
    await user.type(search, 'Curv');
    screen.getByText('Page 1 of 2');

    await user.clear(search);
    expect(shownTeamIds()).toEqual(range(1, 10));
  });

  test('shows the group as a filter without hiding any team', () => {
    render(<TeamFormationTable group="1A" teams={teams} />);

    screen.getByRole('button', { name: '1A' });
    expect(shownTeamIds()).toEqual(range(1, 10));
  });
});
