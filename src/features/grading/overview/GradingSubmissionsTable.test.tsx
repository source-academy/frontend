import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import type { ColumnFilter } from '../GradingTypes';
import GradingSubmissionTable from './GradingSubmissionsTable';

const data = vi.hoisted(() => ({
  state: { session: { courseId: 1 } },
  navigate: vi.fn(),
  setPage: vi.fn(),
  setColumnFilters: vi.fn(),
  filters: [] as ColumnFilter[],
  grid: {} as { onCellClicked?: (event: object) => void },
}));
vi.mock('ag-grid-react', () => ({
  AgGridReact: (props: typeof data.grid) => {
    Object.assign(data.grid, props);
    return null;
  },
}));
vi.mock('src/commons/hooks/useAppSelector', () => ({
  useAppSelector: (selector: (state: typeof data.state) => unknown) => selector(data.state),
}));
vi.mock('react-router', async importActual => ({
  ...(await importActual()),
  useNavigate: () => data.navigate,
}));
vi.mock('./useGradingTableParams', () => ({
  useGradingTableParams: () => ({
    page: 0,
    setPage: data.setPage,
    columnFilters: data.filters,
    setColumnFilters: data.setColumnFilters,
  }),
}));
beforeEach(() => {
  vi.clearAllMocks();
  data.filters = [];
  vi.useFakeTimers();
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

test('cancels a queued page jump when a refresh starts loading the current page', () => {
  const props = {
    showAllSubmissions: false,
    totalRows: 100,
    pageSize: 10,
    submissions: [],
    isLoading: false,
    onCellFiltersChange: vi.fn(),
  };
  const { container, rerender } = render(<GradingSubmissionTable {...props} />);
  const next = container.querySelector('[data-icon="arrow-right"]')!.closest('button')!;
  fireEvent.click(next);
  expect(screen.getByText('Page 2 of 10')).toBeInTheDocument();

  rerender(<GradingSubmissionTable {...props} isLoading />);
  expect(screen.getByText('Page 1 of 10')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(600));
  expect(data.setPage).not.toHaveBeenCalled();
});

test('commits an idle page change only after the debounce interval', () => {
  const { container } = render(
    <GradingSubmissionTable
      showAllSubmissions={false}
      totalRows={100}
      pageSize={10}
      submissions={[]}
      isLoading={false}
      onCellFiltersChange={vi.fn()}
    />,
  );
  const next = container.querySelector('[data-icon="arrow-right"]')!.closest('button')!;
  fireEvent.click(next);
  expect(screen.getByText('Page 2 of 10')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(499));
  expect(data.setPage).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(data.setPage).toHaveBeenCalledExactlyOnceWith(1);
});

test('clicking a row leads to the submission', () => {
  render(
    <GradingSubmissionTable
      showAllSubmissions={false}
      totalRows={1}
      pageSize={10}
      submissions={[]}
      isLoading={false}
      onCellFiltersChange={vi.fn()}
    />,
  );
  data.grid.onCellClicked!({ colDef: { field: 'studentName' }, data: { actionsIndex: 3 } });
  expect(data.navigate).toHaveBeenCalledExactlyOnceWith('/courses/1/grading/3');
});

test('removing one filter keeps other filters on the same column and other columns', () => {
  data.filters = [
    { id: 'studentName', value: 'Alice' },
    { id: 'studentName', value: 'Bob' },
    { id: 'groupName', value: 'Alice' },
    { id: 'assessmentName', value: 'Mission 1' },
  ];
  render(
    <GradingSubmissionTable
      showAllSubmissions
      totalRows={1}
      pageSize={10}
      submissions={[]}
      isLoading={false}
      onCellFiltersChange={vi.fn()}
    />,
  );
  expect(screen.getAllByRole('button', { name: /Remove .* filter/ })).toHaveLength(4);
  fireEvent.click(screen.getByRole('button', { name: 'Remove Bob filter' }));
  expect(data.setColumnFilters).toHaveBeenCalledExactlyOnceWith([
    { id: 'studentName', value: 'Alice' },
    { id: 'groupName', value: 'Alice' },
    { id: 'assessmentName', value: 'Mission 1' },
  ]);
});
