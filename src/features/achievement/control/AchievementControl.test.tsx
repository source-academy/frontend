import { act, fireEvent, screen } from '@testing-library/react';
import {
  answer,
  dispatch,
  resetBackend,
  sent,
  sentRequests,
  settle,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import { expect, test, vi } from 'vitest';

import { answerAchievements, answerGoals, OWN_GOALS } from '../__fixtures__/achievementBackend';
import { EventType } from '../AchievementTypes';
import AchievementControl from './AchievementControl';
import { achievementTemplate } from './achievementEditor/AchievementTemplate';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('src/commons/navigation/NavigationPrompt', async () => ({
  default: (await import('src/commons/utils/__fixtures__/EmptyComponent')).default,
}));
vi.mock('./GoalEditor', () => import('src/commons/utils/__fixtures__/EmptyComponent'));
vi.mock('./AchievementPreview', () => import('./__fixtures__/AchievementPreviewFixture'));
vi.mock('./AchievementEditor', () => import('./__fixtures__/AchievementEditorFixture'));

test('the preview follows repeated edits, and the draft is published despite a refresh', async () => {
  resetBackend();
  const achievement = { ...achievementTemplate, uuid: 'achievement', title: 'Original' };
  answerAchievements([achievement], [{ ...achievement, title: 'Remote' }]);
  answerGoals(OWN_GOALS, []);
  renderWithBackend(<AchievementControl />);
  expect(await screen.findByText('Original')).toBeInTheDocument();
  await settle();

  fireEvent.click(screen.getByRole('button', { name: 'Edit achievement' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit achievement' }));
  expect(screen.getByText('Original!!')).toBeInTheDocument();
  // Events fetch the achievements anew while the page is open
  await act(() => dispatch(actions.handleEvent([[EventType.RUN_CODE]])));
  expect(sent().filter(request => request === 'GET courses/1/achievements')).toHaveLength(2);
  expect(screen.getByText('Original!!')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Publish' }));

  const published = () =>
    sentRequests().find(({ request }) => request === 'PUT courses/1/admin/achievements');
  await vi.waitFor(() =>
    expect(published()?.body.achievements).toEqual([
      expect.objectContaining({ uuid: 'achievement', title: 'Original!!' }),
    ]),
  );
  expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
});

test('a draft is published to its course, even when the user goes to another', async () => {
  resetBackend();
  answerAchievements([{ ...achievementTemplate, uuid: 'achievement', title: 'Original' }]);
  answerGoals(OWN_GOALS, []);
  renderWithBackend(<AchievementControl />);
  await screen.findByText('Original');
  await act(settle);
  fireEvent.click(screen.getByRole('button', { name: 'Edit achievement' }));
  fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
  await act(() => dispatch(actions.setCourseRegistration({ courseId: 2 })));

  expect(sent().filter(request => request.startsWith('PUT'))).toEqual([
    'PUT courses/1/admin/goals',
    'PUT courses/1/admin/achievements',
  ]);
});

test('a draft that could not be published can be published again', async () => {
  resetBackend();
  answerAchievements([{ ...achievementTemplate, uuid: 'achievement', title: 'Original' }]);
  answerGoals(OWN_GOALS, []);
  answer('PUT courses/1/admin/achievements', { status: 500 }, {});
  renderWithBackend(<AchievementControl />);
  await screen.findByText('Original');
  await act(settle);
  fireEvent.click(screen.getByRole('button', { name: 'Edit achievement' }));
  fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
  await vi.waitFor(() => expect(warnings()).toHaveLength(1));

  fireEvent.click(await screen.findByRole('button', { name: 'Publish' }));
  await act(settle);
  expect(
    sentRequests()
      .filter(({ request }) => request === 'PUT courses/1/admin/achievements')
      .map(({ body }) => body.achievements[0].title),
  ).toEqual(['Original!', 'Original!']);
  expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
});

test('changes made during a publication wait for its end', async () => {
  resetBackend();
  answerAchievements([{ ...achievementTemplate, uuid: 'achievement', title: 'Original' }]);
  answerGoals(OWN_GOALS, []);
  renderWithBackend(<AchievementControl />);
  await screen.findByText('Original');
  await act(settle);
  let answerFirst = (_: Response) => {};
  vi.mocked(fetch).mockReturnValueOnce(new Promise(resolve => (answerFirst = resolve)));
  fireEvent.click(screen.getByRole('button', { name: 'Edit achievement' }));
  fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
  await act(settle);
  fireEvent.click(screen.getByRole('button', { name: 'Edit achievement' }));
  expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();

  answerFirst(new Response('{}'));
  expect(await screen.findByRole('button', { name: 'Publish' })).toBeInTheDocument();
});
