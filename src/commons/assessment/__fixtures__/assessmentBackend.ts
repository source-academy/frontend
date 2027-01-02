import SessionActions from '../../application/actions/SessionActions';
import { answer, store } from '../../sagas/__fixtures__/fakeBackend';

export const libraryJson = {
  chapter: 1,
  variant: 'default',
  execTimeMs: 1000,
  globals: {},
  external: { name: 'none', symbols: [] },
  languageOptions: {},
  runtime: null,
  language: null,
  evaluator: null,
};

/** A question of an opened assessment as the backend sends it. */
export const questionJson = ({ id, ...overrides }: { id: number } & Record<string, unknown>) => ({
  id,
  type: 'programming',
  blocking: false,
  maxXp: 200,
  xp: 100,
  content: `Question ${id}`,
  library: libraryJson,
  frontendGradingLibrary: null,
  solutionTemplate: 'template;',
  prepend: null,
  postpend: null,
  testcases: [],
  answer: `answer ${id};`,
  lastModifiedAt: '2030-01-01T00:00:00.000Z',
  autogradingStatus: 'none',
  autogradingResults: [],
  grader: null,
  gradedAt: null,
  comments: null,
  ...overrides,
});

/** An opened assessment as the backend sends it. */
export const assessmentJson = (
  questions: Parameters<typeof questionJson>[0][],
  overrides: Record<string, unknown> = {},
) => ({
  id: 8,
  courseId: 1,
  title: 'Runes',
  type: 'Missions',
  story: null,
  number: 'M1',
  reading: null,
  longSummary: 'The briefing',
  hasTokenCounter: false,
  missionPDF: null,
  isMinigame: false,
  isAutosaveEnabled: true,
  questions: questions.map(questionJson),
  ...overrides,
});

/** What the backend answers with, in turn, when assessment 8 is opened. */
export const answerAssessment = (...lists: Parameters<typeof questionJson>[0][][]) =>
  answer('GET courses/1/assessments/8', ...lists.map(list => ({ json: assessmentJson(list) })));

/** An assessment that is open already when a screen that reads it opens. */
export function haveAssessment(questions: Parameters<typeof questionJson>[0][]) {
  answerAssessment(questions);
  store.dispatch(SessionActions.updateAssessment(assessmentJson(questions) as any));
}
