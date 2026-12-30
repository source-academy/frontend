import { act, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { mockInitialStore } from 'src/commons/mocks/StoreMocks';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import LLMStatsDialog from './LLMStatsDialog';

const mocks = vi.hoisted(() => ({
  getLLMAssessmentStats: vi.fn(),
  getLLMFeedback: vi.fn(),
  getLLMQuestionStats: vi.fn(),
}));

vi.mock('src/commons/sagas/RequestsSaga', async importOriginal => ({
  ...(await importOriginal<typeof import('src/commons/sagas/RequestsSaga')>()),
  getLLMAssessmentStats: mocks.getLLMAssessmentStats,
  getLLMFeedback: mocks.getLLMFeedback,
  getLLMQuestionStats: mocks.getLLMQuestionStats,
}));

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function renderDialog(overrides: Partial<React.ComponentProps<typeof LLMStatsDialog>> = {}) {
  const store = mockInitialStore({ session: { accessToken: 'access', refreshToken: 'refresh' } });
  return render(
    <Provider store={store}>
      <LLMStatsDialog
        isOpen
        onClose={() => {}}
        assessmentId={1}
        assessmentTitle="Mission"
        {...overrides}
      />
    </Provider>,
  );
}

describe('LLMStatsDialog', () => {
  beforeEach(() => {
    mocks.getLLMAssessmentStats.mockReset().mockResolvedValue({
      total_uses: 3,
      unique_submissions: 2,
      unique_users: 1,
      questions: [],
    });
    mocks.getLLMFeedback.mockReset().mockResolvedValue([]);
    mocks.getLLMQuestionStats.mockReset().mockResolvedValue({
      total_uses: 1,
      unique_submissions: 1,
      unique_users: 1,
    });
  });

  test('fetches assessment statistics and feedback once while open', async () => {
    renderDialog();

    await screen.findByText('Total Uses');
    // Give a refetch loop time to show up
    await new Promise(resolve => setTimeout(resolve, 100));

    expect(mocks.getLLMAssessmentStats).toHaveBeenCalledTimes(1);
    expect(mocks.getLLMFeedback).toHaveBeenCalledTimes(1);
  });

  test('ignores obsolete question responses after switching to another task', async () => {
    mocks.getLLMAssessmentStats.mockResolvedValue({
      total_uses: 5,
      unique_submissions: 4,
      unique_users: 2,
      questions: [
        {
          question_id: 101,
          display_order: 1,
          total_uses: 2,
          unique_submissions: 2,
          unique_users: 1,
        },
        {
          question_id: 202,
          display_order: 2,
          total_uses: 3,
          unique_submissions: 2,
          unique_users: 2,
        },
      ],
    });

    const task1Stats = createDeferred<any>();
    const task1Feedback = createDeferred<any>();
    const task2Stats = createDeferred<any>();
    const task2Feedback = createDeferred<any>();

    mocks.getLLMQuestionStats
      .mockReturnValueOnce(task1Stats.promise)
      .mockReturnValueOnce(task2Stats.promise);
    mocks.getLLMFeedback
      .mockResolvedValueOnce([]) // assessment-level
      .mockReturnValueOnce(task1Feedback.promise)
      .mockReturnValueOnce(task2Feedback.promise);

    renderDialog();

    const task1Card = await screen.findByText('Task 1');
    fireEvent.click(task1Card);
    await screen.findByText('Back to assessment');

    // Go back while Task 1 is still loading, then open Task 2
    fireEvent.click(screen.getByText('Back to assessment'));
    const task2Card = await screen.findByText('Task 2');
    fireEvent.click(task2Card);

    // Task 2 finishes first
    await act(async () => {
      task2Stats.resolve({ total_uses: 33, unique_submissions: 22, unique_users: 11 });
      task2Feedback.resolve([
        {
          id: 2,
          rating: 5,
          body: 'Task 2 feedback body',
          user_name: 'Grader B',
          question_id: 202,
          inserted_at: '2026-01-01T00:00:00Z',
        },
      ]);
    });

    await screen.findByText('Task 2 feedback body');
    expect(screen.getByText('33')).toBeInTheDocument();

    // Task 1's obsolete request resolves late and must NOT overwrite Task 2
    await act(async () => {
      task1Stats.resolve({ total_uses: 99, unique_submissions: 88, unique_users: 77 });
      task1Feedback.resolve([
        {
          id: 1,
          rating: 1,
          body: 'Stale Task 1 feedback',
          user_name: 'Grader A',
          question_id: 101,
          inserted_at: '2026-01-01T00:00:00Z',
        },
      ]);
    });

    expect(screen.getByText('Task 2 feedback body')).toBeInTheDocument();
    expect(screen.getByText('33')).toBeInTheDocument();
    expect(screen.queryByText('Stale Task 1 feedback')).not.toBeInTheDocument();
    expect(screen.queryByText('99')).not.toBeInTheDocument();
  });

  test('stops loading and shows error state when requests reject', async () => {
    mocks.getLLMAssessmentStats.mockRejectedValue(new SyntaxError('Unexpected end of JSON'));
    mocks.getLLMFeedback.mockRejectedValue(new SyntaxError('Unexpected end of JSON'));

    renderDialog();

    expect(await screen.findByText('Failed to load statistics')).toBeInTheDocument();
  });

  test('shows assessment stats and fallback totals even when feedback fetch fails', async () => {
    mocks.getLLMFeedback.mockResolvedValue(null);

    renderDialog({
      llmTotalCost: 1.25,
      llmTotalInputTokens: 1200,
      llmTotalOutputTokens: 345,
      llmTotalCachedTokens: 600,
    });

    expect(await screen.findByText('Total Uses')).toBeInTheDocument();
    expect(screen.getByText('$1.2500')).toBeInTheDocument();
    expect(screen.getByText('1,200')).toBeInTheDocument();
    expect(screen.getByText('Failed to load feedback for this assessment.')).toBeInTheDocument();
  });

  test('displays a fallback author label when feedback comes from a deleted user', async () => {
    mocks.getLLMFeedback.mockResolvedValue([
      {
        id: 7,
        rating: 4,
        body: 'Helpful suggestions',
        user_name: null,
        question_id: null,
        inserted_at: '2026-01-01T00:00:00Z',
      },
    ]);

    renderDialog();

    expect(await screen.findByText('Helpful suggestions')).toBeInTheDocument();
    expect(screen.getByText('Deleted user')).toBeInTheDocument();
  });
});
