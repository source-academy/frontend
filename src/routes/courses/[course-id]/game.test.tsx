import { beforeEach, describe, expect, test, vi } from 'vitest';

import { renderAt } from '../../../commons/utils/__fixtures__/renderAt';
import AchievementActions from '../../../features/achievement/AchievementActions';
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
vi.mock('src/features/game/createSourceAcademyGame', () => ({
  createSourceAcademyGame: () => game,
}));
vi.mock('src/features/game/SourceAcademyGame', () => ({
  default: { getInstance: () => instance },
}));
vi.mock('src/features/game/GameDisplay', () => ({
  default: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));
vi.mock('src/features/game/save/GameSaveRequests', () => ({ saveData: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

describe('the game page', () => {
  test('gives the game the account and the achievements, and ends it on leaving', () => {
    const { store, unmount } = renderAt(<Game />, {
      state: { session: { name: 'Ada', accessToken: 'a' }, achievement: { goals: [] } },
    });

    expect(instance.setAccountInfo).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Ada', accessToken: 'a' }),
    );
    expect(instance.setGoals).toHaveBeenCalledWith([]);
    expect(store.getActions()).toEqual([
      AchievementActions.getAchievements(),
      AchievementActions.getOwnGoals(),
    ]);

    unmount();
    expect(game.destroy).toHaveBeenCalledWith(true);
  });
});
