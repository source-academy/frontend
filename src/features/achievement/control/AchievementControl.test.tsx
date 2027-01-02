import { fireEvent, screen } from '@testing-library/react';
import { resetBackend, sentRequests, settle } from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { expect, test, vi } from 'vitest';

import { answerAchievements, answerGoals, OWN_GOALS } from '../__fixtures__/achievementBackend';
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

test('the preview follows repeated edits, and the draft is published', async () => {
  resetBackend();
  answerAchievements([{ ...achievementTemplate, uuid: 'achievement', title: 'Original' }]);
  answerGoals(OWN_GOALS, []);
  renderWithBackend(<AchievementControl />);
  expect(await screen.findByText('Original')).toBeInTheDocument();
  await settle();

  fireEvent.click(screen.getByRole('button', { name: 'Edit achievement' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit achievement' }));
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
