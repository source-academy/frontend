import { apiClient, coursePath } from 'src/commons/api/apiClient';
import { reportApiError } from 'src/commons/api/showApiError';
import {
  type Assessment,
  type AssessmentOverview,
  type ContestEntry,
  type IContestVotingQuestion,
  type IProgrammingQuestion,
  QuestionTypes,
} from 'src/commons/assessment/AssessmentTypes';
import { castLibrary } from 'src/commons/utils/CastBackend';

export const getAssessmentOverviews = async () => {
  const overviews = await apiClient.get<any[]>(coursePath('assessments'));
  return overviews.map(
    ({ gradedCount, questionCount, ...overview }) => overview as AssessmentOverview,
  );
};

/**
 * `courseRegId` is for the assessment of another user, as an admin. `password` unlocks one that is
 * protected, the first time.
 */
const getAssessment = async (assessmentId: number, courseRegId?: number, password?: string) => {
  const assessment =
    courseRegId !== undefined
      ? await apiClient.get<Assessment>(
          coursePath(`admin/users/${courseRegId}/assessments/${assessmentId}`),
        )
      : password === undefined
        ? await apiClient.get<Assessment>(coursePath(`assessments/${assessmentId}`))
        : await apiClient.post<Assessment>(coursePath(`assessments/${assessmentId}/unlock`), {
            password,
          });

  assessment.questions = assessment.questions.map(q => {
    if (q.type === QuestionTypes.programming) {
      const question = q as IProgrammingQuestion;
      question.autogradingResults = question.autogradingResults || [];
      question.prepend = question.prepend || '';
      question.postpend = question.postpend || '';
      question.testcases = question.testcases || [];
      q = question;
    }

    if (q.type === QuestionTypes.voting) {
      const question = q as IContestVotingQuestion;
      question.prepend = question.prepend || '';
      question.postpend = question.postpend || '';
    }

    // If the backend returns :nil (null) for grader, then the question is not graded
    // Delete the grader and gradedAt attributes
    if (q.grader === null) {
      delete q.grader;
      delete q.gradedAt;
    }

    // Make library.external.name uppercase
    q.library.external.name = q.library.external.name.toUpperCase();
    // Make globals into an Array of (string, value)
    q.library.globals = Object.entries(q.library.globals as object).map(entry => {
      try {
        entry[1] = window.eval(entry[1]);
      } catch (e) {
        // Preserve the original value when it cannot be evaluated as JavaScript.
      }
      return entry;
    });
    // The language and evaluator are null for a question without them (not yet converted above:
    // `castLibrary` takes the library as the backend sends it, with the globals as an object)
    q.library = {
      ...q.library,
      language: q.library.language ?? undefined,
      evaluator: q.library.evaluator ?? undefined,
    };
    // The library that the test cases run under is cast like the question's own, and absent (not
    // null) for a question without
    if (q.frontendGradingLibrary) {
      q.frontendGradingLibrary = castLibrary(q.frontendGradingLibrary);
    } else {
      delete q.frontendGradingLibrary;
    }

    return q;
  });
  return assessment;
};

/** `getAssessment` for a page that cannot be shown without it: a failure goes back. */
export const getAssessmentOrGoBack = async (
  assessmentId: number,
  courseRegId?: number,
  password?: string,
) =>
  getAssessment(assessmentId, courseRegId, password).catch(error => {
    const isUnlock = courseRegId === undefined && password !== undefined;
    reportApiError(error, isUnlock ? 'Incorrect password' : undefined);
    window.history.back();
    return null;
  });

export const submitAnswer = async (questionId: number, answer: string | number | ContestEntry[]) =>
  apiClient.postForStatus(coursePath(`assessments/question/${questionId}/answer`), {
    answer: typeof answer === 'object' ? answer : `${answer}`,
  });

/** Whether the saved answer is newer than `lastModifiedAt`. */
export const checkAnswerLastModified = async (questionId: number, lastModifiedAt: string) =>
  apiClient
    .post<{ lastModified: boolean }>(
      coursePath(`assessments/question/${questionId}/answerLastModified`),
      { lastModifiedAt },
    )
    .then(response => response.lastModified);

export const submitAssessment = async (assessmentId: number) =>
  apiClient.postForStatus(coursePath(`assessments/${assessmentId}/submit`));
