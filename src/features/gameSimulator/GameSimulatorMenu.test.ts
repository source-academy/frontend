import { expect, test, vi } from 'vitest';

import GameSimulatorMenu from './GameSimulatorMenu';

const account = vi.hoisted(() => ({ role: '' }));
vi.mock('src/features/game/SourceAcademyGame', () => ({
  default: { getInstance: () => ({ getAccountInfo: () => account }) },
}));
vi.mock('src/features/game/parser/Parser', () => ({ default: {} }));
vi.mock('src/features/game/layer/GameLayerManager', () => ({ default: class {} }));
vi.mock('src/features/game/effects/LoadingScreen', () => ({ addLoadingScreen: () => {} }));
vi.mock('src/features/game/utils/ButtonUtils', () => ({ createButton: () => {} }));

test.each([
  ['student', 0],
  ['staff', 1],
  ['admin', 1],
])('the menu of the game simulator for %s is shown %i times', async (role, times) => {
  account.role = role;
  const menu = new GameSimulatorMenu() as any;
  menu.renderBackground = vi.fn();
  menu.renderOptionButtons = vi.fn();
  await menu.create();
  expect(menu.renderOptionButtons).toHaveBeenCalledTimes(times);
});
