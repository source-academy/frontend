import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';
import {
  answer,
  dispatch,
  resetBackend,
  sent,
  store,
  successes,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { actions } from 'src/commons/utils/ActionsHelper';
import LanguageDirectoryActions from 'src/features/directory/LanguageDirectoryActions';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

const back = vi.spyOn(window.history, 'back');

beforeEach(() => {
  resetBackend();
  back.mockImplementation(() => {});
});
afterEach(() => back.mockClear());

const language = (id: string, ...evaluators: string[]) =>
  ({
    id,
    name: id,
    evaluators: evaluators.map(evaluator => ({
      id: evaluator,
      name: evaluator,
      path: `https://example.com/${evaluator}.js`,
      capabilities: [],
    })),
  }) as ILanguageDefinition;
const python = language('python1', 'python1Py2js');
const ocaml = language('ocaml', 'ocamlJsOfOCaml');

const withLibrary = (library?: object) => ({
  json: {
    id: 9,
    questions: library
      ? [
          {
            id: 1,
            type: 'mcq',
            library: { chapter: 1, external: { name: 'none' }, globals: {}, ...library },
          },
        ]
      : [],
  },
});
const ASSESSMENT = 'GET courses/1/assessments/9';
const selection = () => {
  const { selectedLanguageId, selectedEvaluatorId } = store.getState().languageDirectory;
  return [selectedLanguageId, selectedEvaluatorId];
};

describe('the language of a fetched assessment', () => {
  beforeEach(() => {
    store.dispatch(LanguageDirectoryActions.clearSelectedLanguage());
    store.dispatch(LanguageDirectoryActions.setLanguages([python, ocaml]));
  });

  test('is the one at the position of the chapter of the first question', async () => {
    answer(ASSESSMENT, withLibrary({}));
    await dispatch(actions.fetchAssessment(9));

    expect(selection()).toEqual(['python1', 'python1Py2js']);
  });

  test('is the one that the first question names', async () => {
    answer(ASSESSMENT, withLibrary({ language: 'ocaml', evaluator: 'ocamlJsOfOCaml' }));
    await dispatch(actions.fetchAssessment(9));

    expect(selection()).toEqual(['ocaml', 'ocamlJsOfOCaml']);
  });

  test('is cleared for an assessment without one', async () => {
    store.dispatch(LanguageDirectoryActions.setSelectedLanguage('python1'));
    answer(ASSESSMENT, withLibrary());
    await dispatch(actions.fetchAssessment(9));

    expect(selection()[0]).toBeNull();
  });

  test.each([
    ['named', { language: 'ocaml', evaluator: 'ocamlJsOfOCaml' }, ['ocaml', 'ocamlJsOfOCaml']],
    ['at a position', {}, ['python1', 'python1Py2js']],
  ])('%s is selected once the directory has arrived', async (_, library, expected) => {
    store.dispatch(LanguageDirectoryActions.setLanguages([]));
    answer(ASSESSMENT, withLibrary(library));
    await dispatch(actions.fetchAssessment(9));
    await dispatch(LanguageDirectoryActions.setLanguages([python, ocaml]));

    expect(selection()).toEqual(expected);
  });

  test('is not replaced by another when the directory lacks its evaluator', async () => {
    store.dispatch(LanguageDirectoryActions.setLanguages([]));
    answer(ASSESSMENT, withLibrary({ language: 'ocaml', evaluator: 'ocamlNope' }));
    await dispatch(actions.fetchAssessment(9));
    await dispatch(LanguageDirectoryActions.setLanguages([python, ocaml]));

    expect(selection()).not.toContain('ocaml');
    expect(selection()).not.toContain('ocamlJsOfOCaml');
  });
});

test('overviews are stored without the counts of questions', async () => {
  answer('GET courses/1/assessments', { json: [{ id: 2, gradedCount: 1, questionCount: 3 }] });
  await dispatch(actions.fetchAssessmentOverviews());

  expect(store.getState().session.assessmentOverviews).toStrictEqual([{ id: 2 }]);
});

test.each([
  ['an assessment', actions.fetchAssessment(9), ASSESSMENT],
  [
    'a locked assessment',
    actions.fetchAssessment(9, 'secret'),
    `POST courses/1/assessments/9/unlock`,
  ],
  [
    'that of a student',
    actions.fetchAssessmentAdmin(9, 2),
    'GET courses/1/admin/users/2/assessments/9',
  ],
])('%s that cannot be fetched sends the user back', async (_, action, request) => {
  answer(request, { status: 400 });
  await dispatch(action);

  expect(sent()).toEqual([request]);
  expect(back).toHaveBeenCalled();
  expect(warnings()).not.toEqual([]);
});

test('a wrong password is said to be wrong', async () => {
  answer('POST courses/1/assessments/9/unlock', { status: 403 });
  await dispatch(actions.fetchAssessment(9, 'secret'));

  expect(warnings()).toEqual(['Incorrect password']);
});

test('a copy that cannot be checked is reported as unknown', async () => {
  answer('POST courses/1/assessments/question/4/answerLastModified', { status: 400 });
  const save = vi.fn();
  await dispatch(actions.checkAnswerLastModifiedAt(4, 'then', save));

  expect(save).toHaveBeenCalledWith(null);
});

test('an unsent assessment is not said to be submitted', async () => {
  answer('POST courses/1/assessments/2/submit', { status: 400 });
  store.dispatch(actions.updateAssessmentOverviews([{ id: 2, status: 'attempting' } as any]));
  await dispatch(actions.submitAssessment(2));

  expect(successes()).toEqual([]);
  expect(store.getState().session.assessmentOverviews).toMatchObject([{ status: 'attempting' }]);
});
