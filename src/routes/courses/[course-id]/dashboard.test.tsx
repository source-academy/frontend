import { screen, within } from '@testing-library/react';
import { answer, resetBackend, sent, warnings } from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { beforeEach, expect, test, vi } from 'vitest';

import { Component as Dashboard } from './dashboard';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('ag-grid-react', async () => ({
  AgGridReact: (await import('src/commons/utils/__fixtures__/AgGridTable')).default,
}));

const REQUEST = 'GET courses/1/admin/grading/summary';

beforeEach(resetBackend);

test('a failure to fetch the summary is reported once', async () => {
  answer(REQUEST, { status: 500 });
  renderWithBackend(<Dashboard />);

  await vi.waitFor(() => expect(warnings()).toHaveLength(1));
  expect(sent()).toEqual([REQUEST]);
  expect(screen.queryAllByRole('cell')).toEqual([]);
});

test('shows a column for each field and a row for each group', async () => {
  answer(REQUEST, {
    json: {
      cols: ['groupName', 'submittedMissions'],
      rows: [
        { groupName: '1A', submittedMissions: 3 },
        { groupName: '1B', submittedMissions: 0 },
      ],
    },
  });
  renderWithBackend(<Dashboard />);

  const row = (await screen.findByText('1A')).closest('tr')!;
  expect(within(row).getByText('3')).toBeInTheDocument();
  expect(screen.getByText('1B')).toBeInTheDocument();
  expect(screen.getAllByRole('columnheader').map(header => header.textContent)).toEqual([
    'Group Name',
    'Submitted Missions',
  ]);
});

test('fetches the summary again each time the page is opened', async () => {
  answer(
    REQUEST,
    { json: { cols: ['groupName'], rows: [{ groupName: 'Before' }] } },
    { json: { cols: ['groupName'], rows: [{ groupName: 'After' }] } },
  );
  const { unmount } = renderWithBackend(<Dashboard />);
  await screen.findByText('Before');
  unmount();

  renderWithBackend(<Dashboard />);
  expect(await screen.findByText('After')).toBeInTheDocument();
});
