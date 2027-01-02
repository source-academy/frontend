import { answerOverviews, OVERVIEWS } from 'src/commons/assessment/__fixtures__/overviewBackend';
import { AssessmentStatuses } from 'src/commons/assessment/AssessmentTypes';
import { answer, resetBackend, sentRequests } from 'src/commons/sagas/__fixtures__/fakeBackend';
import { beforeEach, expect, test, vi } from 'vitest';

import GameGlobalAPI from './scenes/gameManager/GameGlobalAPI';
import { getRoomPreviewCode } from './scenes/roomPreview/RoomPreviewHelper';
import { UserStateType } from './state/GameStateTypes';
import GameUserStateManager from './state/GameUserStateManager';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('./SourceAcademyGame', () => ({
  default: {
    getInstance: () => ({
      getAccountInfo: () => ({ accessToken: 'access', refreshToken: 'refresh' }),
      isGameType: () => true,
    }),
  },
  GameType: { Game: 'Game', Simulator: 'Simulator' },
}));

const overviews = { request: OVERVIEWS, token: 'access' };

beforeEach(() => {
  resetBackend();
  answerOverviews([
    { id: 3, number: 'M1', status: AssessmentStatuses.submitted },
    { id: 4, number: 'MYROOM', status: AssessmentStatuses.attempting },
  ]);
});

test('a challenge opens the assessment with that number in a new tab', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  vi.spyOn(window, 'focus').mockImplementation(() => {});
  const api = GameGlobalAPI.getInstance();
  vi.spyOn(api, 'getGameManager').mockReturnValue({ promptWithChoices: async () => 0 } as any);

  await api.promptNavigateToAssessment('M1');

  expect(sentRequests()).toEqual([overviews]);
  expect(open).toHaveBeenCalledWith('/courses/1/missions/3/0', 'blank');
});

test('the assessments that the player has submitted are fetched', async () => {
  const manager = new GameUserStateManager();

  await manager.loadAssessments();

  expect(sentRequests()).toEqual([overviews]);
  expect(await manager.isInUserState(UserStateType.assessments, 'M1')).toBe(true);
  expect(await manager.isInUserState(UserStateType.assessments, 'MYROOM')).toBe(false);
});

test('the room preview runs the program of the room assessment', async () => {
  answer(`${OVERVIEWS}/4`, {
    json: {
      id: 4,
      questions: [
        {
          type: 'programming',
          answer: 'drawRoom();',
          solutionTemplate: '',
          library: { chapter: 4, external: { name: 'NONE', symbols: [] }, globals: {} },
        },
      ],
    },
  });

  const program = await getRoomPreviewCode();

  expect(sentRequests()).toEqual([overviews, { request: `${OVERVIEWS}/4`, token: 'access' }]);
  expect(program.code).toBe('drawRoom();');
});
