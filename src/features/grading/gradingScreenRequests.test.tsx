import { act, fireEvent, renderHook, screen } from '@testing-library/react';
import { initializeAgGridModules } from 'src/bootstrap/agGrid';
import {
  answer,
  resetBackend,
  sent,
  sentRequests,
  settle,
  successes,
  warnings,
} from 'src/commons/sagas/__fixtures__/fakeBackend';
import {
  backendWrapper,
  renderWithBackend,
} from 'src/commons/sagas/__fixtures__/renderWithBackend';
import { captureDownloads } from 'src/commons/utils/__fixtures__/downloads';
import { queryClient } from 'src/queryClient';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { GradingOverviewsParams } from './GradingTypes';
import { useGradingMutations } from './hooks/useGradingMutations';
import { useGradingOverviewsQuery } from './hooks/useGradingOverviewsQuery';
import Grading from './overview/Grading';
import { gradingQueries } from './queries';
import GradingEditor from './workspace/GradingEditor';

vi.mock('src/commons/utils/Constants', async importOriginal => {
  const { withBackend } = await import('src/commons/sagas/__fixtures__/backendConstants');
  return withBackend(await importOriginal());
});

initializeAgGridModules();
beforeEach(() => resetBackend());

const click = async (element: Element) => {
  fireEvent.click(element);
  await act(settle);
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });

const params: GradingOverviewsParams = {
  group: true,
  publishedFilter: {},
  pageParams: { offset: 0, pageSize: 10 },
  filterParams: { title: 'Runes' },
  sortedBy: { sortBy: '', sortDirection: '' },
};
const LIST =
  'GET courses/1/admin/grading?offset=0&pageSize=10&title=Runes&sortBy=&sortDirection=&group=true';
const submissions = {
  count: 1,
  data: [
    {
      id: 5,
      status: 'submitted',
      isGradingPublished: false,
      gradedCount: 0,
      assessment: { id: 2, title: 'Runes', type: 'Missions', questionCount: 1 },
      student: { id: 9, name: 'Ada', username: 'e1', groupName: '1A' },
    },
  ],
};

describe('the grading table', () => {
  const open = async () => {
    answer(LIST, { json: submissions });
    const view = renderHook(
      () => ({ query: useGradingOverviewsQuery(params, true), actions: useGradingMutations() }),
      { wrapper: backendWrapper() },
    );
    await act(settle);
    return view;
  };

  test('is fetched with its parameters', async () => {
    const { result } = await open();

    expect(sentRequests()).toEqual([{ request: LIST, token: 'access' }]);
    expect(result.current.query.overviews?.data).toMatchObject([
      { submissionId: 5, assessmentName: 'Runes', studentName: 'Ada' },
    ]);
  });

  test('names every member of a team submission', async () => {
    const [{ student, ...submission }] = submissions.data;
    const team = { team_members: [student, { name: 'Alan', username: 'e2' }] };
    answer(LIST, { json: { count: 1, data: [{ ...submission, team }] } });
    const { result } = renderHook(() => useGradingOverviewsQuery(params, true), {
      wrapper: backendWrapper(),
    });
    await act(settle);

    expect(result.current.overviews?.data).toMatchObject([
      { studentId: -1, studentNames: ['Ada', 'Alan'], studentUsernames: ['e1', 'e2'] },
    ]);
  });

  test.each([
    ['reautograde', 'autograde'],
    ['unsubmit', 'unsubmit'],
    ['publish', 'publish_grades'],
    ['unpublish', 'unpublish_grades'],
  ] as const)('%s is sent, and the list fetched again', async (name, path) => {
    const { result } = await open();
    await act(async () => {
      result.current.actions[name](5);
      await settle();
    });

    expect(sent()).toEqual([LIST, `POST courses/1/admin/grading/5/${path}`, LIST]);
    expect(successes()).toHaveLength(1);
  });

  test('a row action that the backend refuses is reported', async () => {
    answer('POST courses/1/admin/grading/5/unsubmit', { status: 400, text: 'No' });
    const { result } = await open();
    await act(async () => {
      result.current.actions.unsubmit(5);
      await settle();
    });

    expect(sent()).toEqual([LIST, 'POST courses/1/admin/grading/5/unsubmit']);
    expect(successes()).toEqual([]);
    expect(warnings()).toEqual([
      'Error while communicating with backend: 400 ',
      "Couldn't reach our servers. Are you online?",
    ]);
  });

  test.each(['unsubmit', 'publish', 'unpublish'] as const)(
    '%s in conflict is reported with what the backend says',
    async name => {
      const path = {
        unsubmit: 'unsubmit',
        publish: 'publish_grades',
        unpublish: 'unpublish_grades',
      };
      answer(`POST courses/1/admin/grading/5/${path[name]}`, { status: 409, text: 'Taken' });
      const { result } = await open();
      await act(async () => {
        result.current.actions[name](5);
        await settle();
      });

      expect(warnings()).toEqual(['Taken']);
    },
  );

  test('a refused reautograde is reported', async () => {
    answer('POST courses/1/admin/grading/5/autograde', { status: 400 });
    const { result } = await open();
    await act(async () => {
      result.current.actions.reautograde(5);
      await settle();
    });

    expect(warnings()).toEqual([
      'Error while communicating with backend: 400 ',
      'Failed to queue autograde job.',
    ]);
  });

  test('that cannot be fetched is reported', async () => {
    answer(LIST, { status: 500 });
    const { result } = renderHook(() => useGradingOverviewsQuery(params, true), {
      wrapper: backendWrapper(),
    });
    await act(settle);

    expect(result.current.isError).toBe(true);
    expect(warnings()).toEqual(['Error while communicating with backend: 500 ']);
  });
});

test('an export that the backend refuses saves nothing, and is reported', async () => {
  const downloads = captureDownloads();
  const ALL = 'GET courses/1/admin/grading/all_submissions';
  answer(
    'GET courses/1/admin/grading?offset=0&pageSize=10&status=submitted&isManuallyGraded=true&isGradingPublished=false&sortBy=&sortDirection=&group=false',
    { json: submissions },
  );
  answer(ALL, { status: 500 });
  renderWithBackend(<Grading />, '/courses/1/grading', '/courses/:courseId/grading');
  await act(settle);
  await click(button('Export to CSV'));

  expect(sent().at(-1)).toBe(ALL);
  // This export does not click its link, so only what it makes shows
  expect(await downloads.contents()).toEqual([]);
  expect(warnings()).toEqual(['Error while communicating with backend: 500 ']);
});

test('exporting the gradings saves all submissions', async () => {
  const downloads = captureDownloads();
  const ALL = 'GET courses/1/admin/grading/all_submissions';
  answer(
    'GET courses/1/admin/grading?offset=0&pageSize=10&status=submitted&isManuallyGraded=true&isGradingPublished=false&sortBy=&sortDirection=&group=false',
    { json: submissions },
  );
  answer(ALL, { json: submissions });
  renderWithBackend(<Grading />, '/courses/1/grading', '/courses/:courseId/grading');
  await act(settle);
  await click(button('Export to CSV'));

  expect(sent().at(-1)).toBe(ALL);
  const [csv] = await downloads.contents();
  expect(csv).toContain('"Runes","Ada","e1","1A"');
});

describe('the comments on an answer', () => {
  const open = () =>
    renderWithBackend(
      <GradingEditor
        prompts={[{ role: 'system', content: 'Be kind' }] as any}
        answer_id={9}
        solution="return 1;"
        questionId={2}
        submissionId={3}
        nextPath="/courses/1/grading/3/1"
        initialXp={100}
        xpAdjustment={0}
        maxXp={200}
        studentNames={['Ada']}
        studentUsernames={['e1']}
        is_llm
        comments=""
        studentAnswer="return 1;"
      />,
    );

  test('are generated by the backend', async () => {
    answer('POST courses/1/admin/generate-comments/9', { json: { comments: ['Well done'] } });
    open();
    await click(button('Generate Comments'));

    expect(sentRequests()).toEqual([
      { request: 'POST courses/1/admin/generate-comments/9', token: 'access' },
    ]);
    expect(screen.getByText('Well done')).toBeInTheDocument();
  });

  test('that cannot be generated are reported', async () => {
    answer('POST courses/1/admin/generate-comments/9', { status: 500 });
    open();
    await click(button('Generate Comments'));

    expect(warnings()).toHaveLength(1);
    expect(screen.getByText('No Comments Generated')).toBeInTheDocument();
  });

  test('that cannot be kept are reported, and the grade is still saved', async () => {
    answer('POST courses/1/admin/save-final-comment/9', { status: 500 });
    open();
    fireEvent.change(screen.getByRole('textbox', { name: '' }), { target: { value: 'Great' } });
    await click(button(/Save Changes/));

    expect(warnings()).toHaveLength(1);
    expect(sent()).toContain('POST courses/1/admin/grading/3/2');
  });

  test('are kept as the final comment when saved', async () => {
    answer('POST courses/1/admin/save-final-comment/9', { text: 'OK' });
    open();
    fireEvent.change(screen.getByRole('textbox', { name: '' }), { target: { value: 'Great' } });
    await click(button(/Save Changes/));

    expect(warnings()).toEqual([]);
    expect(sentRequests()).toContainEqual({
      request: 'POST courses/1/admin/save-final-comment/9',
      token: 'access',
      body: { comment: 'Great' },
    });
    expect(sentRequests()).toContainEqual({
      request: 'POST courses/1/admin/grading/3/2',
      token: 'access',
      body: { grading: { xpAdjustment: 0, comments: 'Great' } },
    });
  });
});

test('the grading of a submission is read from what the backend may leave out', async () => {
  const library = { chapter: 1, external: { name: 'NONE' }, globals: {} };
  answer('GET courses/1/admin/grading/12', {
    json: {
      enable_llm_grading: false,
      assessment: { id: 1 },
      answers: [
        {
          id: 3,
          student: { id: 2 },
          question: { id: 4, type: 'programming', library, maxXp: 10 },
          grade: { xp: 5, xpAdjustment: 1, comments: 'ok', grader: null },
          ai_comments: { response: 'a|||b' },
        },
        {
          id: 5,
          student: { id: 2 },
          question: { id: 6, type: 'voting', library, maxXp: 10, answer: [] },
          grade: { xp: 0, xpAdjustment: 0, comments: null, grader: null },
        },
      ],
    },
  });
  const { answers } = await queryClient.fetchQuery(gradingQueries.submission(1, 12));

  expect(answers[0].question).toMatchObject({ id: 4, prepend: '', postpend: '', testcases: [] });
  expect(answers[0].grade).toEqual({ xp: 5, xpAdjustment: 1, comments: 'ok' });
  expect(answers[0].ai_comments).toEqual(['a', 'b']);
  expect(answers[1].question.answer).toEqual([]);
});
