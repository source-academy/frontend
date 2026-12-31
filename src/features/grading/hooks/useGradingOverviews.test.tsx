import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { getGradingOverviews, publishGrading } from 'src/commons/sagas/RequestsSaga';
import {
  showSuccessMessage,
  showWarningMessage,
} from 'src/commons/utils/notifications/NotificationsHelper';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { GradingOverviewsParams } from '../GradingTypes';
import { useGradingMutations } from './useGradingMutations';
import { useGradingOverviewsQuery } from './useGradingOverviewsQuery';

vi.mock('src/commons/utils/Constants', async importActual => {
  const actual = await importActual<{ default: object }>();
  return { default: { ...actual.default, useBackend: true } };
});
vi.mock('src/commons/sagas/RequestsSaga', () => ({
  getGradingOverviews: vi.fn(),
  publishGrading: vi.fn(),
}));
vi.mock('src/commons/utils/notifications/NotificationsHelper', () => ({
  showSuccessMessage: vi.fn(),
  showWarningMessage: vi.fn(),
}));
const session = vi.hoisted(() => ({ courseId: 1, userId: 2, role: 'staff' }));
vi.mock('src/commons/hooks/useSession', () => ({ useSession: () => session }));
vi.mock('src/commons/hooks/useTokens', () => ({
  useTokens: () => ({ accessToken: 'access', refreshToken: 'refresh' }),
}));

const paramsOfPage = (page: number): GradingOverviewsParams => ({
  group: true,
  publishedFilter: {},
  pageParams: { offset: page * 10, pageSize: 10 },
  filterParams: { title: 'Runes' },
  sortedBy: { sortBy: '', sortDirection: '' },
});

const overviews = (count: number) => ({ count, data: [] });

const renderGrading = () => {
  const client = new QueryClient();
  return renderHook(
    ({ page, isShown = true }: { page: number; isShown?: boolean }) => ({
      query: useGradingOverviewsQuery(paramsOfPage(page), isShown),
      mutations: useGradingMutations(),
    }),
    {
      initialProps: { page: 0 } as { page: number; isShown?: boolean },
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
};

describe('grading overviews', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getGradingOverviews).mockResolvedValue(overviews(1));
  });
  afterEach(cleanup);

  test('are not requested for a student', () => {
    session.role = 'student';
    const { result } = renderGrading();

    expect(result.current.query.isFetching).toBe(false);
    expect(getGradingOverviews).not.toHaveBeenCalled();
    session.role = 'staff';
  });

  test('are requested with the parameters of the table', async () => {
    const { result } = renderGrading();

    await waitFor(() => expect(result.current.query.overviews).toEqual(overviews(1)));
    expect(getGradingOverviews).toHaveBeenCalledExactlyOnceWith(
      { accessToken: 'access', refreshToken: 'refresh' },
      true,
      {},
      { offset: 0, pageSize: 10 },
      { title: 'Runes' },
      { sortBy: '', sortDirection: '' },
    );
  });

  test('stay as they were while others load, and if loading them fails', async () => {
    const { result, rerender } = renderGrading();
    await waitFor(() => expect(result.current.query.overviews).toEqual(overviews(1)));

    let resolve!: (value: null) => void;
    vi.mocked(getGradingOverviews).mockReturnValue(new Promise(r => (resolve = r)));
    rerender({ page: 1 });
    expect(result.current.query.isFetching).toBe(true);
    expect(result.current.query.overviews).toEqual(overviews(1));

    await act(async () => resolve(null));
    await waitFor(() => expect(result.current.query.isError).toBe(true));
    expect(result.current.query.overviews).toEqual(overviews(1));
  });

  test('are requested again when the list is shown again', async () => {
    const { result, rerender } = renderGrading();
    await waitFor(() => expect(result.current.query.overviews).toEqual(overviews(1)));
    vi.mocked(getGradingOverviews).mockResolvedValue(overviews(2));

    rerender({ page: 0, isShown: false });
    expect(getGradingOverviews).toHaveBeenCalledTimes(1);
    rerender({ page: 0, isShown: true });

    await waitFor(() => expect(result.current.query.overviews).toEqual(overviews(2)));
  });

  test('are requested again after a row action', async () => {
    vi.mocked(publishGrading).mockResolvedValue(new Response());
    const { result } = renderGrading();
    await waitFor(() => expect(result.current.query.overviews).toEqual(overviews(1)));
    vi.mocked(getGradingOverviews).mockResolvedValue(overviews(2));

    act(() => result.current.mutations.publish(7));

    await waitFor(() => expect(result.current.query.overviews).toEqual(overviews(2)));
    expect(publishGrading).toHaveBeenCalledWith(7, expect.anything());
    expect(showSuccessMessage).toHaveBeenCalledWith('Publish grading successful', 2000);
  });

  test('are not requested again after a row action which failed', async () => {
    vi.mocked(publishGrading).mockResolvedValue(null);
    const { result } = renderGrading();
    await waitFor(() => expect(result.current.query.overviews).toEqual(overviews(1)));

    act(() => result.current.mutations.publish(7));

    await waitFor(() => expect(showWarningMessage).toHaveBeenCalled());
    expect(getGradingOverviews).toHaveBeenCalledTimes(1);
  });
});
