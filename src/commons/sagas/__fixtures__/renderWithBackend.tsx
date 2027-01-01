import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';

import { store } from './fakeBackend';

/** What a screen needs around it to work against `fakeBackend`. */
export function backendWrapper() {
  const client = new QueryClient();
  return function BackendWrapper({ children }: React.PropsWithChildren) {
    return (
      <Provider store={store}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </Provider>
    );
  };
}

/** Renders the element in the application's real store, at a URL matching the route pattern. */
export function renderWithBackend(element: React.ReactElement, url = '/', path = url) {
  const router = createMemoryRouter([{ path, element }], { initialEntries: [url] });
  return render(<RouterProvider router={router} />, { wrapper: backendWrapper() });
}
