import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { queryClient } from 'src/queryClient';

import { store } from './fakeBackend';

type Props = React.PropsWithChildren;

/** What a screen needs around it to work against `fakeBackend`. */
export function backendWrapper() {
  queryClient.clear();
  function BackendWrapper({ children }: Props) {
    return (
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </Provider>
    );
  }
  return BackendWrapper;
}

/** Renders the element in the application's real store, at a URL matching the route pattern. */
export function renderWithBackend(element: React.ReactElement, url = '/', path = url) {
  const router = createMemoryRouter([{ path, element }], { initialEntries: [url] });
  return render(<RouterProvider router={router} />, { wrapper: backendWrapper() });
}
