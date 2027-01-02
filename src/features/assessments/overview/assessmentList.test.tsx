import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { answerOverviews, OVERVIEWS } from 'src/commons/assessment/__fixtures__/overviewBackend';
import { AssessmentStatuses } from 'src/commons/assessment/AssessmentTypes';
import {
  answer,
  resetBackend,
  sentRequests,
  settle,
  successes,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { backendWrapper } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import Assessment from './Assessment';

vi.mock('../workspace/AssessmentWorkspace', () => ({ default: () => 'The workspace' }));
vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const SUBMIT = 'POST courses/1/assessments/2/submit';

const open = async () => {
  const router = createMemoryRouter([
    {
      path: '/:assessmentId?/:questionId?',
      element: <Assessment />,
      loader: () => ({ type: 'Missions' }),
    },
  ]);
  render(<RouterProvider router={router} />, { wrapper: backendWrapper() });
  await vi.waitFor(() => expect(sentRequests()).not.toEqual([]));
  await act(settle);
  return router;
};

const finalize = () => screen.queryByRole('button', { name: /Finalize/ });
const submit = async () => {
  fireEvent.click(finalize()!);
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Finalise' }));
};

beforeEach(() => {
  resetBackend();
  answer('GET courses/1/notifications', { json: [] });
});

test('the assessments of the category are listed', async () => {
  answerOverviews([
    { id: 2, title: 'Runes' },
    { id: 3, title: 'Race', type: 'Contests' },
  ]);
  await open();

  expect(screen.getByText('Runes')).toBeInTheDocument();
  expect(screen.queryByText('Race')).toBeNull();
});

test('a list that cannot be fetched is reported', async () => {
  answer(OVERVIEWS, { status: 500 });
  await open();

  expect(warnings()).toHaveLength(1);
});

describe('an attempted assessment', () => {
  beforeEach(() =>
    answerOverviews(
      [{ id: 2, status: AssessmentStatuses.attempted }],
      [{ id: 2, status: AssessmentStatuses.submitted }],
    ),
  );

  test('can be finalised, and is then shown as submitted', async () => {
    await open();
    await submit();

    await vi.waitFor(() => expect(successes()).toEqual(['Submitted!']));
    expect(sentRequests()).toContainEqual({ request: SUBMIT, token: 'access' });
    await vi.waitFor(() => expect(finalize()).toBeNull());
  });

  test('that the backend does not accept can still be finalised', async () => {
    answer(SUBMIT, { status: 400 });
    await open();
    await submit();

    await vi.waitFor(() => expect(warnings()).not.toEqual([]));
    await act(settle);
    expect(successes()).toEqual([]);
    expect(finalize()).toBeEnabled();
  });
});

test('an assessment attempted since the list was shown can be finalised on the way back', async () => {
  answerOverviews(
    [{ id: 2, status: AssessmentStatuses.attempting }],
    [{ id: 2, status: AssessmentStatuses.attempted }],
  );
  const router = await open();
  expect(sentRequests().filter(({ request }) => request === OVERVIEWS)).toHaveLength(1);
  expect(finalize()).toBeDisabled();

  await act(() => router.navigate('/2/0'));
  expect(screen.getByText('The workspace')).toBeInTheDocument();
  await act(() => router.navigate('/'));

  await vi.waitFor(() => expect(finalize()).toBeEnabled());
});
