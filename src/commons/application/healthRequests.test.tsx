import { act, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, expect, test, vi } from 'vitest';

import { answer, resetBackend, sent, settle } from '../sagas/__fixtures__/fakeBackend';
import ApplicationWrapper from './ApplicationWrapper';
import { createStore } from './store';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
// The pages are not the subject here
vi.mock('../../routes/router-config', () => ({
  getFullAcademyRouterConfig: () => [{ path: '*', element: 'the application' }],
  playgroundOnlyRouterConfig: [{ path: '*', element: 'the application' }],
}));

beforeEach(() => resetBackend());

test.each([
  [200, 'the application'],
  [503, 'Under maintenance'],
])('a backend that answers the health check with %i shows "%s"', async (status, shown) => {
  answer('GET /', { status });
  render(
    <Provider store={createStore()}>
      <ApplicationWrapper />
    </Provider>,
  );
  await act(settle);

  expect(sent()).toEqual(['GET /']);
  expect(screen.getByText(shown)).toBeInTheDocument();
});
