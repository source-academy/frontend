import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';

import type { OverallState } from '../../application/ApplicationTypes';
import { mockInitialStore } from '../../mocks/StoreMocks';
import type { DeepPartial } from '../TypeHelper';

type Options = {
  state?: DeepPartial<OverallState>;
  /** The URL that the element is shown at */
  url?: string;
  /** The route pattern, for an element that reads URL parameters */
  path?: string;
};

/** Renders the element inside a store and a router, so that a test can see where it leads. */
export function renderAt(
  element: React.ReactElement,
  { state, url = '/', path = url }: Options = {},
) {
  const store = mockInitialStore(state) as ReturnType<typeof mockInitialStore> & {
    getActions: () => { type: string }[];
  };
  const router = createMemoryRouter(
    [
      { path, element },
      { path: '*', element: null },
    ],
    { initialEntries: [url] },
  );
  const view = render(
    <Provider store={store}>
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </Provider>,
  );
  return { ...view, router, store, pathname: () => router.state.location.pathname };
}
