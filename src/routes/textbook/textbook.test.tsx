import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, matchRoutes, RouterProvider } from 'react-router';
import { createStore } from 'src/commons/application/store';
import LanguageDirectoryActions from 'src/features/directory/LanguageDirectoryActions';
import { queries } from 'src/queryKeys';
import { describe, expect, test } from 'vitest';

import { getFullAcademyRouterConfig } from '../router-config';
import { Component as TextbookLayout } from './_layout';
import { Component as TextbookPage } from './[section]';

// A textbook that the frontend knows nothing about
const url = 'https://example.org/book/json/';
const language = (id: string) =>
  ({
    id,
    name: id,
    evaluators: [],
    textbook: { url, name: 'A New Book', route: '/newbook' },
  }) as unknown as ILanguageDefinition;

function renderAt(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(queries.sicp.frontPage(url).queryKey, {
    title: 'The Title',
    authors: [{ name: 'An Author', role: 'author' }],
    licenses: [{ text: ['Licensed under ', { text: 'a licence', href: 'https://example.org' }] }],
  });
  const store = createStore();
  store.dispatch(LanguageDirectoryActions.setLanguages([language('new1'), language('new2')]));
  const router = createMemoryRouter(
    [
      {
        path: ':textbook',
        Component: TextbookLayout,
        children: [{ path: ':section', Component: TextbookPage }],
      },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <Provider store={store}>
        <RouterProvider router={router} />
      </Provider>
    </QueryClientProvider>,
  );
  return store;
}

describe('the pages of a textbook of the directory', () => {
  test('show its title page', async () => {
    renderAt('/newbook/index');
    expect(await screen.findByText('The Title')).toBeTruthy();
    expect(screen.getByText('An Author')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'a licence' })).toBeTruthy();
  });

  test('select its first language', () => {
    const store = renderAt('/newbook/index');
    expect(store.getState().languageDirectory.selectedLanguageId).toBe('new1');
  });

  test('are not found at a route that no textbook has', () => {
    renderAt('/nobook/index');
    expect(screen.queryByText('The Title')).toBeNull();
  });
});

test.each(['/login', '/welcome', '/playground', '/contributors', '/courses/1', '/callback/github'])(
  '%s is not taken for a textbook',
  path => {
    const routes = getFullAcademyRouterConfig({ isLoggedIn: true });
    const matched = matchRoutes(routes, path)!.map(match => match.route.path);
    expect(matched).not.toContain(':textbook');
  },
);
