import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { queries } from 'src/queryKeys';
import { expect, test, vi } from 'vitest';

import TextbookPanel from './TextbookPanel';

vi.mock('src/queryKeys', async importOriginal => {
  const original = await importOriginal<typeof import('src/queryKeys')>();
  const fail = async () => {
    throw new Error('Unavailable navigation');
  };
  return {
    ...original,
    queries: {
      ...original.queries,
      sicp: {
        ...original.queries.sicp,
        tocNavigationPy: { ...original.queries.sicp.tocNavigationPy, queryFn: fail },
        tocNavigationJs: { ...original.queries.sicp.tocNavigationJs, queryFn: fail },
      },
    },
  };
});

test.each(['SICPy', 'SICP JS'] as const)(
  '%s renders exercises, solutions, figures and references when navigation metadata fails',
  async book => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    const python = book === 'SICPy';
    const toc = python ? queries.sicp.tocPy : queries.sicp.tocJs;
    const section = python ? queries.sicp.sectionPy : queries.sicp.sectionJs;
    const prefix = python ? '/sicpy/' : '/sicpjs/';
    client.setQueryData(toc.queryKey, [{ id: '1', label: 'Chapter one', nodeData: '1' }]);
    client.setQueryData(section('1').queryKey, [
      {
        tag: 'EXERCISE',
        title: 'Exercise 1.1',
        child: [{ tag: 'TEXT', child: [{ tag: '#text', body: 'Readable exercise body' }] }],
        solution: [{ tag: 'TEXT', child: [{ tag: '#text', body: 'Readable solution' }] }],
      },
      {
        tag: 'FIGURE',
        snippet: { tag: 'SNIPPET', body: 'figure_example()', eval: true, output: '42' },
      },
      { tag: 'LINK', body: 'Outside reference', href: 'https://external.example' },
      { tag: 'REF', body: 'Other application page', href: '/playground#target' },
      { tag: 'REF', body: 'Go to section', href: prefix + '2#target' },
    ]);
    client.setQueryData(section('2').queryKey, [
      { tag: 'TITLE', id: '#target', body: 'Target section' },
      { tag: 'REF', body: 'Return to target', href: prefix + '2#target' },
    ]);
    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/courses/1/assessments/1/1']}>
          <div className="WorkspaceParent bp6-dark">
            <div className="side-content">
              <TextbookPanel book={book} />
            </div>
          </div>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByText('Chapter one'));
    expect(await screen.findByText('Readable exercise body')).toBeTruthy();
    fireEvent.click(screen.getByText('Show Solution'));
    expect(screen.getByText('Readable solution')).toBeTruthy();
    fireEvent.click(screen.getByText('Hide Solution'));
    expect(screen.getByText('Show Solution')).toBeTruthy();
    expect(view.container.querySelector('.sicp-code-snippet-open')).toBeNull();
    expect(view.container.querySelector('.sicp-figure code')?.textContent).toContain(
      'figure_example()',
    );
    for (const name of ['Outside reference', 'Other application page']) {
      const link = screen.getByRole('link', { name });
      expect(link.hasAttribute('href')).toBe(false);
      expect(link.getAttribute('aria-disabled')).toBe('true');
      fireEvent.click(link);
      expect(screen.getByText('Readable exercise body')).toBeTruthy();
    }
    await screen.findByText('Retry chapter navigation');
    fireEvent.click(screen.getByText('Go to section'));
    expect(await screen.findByText('Target section')).toBeTruthy();

    const scroll = view.container.querySelector<HTMLElement>('.Sicp')!;
    const anchor = scroll.querySelector<HTMLElement>('.sicp-anchor-link')!;
    vi.spyOn(anchor, 'getBoundingClientRect').mockImplementation(
      () => new DOMRect(0, 25 - scroll.scrollTop),
    );
    scroll.scrollTop = 500;
    fireEvent.click(screen.getByText('Return to target'));
    await waitFor(() => expect(scroll.scrollTop).toBe(25));
    view.unmount();
    client.clear();
  },
);

test.each(['SICPy', 'SICP JS'] as const)(
  '%s uses the textbook spinner while contents and a chapter load',
  async book => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    const toc = book === 'SICPy' ? queries.sicp.tocPy : queries.sicp.tocJs;
    let finish!: (response: Response) => void;
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(
      () =>
        new Promise<Response>(resolve => {
          finish = resolve;
        }),
    );
    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <TextbookPanel book={book} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    try {
      expect(screen.getByText('Loading Content')).toBeInTheDocument();
      expect(view.container.querySelector('.bp6-spinner')).not.toBeNull();
      await waitFor(() => expect(client.getQueryState(toc.queryKey)?.status).toBe('success'));
      act(() => {
        client.setQueryData(toc.queryKey, [{ id: '1', label: 'Chapter one', nodeData: '1' }]);
      });
      fireEvent.click(await screen.findByText('Chapter one'));
      expect(screen.getByText('Loading Content')).toBeInTheDocument();
      expect(view.container.querySelector('.bp6-spinner')).not.toBeNull();
      await act(async () => {
        finish(new Response(JSON.stringify([{ tag: 'TITLE', body: 'Loaded chapter' }])));
      });
      expect(await screen.findByText('Loaded chapter')).toBeInTheDocument();
      expect(screen.queryByText('Loading Content')).not.toBeInTheDocument();
    } finally {
      view.unmount();
      client.clear();
      fetch.mockRestore();
    }
  },
);
