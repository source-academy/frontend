import { beforeEach, describe, expect, test, vi } from 'vitest';

import { renderAt } from '../../../../commons/utils/__fixtures__/renderAt';
import { showSimpleErrorDialog } from '../../../../commons/utils/DialogHelper';
import WorkspaceActions from '../../../../commons/workspace/WorkspaceActions';
import GradingWorkspace from './GradingWorkspace';

vi.mock(
  '../../../../commons/workspace/Workspace',
  () => import('../../../../commons/utils/__fixtures__/EmptyComponent'),
);
vi.mock('../../../../features/directory/gradingLanguage', () => ({
  useSelectGradingLanguage: () => {},
}));
vi.mock('../../../../commons/utils/DialogHelper', () => ({ showSimpleErrorDialog: vi.fn() }));

const open = (answer: string | null) =>
  renderAt(<GradingWorkspace submissionId={3} questionId={0} />, {
    state: {
      session: {
        gradings: {
          3: {
            assessment: {},
            answers: [
              {
                question: {
                  id: 1,
                  type: 'programming',
                  answer,
                  solutionTemplate: 'template',
                  prepend: 'before',
                  postpend: 'after',
                  testcases: [],
                  autogradingResults: [],
                  content: '',
                },
                student: { name: 'Bob', username: 'e1' },
                grade: { xp: 0, xpAdjustment: 0 },
              },
            ],
          },
        } as any,
      },
    },
  });

const editorValue = (store: ReturnType<typeof open>['store']) =>
  store
    .getActions()
    .findLast(a => a.type === WorkspaceActions.updateEditorValue.type) as ReturnType<
    typeof WorkspaceActions.updateEditorValue
  >;

beforeEach(() => vi.clearAllMocks());

describe('the grading workspace', () => {
  test('puts the answer of the student in the editor, with the rest of the question', () => {
    const { store } = open('their code');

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

  test.each(['template', null])('marks the answer %s as unanswered or starts from it', answer => {
    const { store } = open(answer);

    expect(editorValue(store).payload.newEditorValue).toContain('template');
    expect(showSimpleErrorDialog).toHaveBeenCalledWith({
      contents: 'Question has not been answered.',
    });
  });
});
