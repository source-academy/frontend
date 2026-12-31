import { act, fireEvent, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { renderAt } from '../../../commons/utils/__fixtures__/renderAt';
import ContestLeaderboard from './ContestLeaderboard';

vi.mock('ag-grid-react', () => ({
  AgGridReact: ({ columnDefs, rowData }: any) => {
    const Code = columnDefs.find((column: any) => column.field === 'code').cellRenderer;
    return rowData.map((row: any) => <Code key={row.rank} data={row} />);
  },
}));
vi.mock('./LeaderboardPodium', () => ({ default: () => null }));
vi.mock('./LeaderboardDropdown', () => ({ default: () => null }));
vi.mock('./LeaderboardExportButton', () => ({ default: () => null }));

test('"Open Code" leads to the voting assessment of the entry', async () => {
  const entry = { rank: 1, username: 'e0001', code: '1;', votingId: 9 };
  const { pathname } = renderAt(
    <ContestLeaderboard type="score" contest={{ contest_id: 4 } as any} />,
    { state: { session: { courseId: 7 }, leaderboard: { contestScore: [entry] } } },
  );
  await act(async () => fireEvent.click(screen.getByText(/Open Code/)));
  expect(pathname()).toBe('/courses/7/contests/9/0');
});
