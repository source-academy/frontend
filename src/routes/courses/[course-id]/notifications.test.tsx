import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { filterNotificationsByType } from 'src/commons/notifications/NotificationBadgeHelper';
import SessionNotificationBadge from 'src/commons/notifications/SessionNotificationBadge';
import {
  answer,
  resetBackend,
  sent,
  sentRequests,
  settle,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { backendWrapper } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import AssessmentInteractButton from 'src/features/assessments/overview/AssessmentInteractButton';
import { beforeEach, expect, test, vi } from 'vitest';

import { Component as CourseLayout } from './_layout';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const LIST = 'GET courses/1/notifications';
const ACKNOWLEDGE = 'POST courses/1/notifications/acknowledge';

const notification = (id: number, assessmentId: number, submissionId: number | null = null) => ({
  id,
  type: submissionId === null ? 'new' : 'submitted',
  assessment_id: assessmentId,
  submission_id: submissionId,
  assessment: { type: 'Quests', title: `Quest ${assessmentId}` },
});

const quests = () => screen.getByRole('region', { name: 'Quests' });
const grading = () => screen.getByRole('region', { name: 'Grading' });

async function openCourse() {
  const element = (
    <>
      {['Quests', 'Grading'].map(type => (
        <section key={type} aria-label={type}>
          <SessionNotificationBadge notificationFilter={filterNotificationsByType(type)} />
        </section>
      ))}
      <AssessmentInteractButton overview={{ id: 2, type: 'Quests', status: 'attempted' } as any} />
    </>
  );
  const router = createMemoryRouter(
    [
      {
        path: '/courses/:courseId',
        element: <CourseLayout />,
        children: [
          { index: true, element },
          { path: '*', element },
        ],
      },
    ],
    { initialEntries: ['/courses/1'] },
  );
  render(<RouterProvider router={router} />, { wrapper: backendWrapper() });
  await vi.waitFor(() => expect(sent()).toContain(LIST));
  await settle();
}

beforeEach(resetBackend);

test('each part of a course counts its own notifications', async () => {
  answer(LIST, { json: [notification(1, 2), notification(2, 3), notification(3, 2, 9)] });
  await openCourse();

  expect(quests()).toHaveTextContent('2');
  expect(grading()).toHaveTextContent('1');
});

test('opening an assessment acknowledges what was said of it, and nothing else', async () => {
  answer(
    LIST,
    { json: [notification(1, 2), notification(2, 3), notification(3, 2, 9)] },
    { json: [notification(2, 3), notification(3, 2, 9)] },
  );
  await openCourse();
  fireEvent.click(screen.getByRole('button', { name: /Review/ }));
  await vi.waitFor(() => expect(quests()).toHaveTextContent('1'));
  await settle();

  expect(sentRequests().filter(({ request }) => request === ACKNOWLEDGE)).toMatchObject([
    { body: { notificationIds: [1] } },
  ]);
  expect(quests()).toHaveTextContent('1');
  expect(grading()).toHaveTextContent('1');
});

test('an assessment without notifications acknowledges nothing', async () => {
  answer(LIST, { json: [notification(2, 3)] });
  await openCourse();
  fireEvent.click(screen.getByRole('button', { name: /Review/ }));
  await settle();

  expect(sent()).not.toContain(ACKNOWLEDGE);
});

test('notifications that cannot be fetched are reported once, and none are shown', async () => {
  answer(LIST, { status: 500 });
  await openCourse();

  expect(warnings()).toHaveLength(1);
  expect(screen.queryByTestId('NotificationBadge')).toBeNull();
});

test('a refused acknowledgement is reported', async () => {
  answer(LIST, { json: [notification(1, 2)] });
  answer(ACKNOWLEDGE, { status: 400 });
  await openCourse();
  fireEvent.click(screen.getByRole('button', { name: /Review/ }));

  await vi.waitFor(() => expect(warnings()).not.toEqual([]));
});
