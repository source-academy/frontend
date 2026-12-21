import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { emptySearchData } from './autocomplete/query';
import type { SearchData } from './autocomplete/types';
import SicpTextbookNavigationBar from './SicpTextbookNavigationBar';

test('injected navigation handles previous, next, contents and search without a router', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const navigate = vi.fn();
  const fetchSearchData = vi.fn(
    async () =>
      ({
        ...emptySearchData,
        textTrie: {
          children: { a: { children: {}, key: 'a', value: ['2#anchor'] } },
          key: '',
          value: [],
        },
        indexTrie: {
          children: {
            a: {
              children: {},
              key: 'a',
              value: [
                { text: 'Index entry', order: '1', id: '3#index-anchor', hasSubindex: false },
              ],
            },
          },
          key: '',
          value: [],
        },
        idToContentMap: { '2#anchor': 'a passage' },
      }) as unknown as SearchData,
  );
  render(
    <QueryClientProvider client={client}>
      <SicpTextbookNavigationBar
        section="1"
        onNavigate={navigate}
        getPrev={section => (section === '1' ? 'preface' : undefined)}
        getNext={section => (section === '1' ? '2' : undefined)}
        queryKey="navigation-test"
        fetchSearchData={fetchSearchData}
        toc={[{ id: '2', label: 'Chapter two', nodeData: '2' }]}
      />
    </QueryClientProvider>,
  );

  fireEvent.click(screen.getByText('Previous'));
  expect(navigate).toHaveBeenLastCalledWith('preface');
  fireEvent.click(screen.getByText('Next'));
  expect(navigate).toHaveBeenLastCalledWith('2');
  fireEvent.click(screen.getByText('Table of Contents'));
  fireEvent.click(await screen.findByText('Chapter two'));
  expect(navigate).toHaveBeenLastCalledWith('2');
  expect(fetchSearchData).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Text Search'));
  await waitFor(() => expect(fetchSearchData).toHaveBeenCalledOnce());
  const input = await screen.findByPlaceholderText('Text Search...');
  fireEvent.change(input, { target: { value: 'a' } });
  fireEvent.click(await screen.findByText('a'));
  fireEvent.click(await screen.findByText('Section 2'));
  expect(navigate).toHaveBeenLastCalledWith('2#anchor');
  fireEvent.click(screen.getByText('Index Search'));
  fireEvent.change(await screen.findByPlaceholderText('Index Search...'), {
    target: { value: 'a' },
  });
  fireEvent.click(await screen.findByText('a'));
  fireEvent.click(await screen.findByText('Index entry'));
  expect(navigate).toHaveBeenLastCalledWith('3#index-anchor');
  client.clear();
});
