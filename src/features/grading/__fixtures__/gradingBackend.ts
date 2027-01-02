import { answer } from 'src/commons/sagas/__fixtures__/fakeBackend';

export const GRADING = 'GET courses/1/admin/grading/3';

const libraryJson = {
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

const gradeJson = { grader: null, gradedAt: null, xp: 100, xpAdjustment: 0, comments: null };

type Answer = {
  id?: number;
  question?: object;
  grade?: Partial<Record<keyof typeof gradeJson, unknown>>;
  student?: object;
  team?: object | null;
  ai_comments?: object | null;
  solution?: string;
};

/** An answer as the backend sends it, to the question with the same id. */
const answerJson = ({ id = 2, question, grade, ...others }: Answer) => ({
  id,
  prompts: [],
  ai_comments: null,
  student: { id: 9, name: 'Ada', username: 'e1' },
  team: {},
  solution: 'return 1;',
  ...others,
  question: {
    id,
    type: 'programming',
    blocking: false,
    maxXp: 200,
    content: `Question ${id}`,
    library: libraryJson,
    frontendGradingLibrary: null,
    solutionTemplate: 'template;',
    prepend: null,
    postpend: null,
    testcases: [],
    answer: `answer ${id};`,
    autogradingStatus: 'none',
    autogradingResults: [],
    ...question,
  },
  grade: { ...gradeJson, ...grade },
});

/** A submission as the backend sends it. */
const submissionJson = (answers: Answer[]) => ({
  assessment: {
    id: 1,
    title: 'Runes',
    summaryShort: null,
    summaryLong: 'The briefing',
    coverPicture: null,
    number: 'M1',
    story: null,
    reading: null,
  },
  answers: answers.map(answerJson),
  enable_llm_grading: false,
});

/** What the backend answers with, in turn, when submission 3 is fetched. */
export const answerGrading = (...submissions: Answer[][]) =>
  answer(GRADING, ...submissions.map(answers => ({ json: submissionJson(answers) })));
