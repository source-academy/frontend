import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { NetworkError } from 'src/commons/api/errors';
import { Role } from 'src/commons/application/ApplicationTypes';
import { renderAt } from 'src/commons/utils/__fixtures__/renderAt';
import { showSimpleConfirmDialog } from 'src/commons/utils/DialogHelper';
import { showWarningMessage } from 'src/commons/utils/notifications/NotificationsHelper';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { generateComments, saveFinalComment } from '../api';
import { reautogradeAnswer, saveGrade } from '../gradingApi';
import GradingEditor from './GradingEditor';

vi.mock('../api', () => ({
  generateComments: vi.fn(async () => ({ comments: [] })),
  saveFinalComment: vi.fn(async () => true),
}));
vi.mock('../gradingApi', () => ({
  saveGrade: vi.fn(async () => {}),
  reautogradeAnswer: vi.fn(async () => new Response()),
}));
vi.mock('src/commons/utils/DialogHelper', () => ({ showSimpleConfirmDialog: vi.fn() }));
vi.mock('src/commons/utils/notifications/NotificationsHelper', () => ({
  showSuccessMessage: vi.fn(),
  showWarningMessage: vi.fn(),
}));

const props: ComponentProps<typeof GradingEditor> = {
  prompts: [{ role: 'system', content: 'Be kind' }] as any,
  answer_id: 9,
  solution: 'return 1;',
  questionId: 2,
  submissionId: 3,
  nextPath: '/next',
  initialXp: 100,
  xpAdjustment: 0,
  maxXp: 200,
  studentNames: ['Ada'],
  studentUsernames: ['e1'],
  is_llm: false,
  comments: 'Good',
  studentAnswer: 'return 1;',
} as any;

const open = (overrides: Partial<ComponentProps<typeof GradingEditor>> = {}) =>
  renderAt(<GradingEditor {...props} {...overrides} />, {
    state: { session: { accessToken: 'a', refreshToken: 'r', courseId: 1, role: Role.Staff } },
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
    ['Save Changes', '/'],
    ['Save and Continue', '/next'],
  ])('"%s" saves the adjustment and the comment, and leads to %s', async (button, path) => {
    const { pathname } = open();
    adjust('50');
    fireEvent.change(screen.getByRole('textbox', { name: '' }), { target: { value: 'Great' } });
    await click(new RegExp(button));

    expect(saveFinalComment).toHaveBeenCalledWith(9, 'Great');
    const grade = { questionId: 2, xpAdjustment: 50, comments: 'Great' };
    expect(saveGrade).toHaveBeenCalledExactlyOnceWith(3, grade, 1);
    await waitFor(() => expect(pathname()).toBe(path));
  });

  test('"Save and Continue" stays with a grade that could not be saved', async () => {
    vi.mocked(saveGrade).mockRejectedValueOnce(new NetworkError());
    const { pathname } = open();
    adjust('50');
    await click(/Save and Continue/);

    await waitFor(() => expect(showWarningMessage).toHaveBeenCalled());
    expect(pathname()).toBe('/');
    expect(screen.getByPlaceholderText('-100 to 100')).toHaveValue('50');
  });

  test('refuses XP above the maximum', async () => {
    open();
    adjust('150');
    await click(/Save Changes/);

    expect(showWarningMessage).toHaveBeenCalledWith('XP 250 is out of bounds. Maximum xp is 200.');
    expect(saveGrade).not.toHaveBeenCalled();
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
    const { container } = open();
    await act(async () => {
      fireEvent.click(container.querySelector('[data-icon="refresh"]')!.closest('button')!);
    });

    expect(vi.mocked(reautogradeAnswer).mock.calls).toEqual(Array(times).fill([3, 2]));
  });

  test('offers generated comments for an answer graded with a language model', async () => {
    vi.mocked(generateComments).mockResolvedValue({ comments: ['Well structured'] });
    open({ is_llm: true, comments: '' });
    await click('Generate Comments');
    fireEvent.click(screen.getByText('Well structured'));

    expect(screen.getByDisplayValue('Well structured')).toBeInTheDocument();
    await click('View Prompt');
    expect(screen.getByText('Be kind')).toBeInTheDocument();
  });
});
