import { renderAt } from 'src/commons/utils/__fixtures__/renderAt';
import { showSimpleErrorDialog } from 'src/commons/utils/DialogHelper';
import WorkspaceActions from 'src/commons/workspace/WorkspaceActions';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { fetchGrading } from '../gradingApi';
import GradingWorkspace from './GradingWorkspace';

vi.mock('../gradingApi', () => ({ fetchGrading: vi.fn() }));
vi.mock(
  'src/commons/workspace/Workspace',
  () => import('src/commons/utils/__fixtures__/EmptyComponent'),
);
vi.mock('../../directory/gradingLanguage', () => ({
  useSelectGradingLanguage: () => {},
}));
vi.mock('src/commons/utils/DialogHelper', () => ({ showSimpleErrorDialog: vi.fn() }));

const open = async (answer: string | null) => {
  const question = {
    id: 1,
    type: 'programming',
    answer,
    solutionTemplate: 'template',
    prepend: 'before',
    postpend: 'after',
    testcases: [],
    autogradingResults: [],
    content: '',
  };
  const student = { name: 'Bob', username: 'e1' };
  vi.mocked(fetchGrading).mockResolvedValue({
    assessment: {},
    answers: [{ question, student, grade: { xp: 0, xpAdjustment: 0 } }],
  } as any);
  const view = renderAt(<GradingWorkspace submissionId={3} questionId={0} />, {
    state: { session: { courseId: 1 } },
  });
  await vi.waitFor(() => expect(editorValue(view.store)).toBeDefined());
  return view;
};

const editorValue = (store: ReturnType<typeof renderAt>['store']) =>
  store
    .getActions()
    .findLast(a => a.type === WorkspaceActions.updateEditorValue.type) as ReturnType<
    typeof WorkspaceActions.updateEditorValue
  >;

beforeEach(() => vi.clearAllMocks());

describe('the grading workspace', () => {
  test('puts the answer of the student in the editor, with the rest of the question', async () => {
    const { store } = await open('their code');

    expect(editorValue(store).payload.newEditorValue).toBe('their code');
    expect(store.getActions()).toContainEqual(WorkspaceActions.updateCurrentSubmissionId(3, 0));
    expect(store.getActions()).toContainEqual(
      expect.objectContaining({
        type: WorkspaceActions.resetWorkspace.type,
        payload: expect.objectContaining({
          workspaceOptions: expect.objectContaining({
            programPrependValue: 'before',
            programPostpendValue: 'after',
          }),
        }),
      }),
    );
    expect(showSimpleErrorDialog).not.toHaveBeenCalled();
  });

  test.each(['template', null])(
    'marks the answer %s as unanswered or starts from it',
    async answer => {
      const { store } = await open(answer);

      expect(editorValue(store).payload.newEditorValue).toContain('template');
      expect(showSimpleErrorDialog).toHaveBeenCalledWith({
        contents: 'Question has not been answered.',
      });
    },
  );
});
