import { resetBackend } from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import {
  answerAchievements,
  answerGoals,
  OWN_GOALS,
} from 'src/features/achievement/__fixtures__/achievementBackend';
import { type AchievementGoal, GoalType } from 'src/features/achievement/AchievementTypes';
import { achievementTemplate } from 'src/features/achievement/control/achievementEditor/AchievementTemplate';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { Component as Game } from './game';

const { game, instance } = vi.hoisted(() => ({
  game: { isMounted: true, stopAllSounds: vi.fn(), destroy: vi.fn() },
  instance: {
    setAccountInfo: vi.fn(),
    setAchievements: vi.fn(),
    setGoals: vi.fn(),
    toggleUsingMock: vi.fn(),
  },
}));
vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('src/features/game/createSourceAcademyGame', () => ({
  createSourceAcademyGame: () => game,
}));
vi.mock('src/features/game/SourceAcademyGame', () => ({
  default: { getInstance: () => instance },
}));
vi.mock(
  'src/features/game/GameDisplay',
  () => import('../../../commons/utils/__fixtures__/PassThrough'),
);
vi.mock('src/features/game/save/GameSaveRequests', () => ({ saveData: vi.fn() }));

beforeEach(resetBackend);

const goal: AchievementGoal = {
  uuid: 'g',
  text: 'Play',
  achievementUuids: ['a'],
  meta: { type: GoalType.MANUAL, targetCount: 2 },
  count: 1,
  targetCount: 2,
  completed: false,
};

describe('the game page', () => {
  test('gives the game the account and the achievements, and ends it on leaving', async () => {
    answerAchievements([{ ...achievementTemplate, uuid: 'a', title: 'Player' }]);
    answerGoals(OWN_GOALS, [goal]);
    const { unmount } = renderWithBackend(<Game />);

    expect(instance.setAccountInfo).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: 'access', refreshToken: 'refresh' }),
    );
    await vi.waitFor(() => {
      expect(instance.setAchievements).toHaveBeenLastCalledWith([
        expect.objectContaining({ uuid: 'a', title: 'Player' }),
      ]);
      expect(instance.setGoals).toHaveBeenLastCalledWith([
        expect.objectContaining({ uuid: 'g', count: 1, completed: false }),
      ]);
    });

    unmount();
    expect(game.destroy).toHaveBeenCalledWith(true);
  });
});
