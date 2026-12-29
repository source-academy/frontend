import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import LLMFeedbackButton from './LLMFeedbackButton';

const mocks = vi.hoisted(() => ({
  submitLLMFeedback: vi.fn(),
  showSuccessMessage: vi.fn(),
  showWarningMessage: vi.fn(),
}));

vi.mock('../../../../commons/sagas/RequestsSaga', () => ({
  submitLLMFeedback: mocks.submitLLMFeedback,
}));

vi.mock('../../../../commons/utils/notifications/NotificationsHelper', () => ({
  showSuccessMessage: mocks.showSuccessMessage,
  showWarningMessage: mocks.showWarningMessage,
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

const tokens = { accessToken: 'access-token', refreshToken: 'refresh-token' };

describe('LLMFeedbackButton', () => {
  beforeEach(() => {
    mocks.submitLLMFeedback.mockReset();
    mocks.showSuccessMessage.mockReset();
    mocks.showWarningMessage.mockReset();
  });

  test('associates the feedback label with the textarea', () => {
    render(<LLMFeedbackButton tokens={tokens} assessmentId={1} questionId={2} />);

    fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));

    const textarea = screen.getByLabelText('Your Feedback');
    expect(textarea.tagName).toBe('TEXTAREA');
  });

  test('blocks closing while submission is pending, then closes and resets draft on success', async () => {
    const deferred = createDeferred<{ ok: boolean }>();
    mocks.submitLLMFeedback.mockReturnValue(deferred.promise);

    render(<LLMFeedbackButton tokens={tokens} assessmentId={1} questionId={2} />);

    fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
    const textarea = screen.getByLabelText('Your Feedback');
    fireEvent.change(textarea, { target: { value: 'Helpful suggestion' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Feedback' }));

    const cancelButton = screen.getByRole('button', { name: 'Cancel' });
    expect(cancelButton).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();

    fireEvent.click(cancelButton);
    fireEvent.keyDown(textarea, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await act(async () => {
      deferred.resolve({ ok: true });
      await deferred.promise;
    });

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mocks.showSuccessMessage).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
    expect(screen.getByLabelText('Your Feedback')).toHaveValue('');
  });

  test('keeps the dialog open with draft intact when submission returns non-ok', async () => {
    mocks.submitLLMFeedback.mockResolvedValue({ ok: false });

    render(<LLMFeedbackButton tokens={tokens} assessmentId={1} questionId={2} />);

    fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
    const textarea = screen.getByLabelText('Your Feedback');
    fireEvent.change(textarea, { target: { value: 'Keep this draft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Feedback' }));

    await waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText('Your Feedback')).toHaveValue('Keep this draft');
    expect(screen.getByRole('button', { name: 'Cancel' })).not.toBeDisabled();
  });

  test('keeps the dialog open with draft intact when submission rejects', async () => {
    mocks.submitLLMFeedback.mockRejectedValue(new Error('network error'));

    render(<LLMFeedbackButton tokens={tokens} assessmentId={1} questionId={2} />);

    fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
    const textarea = screen.getByLabelText('Your Feedback');
    fireEvent.change(textarea, { target: { value: 'Keep after rejection' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Feedback' }));

    await waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText('Your Feedback')).toHaveValue('Keep after rejection');
    expect(screen.getByRole('button', { name: 'Cancel' })).not.toBeDisabled();
  });
});
