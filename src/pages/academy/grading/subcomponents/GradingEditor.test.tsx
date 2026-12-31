import { act, fireEvent, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import SessionActions from '../../../../commons/application/actions/SessionActions';
import { postGenerateComments, saveFinalComment } from '../../../../commons/sagas/RequestsSaga';
import { renderAt } from '../../../../commons/utils/__fixtures__/renderAt';
import { showSimpleConfirmDialog } from '../../../../commons/utils/DialogHelper';
import { showWarningMessage } from '../../../../commons/utils/notifications/NotificationsHelper';
import GradingEditor from './GradingEditor';

vi.mock('../../../../commons/sagas/RequestsSaga', () => ({
  postGenerateComments: vi.fn(),
  saveFinalComment: vi.fn(),
}));
vi.mock('../../../../commons/utils/DialogHelper', () => ({ showSimpleConfirmDialog: vi.fn() }));
vi.mock('../../../../commons/utils/notifications/NotificationsHelper', () => ({
  showSuccessMessage: vi.fn(),
  showWarningMessage: vi.fn(),
}));

const props: ComponentProps<typeof GradingEditor> = {
  prompts: [{ role: 'system', content: 'Be kind' }] as any,
  answer_id: 9,
  solution: 'return 1;',
  questionId: 2,
  submissionId: 3,
  initialXp: 100,
  xpAdjustment: 0,
  maxXp: 200,
  studentNames: ['Ada'],
  studentUsernames: ['e1'],
  is_llm: false,
  comments: 'Good',
  autoGradingStatus: 'success',
  autoGradingResults: [],
  studentAnswer: 'return 1;',
} as any;

const open = (overrides: Partial<ComponentProps<typeof GradingEditor>> = {}) =>
  renderAt(<GradingEditor {...props} {...overrides} />, {
    state: { session: { accessToken: 'a', refreshToken: 'r' } },
  });

const adjust = (value: string) =>
  fireEvent.change(screen.getByPlaceholderText('-100 to 100'), { target: { value } });
const click = (name: RegExp | string) =>
  act(async () => fireEvent.click(screen.getByRole('button', { name })));

beforeEach(() => vi.clearAllMocks());

describe('the grading editor', () => {
  test('shows the student, the marking scheme and the XP', () => {
    open({ graderName: 'Grace', gradedAt: '2030-01-01T00:00:00Z' });

    expect(screen.getByText('Ada (e1)')).toBeInTheDocument();
    expect(screen.getByText('return 1;')).toBeInTheDocument();
    expect(screen.getByText('100 / 200', { selector: '.final-xp div' })).toBeInTheDocument();
    expect(screen.getByText('Grace')).toBeInTheDocument();
  });

  test.each([
    ['Save Changes', SessionActions.submitGrading],
    ['Save and Continue', SessionActions.submitGradingAndContinue],
  ])('"%s" saves the adjustment and the comment', async (button, action) => {
    const { store } = open();
    adjust('50');
    fireEvent.change(screen.getByRole('textbox', { name: '' }), { target: { value: 'Great' } });
    await click(new RegExp(button));

    expect(saveFinalComment).toHaveBeenCalledWith(expect.anything(), 9, 'Great');
    expect(store.getActions()).toContainEqual(action(3, 2, 50, 'Great'));
  });

  test('refuses XP above the maximum', async () => {
    const { store } = open();
    adjust('150');
    await click(/Save Changes/);

    expect(showWarningMessage).toHaveBeenCalledWith('XP 250 is out of bounds. Maximum xp is 200.');
    expect(store.getActions()).toEqual([]);
  });

  test.each([
    [true, 'Good', '0'],
    [false, 'Great', '50'],
  ])('when discarding is confirmed: %s, shows "%s"', async (confirmed, comment, xp) => {
    vi.spyOn(window, 'confirm').mockReturnValue(confirmed);
    open();
    adjust('50');
    fireEvent.change(screen.getByDisplayValue('Good'), { target: { value: 'Great' } });
    await click(/Discard Changes/);

    expect(screen.getByDisplayValue(comment)).toBeInTheDocument();
    expect(screen.getByPlaceholderText('-100 to 100')).toHaveValue(xp);
  });

  test.each([
    [true, 1],
    [false, 0],
  ])('when reautograding is confirmed: %s, asks %i times', async (confirmed, times) => {
    vi.mocked(showSimpleConfirmDialog).mockResolvedValue(confirmed);
    const { store, container } = open();
    await act(async () => {
      fireEvent.click(container.querySelector('[data-icon="refresh"]')!.closest('button')!);
    });

    expect(store.getActions()).toEqual(Array(times).fill(SessionActions.reautogradeAnswer(3, 2)));
  });

  test('offers generated comments for an answer graded with a language model', async () => {
    vi.mocked(postGenerateComments).mockResolvedValue({ comments: ['Well structured'] });
    open({ is_llm: true, comments: '' });
    await click('Generate Comments');
    fireEvent.click(screen.getByText('Well structured'));

    expect(screen.getByDisplayValue('Well structured')).toBeInTheDocument();
    await click('View Prompt');
    expect(screen.getByText('Be kind')).toBeInTheDocument();
  });
});
