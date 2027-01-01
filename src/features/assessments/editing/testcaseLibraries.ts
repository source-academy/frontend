import type { Assessment, Library } from 'src/commons/assessment/AssessmentTypes';

import { isConfigured } from './XMLParserHelper';
import { EDITING_ID } from './XMLParserTypes';

/**
 * The edited assessment as the backend would serve it for running test cases: each question names
 * their language, falling back as the backend does when it reads the XML.
 */
export function withTestcaseLibraries(assessment: Assessment): Assessment {
  const first = (...libraries: (Library | undefined)[]) => libraries.find(isConfigured);
  return {
    ...assessment,
    id: EDITING_ID,
    questions: assessment.questions.map(question => ({
      ...question,
      frontendGradingLibrary: first(
        question.frontendGradingLibrary,
        assessment.frontendGraderDeployment,
        question.graderLibrary,
        assessment.graderDeployment,
        question.library,
        assessment.globalDeployment,
      ),
    })),
  };
}
