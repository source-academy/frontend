import { expect, test, vi } from 'vitest';

import GameGlobalAPI from './GameGlobalAPI';

vi.mock('src/commons/sagas/RequestsSaga', () => ({
  getAssessmentOverviews: async () => [{ number: 'M1', id: 3, type: 'Missions' }],
}));
vi.mock('../../SourceAcademyGame', () => ({
  default: { getInstance: () => ({ getAccountInfo: () => ({}) }) },
}));
vi.mock('../../utils/GameUtils', async importActual => ({
  ...(await importActual()),
  courseId: () => 7,
}));

test('accepting a challenge opens the assessment in a new tab', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  vi.spyOn(window, 'focus').mockImplementation(() => {});
  const api = GameGlobalAPI.getInstance();
  vi.spyOn(api, 'getGameManager').mockReturnValue({ promptWithChoices: async () => 0 } as any);

  await api.promptNavigateToAssessment('M1');

  expect(open).toHaveBeenCalledWith('/courses/7/missions/3/0', 'blank');
});
