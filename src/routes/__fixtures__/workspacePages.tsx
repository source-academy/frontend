/** The pages that have a workspace, on screen over the application of `executionApp`. */
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { mockAssessmentQuestions, mockLibrary } from 'src/commons/mocks/AssessmentMocks';
import type { setUp } from 'src/commons/sagas/__fixtures__/executionApp';

type App = Awaited<ReturnType<typeof setUp>>;

const programming = (app: App) => ({
  ...mockAssessmentQuestions.find(question => question.type === 'programming')!,
  library: { ...mockLibrary, language: app.languageId, evaluator: app.evaluatorId },
  graderLibrary: { ...mockLibrary, chapter: -1 },
  prepend: '',
  postpend: '',
  testcases: [],
  testcasesPrivate: [],
  autogradingResults: [],
  editorValue: 'program',
  answer: 'program',
});

const pages = {
  Playground: async (_: App) => {
    const { default: Playground } = await import('src/features/playground/Playground');
    return <Playground />;
  },
  assessment: async (app: App) => {
    const [{ default: AssessmentWorkspace }, { default: SessionActions }] = await Promise.all([
      import('src/features/assessments/workspace/AssessmentWorkspace'),
      import('src/commons/application/actions/SessionActions'),
    ]);
    app.store.dispatch(
      SessionActions.updateAssessment({
        id: 3,
        type: 'Missions',
        title: 'Mission',
        longSummary: '',
        questions: [programming(app)],
      } as any),
    );
    return (
      <AssessmentWorkspace
        assessmentId={3}
        questionId={0}
        needsPassword={false}
        notAttempted={false}
        canSave
        fromContestLeaderboard={false}
        assessmentConfiguration={{ type: 'Missions' } as any}
      />
    );
  },
  grading: async (app: App) => {
    const [{ default: GradingWorkspace }, { default: SessionActions }, { mockGradingQuery }] =
      await Promise.all([
        import('src/features/grading/workspace/GradingWorkspace'),
        import('src/commons/application/actions/SessionActions'),
        import('src/commons/mocks/GradingMocks'),
      ]);
    app.store.dispatch(SessionActions.setTokens({ accessToken: 'a', refreshToken: 'r' }));
    app.store.dispatch(SessionActions.setCourseRegistration({ courseId: 7 }));
    mockGradingQuery.answers = [
      {
        question: { ...programming(app), solution: null },
        student: { name: 'Bob', username: 'e1' },
        grade: { xp: 0, xpAdjustment: 0 },
      } as any,
    ];
    return <GradingWorkspace submissionId={3} questionId={0} />;
  },
  editing: async (app: App) => {
    const [{ default: EditingWorkspace }, { storeLocalAssessment }] = await Promise.all([
      import('src/features/assessments/editing/EditingWorkspace'),
      import('src/features/assessments/editing/XMLParserHelper'),
    ]);
    storeLocalAssessment({
      id: -1,
      type: 'Missions',
      title: 'Mission',
      longSummary: '',
      globalDeployment: mockLibrary,
      graderDeployment: mockLibrary,
      questions: [programming(app)],
    } as any);
    return (
      <EditingWorkspace
        assessmentId={-1}
        questionId={0}
        assessmentOverview={{ id: -1, maxXp: 0 } as any}
        updateAssessmentOverview={() => {}}
        notAttempted
        closeDate=""
      />
    );
  },
};

export type PageName = keyof typeof pages;
export const pageNames = Object.keys(pages) as PageName[];

export async function renderPage(app: App, page: PageName) {
  const [{ WorkspaceSettingsContext, EditorBinding }, { queryClient }] = await Promise.all([
    import('src/commons/WorkspaceSettingsContext'),
    import('src/queryClient'),
  ]);
  const element = await pages[page](app);
  const router = createMemoryRouter([
    {
      path: '*',
      element: (
        <Provider store={app.store}>
          <QueryClientProvider client={queryClient}>
            <WorkspaceSettingsContext.Provider
              value={[{ editorBinding: EditorBinding.NONE }, () => {}]}
            >
              {element}
            </WorkspaceSettingsContext.Provider>
          </QueryClientProvider>
        </Provider>
      ),
    },
  ]);
  return render(<RouterProvider router={router} />);
}
