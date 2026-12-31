import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { achievementTemplate } from '../../../commons/achievement/control/achievementEditor/AchievementTemplate';
import { goalDefinitionTemplate } from '../../../commons/achievement/control/goalEditor/GoalTemplate';
import { createStore } from '../../../commons/application/store';
import { showSimpleConfirmDialog } from '../../../commons/utils/DialogHelper';
import AchievementActions from '../../../features/achievement/AchievementActions';
import {
  type AchievementItem,
  type GoalDefinition,
  GoalType,
} from '../../../features/achievement/AchievementTypes';
import { Component as AchievementControl } from './AchievementControl';

vi.mock('../../../commons/navigation/NavigationPrompt', async () => ({
  default: (await import('src/commons/utils/__fixtures__/EmptyComponent')).default,
}));
vi.mock(
  '../../../commons/achievement/control/AchievementPreview',
  () => import('./__fixtures__/AchievementPreviewFixture'),
);
vi.mock('../../../commons/utils/DialogHelper', () => ({ showSimpleConfirmDialog: vi.fn() }));
vi.mock('../../../commons/utils/notifications/NotificationsHelper', () => ({
  showSuccessMessage: vi.fn(),
  showWarningMessage: vi.fn(),
}));

const achievement: AchievementItem = { ...achievementTemplate, uuid: 'a', title: 'First steps' };
const goal: GoalDefinition = { ...goalDefinitionTemplate, uuid: 'g', text: 'Run a program' };

function setup() {
  const store = createStore();
  const dispatch = vi.spyOn(store, 'dispatch');
  render(
    <Provider store={store}>
      <AchievementControl />
    </Provider>,
  );
  act(() => {
    store.dispatch(AchievementActions.saveAchievements([achievement]));
    store.dispatch(
      AchievementActions.saveGoals([{ ...goal, count: 0, targetCount: 1, completed: false }]),
    );
  });
  const published = <T,>(type: string) => {
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    const action = dispatch.mock.calls.map(call => call[0] as any).findLast(a => a.type === type);
    return action.payload as T;
  };
  return {
    dispatch,
    publishedAchievements: () =>
      published<AchievementItem[]>(AchievementActions.bulkUpdateAchievements.type),
    publishedGoals: () => published<GoalDefinition[]>(AchievementActions.bulkUpdateGoals.type),
  };
}

/** The card that shows the given title or goal text. */
const card = (text: string) => screen.getByText(text).closest('li')!;

// Blueprint draws these buttons with an icon only
const iconButton = (within_: HTMLElement, icon: string) =>
  within_.querySelector(`[data-icon="${icon}"]`)!.closest('button')!;

const type = (field: HTMLElement, value: string) => {
  fireEvent.focus(field);
  fireEvent.change(field.querySelector('input, textarea')!, { target: { value } });
};

const editableText = (scope: HTMLElement, text: string) =>
  within(scope).getByText(text).closest<HTMLElement>('.bp6-editable-text')!;

beforeEach(() => {
  vi.mocked(showSimpleConfirmDialog).mockResolvedValue(true);
});

describe('editing an achievement', () => {
  test('publishes a saved title and XP', () => {
    const { publishedAchievements } = setup();
    const first = card('First steps');
    fireEvent.change(within(first).getByPlaceholderText('XP'), { target: { value: '50' } });
    type(editableText(first, 'First steps'), 'Giant leaps');
    fireEvent.click(iconButton(first, 'floppy-disk'));

    expect(publishedAchievements()).toEqual([
      expect.objectContaining({ uuid: 'a', title: 'Giant leaps', xp: 50 }),
    ]);
  });

  test('keeps the old values when the changes are discarded', () => {
    setup();
    const first = card('First steps');
    type(editableText(first, 'First steps'), 'Giant leaps');
    fireEvent.click(iconButton(first, 'cross'));

    expect(screen.getByText('First steps')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
  });

  test('publishes the texts of its view', () => {
    const { publishedAchievements } = setup();
    fireEvent.click(iconButton(card('First steps'), 'widget-header'));
    const dialog = screen.getByRole('dialog');
    type(editableText(dialog, 'Enter description here'), 'Walk');
    type(editableText(dialog, 'Enter completion text here'), 'Walked');
    type(editableText(dialog, achievement.view.coverImage), 'cover.png');
    fireEvent.click(iconButton(card('First steps'), 'floppy-disk'));

    expect(publishedAchievements()[0].view).toEqual({
      coverImage: 'cover.png',
      description: 'Walk',
      completionText: 'Walked',
    });
  });

  test('publishes its settings', () => {
    const { publishedAchievements } = setup();
    fireEvent.click(iconButton(card('First steps'), 'wrench'));
    const dialog = screen.getByRole('dialog');
    type(editableText(dialog, achievement.cardBackground), 'card.png');
    fireEvent.click(within(dialog).getByRole('checkbox'));
    const goals = within(dialog).getAllByPlaceholderText('Search...').at(-1)!;
    fireEvent.focus(goals);
    fireEvent.change(goals, { target: { value: 'Run' } });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Run a program' }));
    fireEvent.click(iconButton(card('First steps'), 'floppy-disk'));

    expect(publishedAchievements()[0]).toMatchObject({
      cardBackground: 'card.png',
      isVariableXp: true,
      goalUuids: ['g'],
    });
  });

  test('adds one new achievement at a time', () => {
    const { publishedAchievements } = setup();
    const create = screen.getByRole('button', { name: 'Create Achievement' });
    fireEvent.click(create);
    expect(create).toBeDisabled();

    const added = card(achievementTemplate.title);
    type(editableText(added, achievementTemplate.title), 'Second');
    fireEvent.click(iconButton(added, 'floppy-disk'));

    expect(create).toBeEnabled();
    expect(publishedAchievements().map(item => item.title)).toContain('Second');
  });

  test.each([
    [true, 1],
    [false, 0],
  ])('when deletion is confirmed: %s, removes %i', async (confirmed, removals) => {
    vi.mocked(showSimpleConfirmDialog).mockResolvedValue(confirmed);
    const { dispatch } = setup();
    await act(async () => {
      fireEvent.click(iconButton(card('First steps'), 'trash'));
    });
    const publish = screen.queryByRole('button', { name: 'Publish' });
    if (publish) {
      fireEvent.click(publish);
    }

    expect(
      dispatch.mock.calls.filter(
        ([a]: any) => a.type === AchievementActions.removeAchievement.type,
      ),
    ).toHaveLength(removals);
  });
});

describe('editing a goal', () => {
  const changeType = (from: GoalType, to: GoalType) => {
    fireEvent.click(within(card('Run a program')).getByRole('button', { name: from }));
    fireEvent.click(screen.getByRole('menuitem', { name: to }));
  };
  const save = () => fireEvent.click(iconButton(card('Run a program'), 'floppy-disk'));
  const number = (placeholder: string, value: string) =>
    fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });

  test('publishes the target of a manual goal', () => {
    const { publishedGoals } = setup();
    number('Enter target count here', '3');
    save();

    expect(publishedGoals()[0].meta).toEqual({ type: GoalType.MANUAL, targetCount: 3 });
  });

  test('publishes the fields of an assessment goal', () => {
    const { publishedGoals } = setup();
    changeType(GoalType.MANUAL, GoalType.ASSESSMENT);
    number('Enter assessment number here', '12');
    number('Enter required completion percentage here', '50');
    save();

    expect(publishedGoals()[0].meta).toEqual({
      type: GoalType.ASSESSMENT,
      assessmentNumber: 12,
      requiredCompletionFrac: 0.5,
    });
  });

  test('joins, edits and deletes the conditions of a binary goal', () => {
    const { publishedGoals } = setup();
    changeType(GoalType.MANUAL, GoalType.BINARY);
    const goalCard = card('Run a program');
    fireEvent.click(within(goalCard).getByRole('button', { name: 'Add Condition' }));
    type(editableText(goalCard, 'false'), 'true');
    fireEvent.click(within(goalCard).getByRole('button', { name: 'AND' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'OR' }));
    number('Enter target count here', '2');
    save();
    expect(publishedGoals()[0].meta).toMatchObject({
      targetCount: 2,
      condition: { type: 'OR', operands: [true, { event: '', restriction: '' }] },
    });

    fireEvent.click(iconButton(card('Run a program'), 'trash'));
  });

  test('keeps the other condition when one is deleted', () => {
    const { publishedGoals } = setup();
    changeType(GoalType.MANUAL, GoalType.BINARY);
    const goalCard = card('Run a program');
    fireEvent.click(within(goalCard).getByRole('button', { name: 'Add Condition' }));
    // The first trash button deletes the goal, the next ones its conditions
    fireEvent.click(goalCard.querySelectorAll('[data-icon="trash"]')[0].closest('button')!);
    save();

    expect(publishedGoals()[0].meta).toMatchObject({ condition: { event: '', restriction: '' } });
  });

  test('publishes the text and the events of an event goal', () => {
    const { publishedGoals } = setup();
    changeType(GoalType.MANUAL, GoalType.EVENT);
    fireEvent.click(screen.getByRole('button', { name: 'Run Code' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Error' }));
    number('Enter target count here', '4');
    type(editableText(card('Run a program'), 'Run a program'), 'Break a program');
    fireEvent.click(iconButton(card('Break a program'), 'floppy-disk'));

    expect(publishedGoals()[0]).toMatchObject({
      text: 'Break a program',
      meta: { eventNames: ['Error'], targetCount: 4 },
    });
  });

  test('adds a goal from the template', () => {
    const { publishedGoals } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Create Goal' }));
    const added = card(goalDefinitionTemplate.text);
    type(editableText(added, goalDefinitionTemplate.text), 'New goal');
    fireEvent.click(iconButton(added, 'floppy-disk'));

    expect(publishedGoals().map(item => item.text)).toContain('New goal');
  });
});
