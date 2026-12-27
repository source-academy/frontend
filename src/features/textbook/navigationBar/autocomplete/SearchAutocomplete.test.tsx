import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { emptySearchData } from './query';
import SearchAutocomplete from './SearchAutocomplete';

test.each(['Text Search', 'Index Search'])('%s recovers from a failed fetch', async mode => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const fetchSearchData = vi
    .fn()
    .mockRejectedValueOnce(new Error('Unavailable search data'))
    .mockResolvedValueOnce(emptySearchData);
  const view = render(
    <QueryClientProvider client={client}>
      <SearchAutocomplete
        queryKey="search-retry"
        fetchSearchData={fetchSearchData}
        onNavigate={vi.fn()}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText(mode));
  fireEvent.click(await screen.findByText('Retry search'));
  await waitFor(() => expect(fetchSearchData).toHaveBeenCalledTimes(2));
  expect(await screen.findByPlaceholderText(mode + '...')).toBeTruthy();
  view.unmount();
  client.clear();
});
