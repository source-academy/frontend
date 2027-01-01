import { emptyLibrary } from 'src/commons/assessment/AssessmentTypes';
import { describe, expect, test } from 'vitest';

import { withTestcaseLibraries } from './testcaseLibraries';

const named = (language: string) => ({ ...emptyLibrary(), language });

/** In the order in which they are taken for a question's test cases. */
const settings = [
  'question frontend grader',
  'mission frontend grader',
  'question backend grader',
  'mission backend grader',
  'question student',
  'mission student',
];

describe('the language of a question’s test cases', () => {
  test.each(settings.map((setting, index) => [setting, index]))(
    'is that of the %s when nothing before it says',
    (setting, index) => {
      const [
        questionFrontend,
        missionFrontend,
        questionBackend,
        missionBackend,
        question,
        mission,
      ] = settings.map((name, i) => (i < index ? emptyLibrary() : named(name)));

      const { questions } = withTestcaseLibraries({
        frontendGraderDeployment: missionFrontend,
        graderDeployment: missionBackend,
        globalDeployment: mission,
        questions: [
          {
            frontendGradingLibrary: questionFrontend,
            graderLibrary: questionBackend,
            library: question,
          },
        ],
      } as any);

      expect((questions[0] as any).frontendGradingLibrary.language).toBe(setting);
    },
  );
});
