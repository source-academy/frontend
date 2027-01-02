import type { ILanguageDefinition } from '@sourceacademy/language-directory/dist/types';
import { act, fireEvent, screen } from '@testing-library/react';
import {
  answerAssessment,
  assessmentJson,
  libraryJson,
} from 'src/commons/assessment/__fixtures__/assessmentBackend';
import { haveOverviews } from 'src/commons/assessment/__fixtures__/overviewBackend';
import {
  answer,
  resetBackend,
  sent,
  sentRequests,
  settle,
  store,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import { renderWithBackend } from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { showSimpleConfirmDialog } from 'src/commons/utils/DialogHelper';
import WorkspaceActions from 'src/commons/workspace/WorkspaceActions';
import LanguageDirectoryActions from 'src/features/directory/LanguageDirectoryActions';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import AssessmentWorkspace, { type AssessmentWorkspaceProps } from './AssessmentWorkspace';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});
vi.mock('src/commons/utils/DialogHelper', () => ({ showSimpleConfirmDialog: vi.fn() }));
vi.mock('src/commons/workspace/Workspace', () => ({
  default: ({ controlBarProps, mcqProps, sideContentProps }: any) => (
    <>
      {controlBarProps.editorButtons}
      {sideContentProps.tabs.leadingTabs[0].body}
      {mcqProps.mcq.choices?.map(({ content }: any, index: number) => (
        <button key={index} onClick={() => mcqProps.handleMCQSubmit(index)}>
          {content}
        </button>
      ))}
    </>
  ),
}));

const ASSESSMENT = 'GET courses/1/assessments/8';
const UNLOCK = 'POST courses/1/assessments/8/unlock';
const SAVE = 'POST courses/1/assessments/question/2/answer';
const CHECK = 'POST courses/1/assessments/question/2/answerLastModified';

const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});

beforeEach(() => {
  resetBackend();
  back.mockClear();
  vi.mocked(showSimpleConfirmDialog).mockReset();
  haveOverviews({ id: 8, isAutosaveEnabled: false, maxTeamSize: 1 });
  answerAssessment([{ id: 2 }, { id: 4 }]);
  answer('GET courses/1/assessments/question/2/versions', { json: [] });
  answer('GET courses/1/assessments/question/4/versions', { json: [] });
});

const workspace = (props: Partial<AssessmentWorkspaceProps> = {}) => (
  <AssessmentWorkspace
    assessmentId={8}
    questionId={0}
    needsPassword={false}
    notAttempted={false}
    canSave
    fromContestLeaderboard={false}
    assessmentConfiguration={{ type: 'Missions' } as any}
    {...props}
  />
);

async function open(props?: Partial<AssessmentWorkspaceProps>) {
  const view = renderWithBackend(workspace(props));
  await act(settle);
  return view;
}

const state = () => store.getState().workspaces.assessment;
const editorValue = () => state().editorTabs[0].value;
async function edit(code: string) {
  act(() => {
    store.dispatch(WorkspaceActions.updateEditorValue('assessment', 0, code));
    store.dispatch(WorkspaceActions.updateHasUnsavedChanges('assessment', true));
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await act(settle);
}

describe('an assessment that is opened', () => {
  test('shows its question, with the answer in the editor', async () => {
    await open();

    expect(sentRequests()).toContainEqual({ request: ASSESSMENT, token: 'access' });
    expect(screen.getByText('Question 2')).toBeInTheDocument();
    expect(editorValue()).toBe('answer 2;');
    expect(state()).toMatchObject({ programPrependValue: '', programPostpendValue: '' });
    expect(warnings()).toEqual([]);
  });

  test('starts from the template without an answer', async () => {
    answerAssessment([{ id: 2, answer: null }]);
    await open();

    expect(editorValue()).toBe('template;');
  });

  test('is fetched again each time', async () => {
    const { unmount } = await open();
    unmount();
    answerAssessment([{ id: 2, content: 'Corrected' }]);
    await open();

    expect(await screen.findByText('Corrected')).toBeInTheDocument();
  });

  test('leads back if it cannot be fetched', async () => {
    answer(ASSESSMENT, { status: 400 });
    await open();

    expect(back).toHaveBeenCalledOnce();
    expect(warnings()).toHaveLength(1);
  });
});

describe('a locked assessment', () => {
  test('is unlocked with the password', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue('secret');
    answer(UNLOCK, { json: assessmentJson([{ id: 2 }]) });
    await open({ needsPassword: true });

    expect(sentRequests()).toContainEqual({
      request: UNLOCK,
      token: 'access',
      body: { password: 'secret' },
    });
    expect(sent()).not.toContain(ASSESSMENT);
    expect(editorValue()).toBe('answer 2;');
  });

  test('leads back with a wrong password, and says so', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue('wrong');
    answer(UNLOCK, { status: 403 });
    await open({ needsPassword: true });

    expect(back).toHaveBeenCalledOnce();
    expect(warnings()).toEqual(['Incorrect password']);
  });

  test('leads back without a password', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue(null);
    await open({ needsPassword: true });

    expect(back).toHaveBeenCalledOnce();
    expect(sent()).not.toContain(UNLOCK);
    expect(sent()).not.toContain(ASSESSMENT);
  });
});

describe('an answer', () => {
  test('is saved', async () => {
    await open();
    await edit('changed;');

    expect(sentRequests()).toContainEqual({
      request: SAVE,
      token: 'access',
      body: { answer: 'changed;' },
    });
    expect(state()).toMatchObject({ saveStatus: 'saved', hasUnsavedChanges: false });
  });

  test('is kept for when the question is shown again', async () => {
    const { unmount } = await open();
    await edit('changed;');
    unmount();
    answer(ASSESSMENT, { status: 500 });
    const second = await open({ questionId: 1 });
    expect(editorValue()).toBe('answer 4;');
    second.unmount();
    await open();

    expect(editorValue()).toBe('changed;');
  });

  test.each([
    [400, '', 'Error while communicating with backend: 400 '],
    [409, 'Too late', 'Too late'],
  ])('that is refused with %i is reported, and stays unsaved', async (status, text, message) => {
    answer(SAVE, { status, text });
    await open();
    await edit('changed;');

    expect(warnings()).toContain(message);
    expect(state()).toMatchObject({ saveStatus: 'saveFailed', hasUnsavedChanges: true });
    expect(editorValue()).toBe('changed;');
  });

  test('to a multiple choice question is the index of the choice', async () => {
    const choices = ['A', 'B'].map((content, id) => ({ id, content, hint: null }));
    answerAssessment([{ id: 2, type: 'mcq', choices, answer: null }]);
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'B' }));
    await act(settle);

    expect(sentRequests()).toContainEqual({
      request: SAVE,
      token: 'access',
      body: { answer: '1' },
    });
  });
});

describe('the answer of a team', () => {
  beforeEach(() => {
    haveOverviews({ id: 8, maxTeamSize: 2 });
    answer('GET courses/1/team/8', {
      json: {
        teamId: 4,
        assessmentId: 8,
        assessmentName: 'Runes',
        assessmentType: 'Missions',
        studentIds: [1, 2],
        studentNames: ['Ann', 'Bob'],
      },
    });
  });

  test('is saved at once if nobody has changed it', async () => {
    answer(CHECK, { json: { lastModified: false } });
    await open();
    await edit('changed;');

    expect(sentRequests()).toContainEqual({
      request: CHECK,
      token: 'access',
      body: { lastModifiedAt: '2030-01-01T00:00:00.000Z' },
    });
    expect(showSimpleConfirmDialog).not.toHaveBeenCalled();
    expect(sent()).toContain(SAVE);
  });

  test.each([true, false])(
    'changed by another member replaces theirs only if confirmed: %s',
    async confirmed => {
      vi.mocked(showSimpleConfirmDialog).mockResolvedValue(confirmed);
      answer(CHECK, { json: { lastModified: true } });
      await open();
      await edit('changed;');

      expect(showSimpleConfirmDialog).toHaveBeenCalledOnce();
      expect(sent().includes(SAVE)).toBe(confirmed);
    },
  );
});

describe('the language of an opened assessment', () => {
  const language = (id: string, evaluator: string) =>
    ({ id, name: id, evaluators: [{ id: evaluator, name: evaluator }] }) as ILanguageDefinition;
  const languages = [language('python1', 'python1Py2js'), language('ocaml', 'ocamlJsOfOCaml')];
  const ocaml = { ...libraryJson, language: 'ocaml', evaluator: 'ocamlJsOfOCaml' };
  const selection = () => {
    const { selectedLanguageId, selectedEvaluatorId } = store.getState().languageDirectory;
    return [selectedLanguageId, selectedEvaluatorId];
  };

  beforeEach(() => {
    store.dispatch(LanguageDirectoryActions.setLanguages(languages));
    store.dispatch(LanguageDirectoryActions.clearSelectedLanguage());
  });

  test.each([
    ['at the position of the chapter', libraryJson, ['python1', 'python1Py2js']],
    ['that the first question names', ocaml, ['ocaml', 'ocamlJsOfOCaml']],
  ])('is the one %s', async (_, library, expected) => {
    answerAssessment([{ id: 2, library }]);
    await open();

    expect(selection()).toEqual(expected);
  });

  test('is none if the directory lacks it, whatever was selected before', async () => {
    store.dispatch(LanguageDirectoryActions.setSelectedLanguage('python1'));
    answerAssessment([{ id: 2, library: { ...ocaml, evaluator: 'ocamlNope' } }]);
    await open();

    expect(selection()[0]).toBeNull();
  });
});
