import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import SessionActions from '../../../commons/application/actions/SessionActions';
import { Role } from '../../../commons/application/ApplicationTypes';
import { renderAt } from '../../../commons/utils/__fixtures__/renderAt';
import WorkspaceActions from '../../../commons/workspace/WorkspaceActions';
import GroundControlActions from '../../../features/groundControl/GroundControlActions';
import { Component as GroundControl } from './ground-control';

vi.mock('ag-grid-react', async () => ({
  AgGridReact: (await import('../../../commons/utils/__fixtures__/AgGridRows')).default,
}));
vi.mock('../../../commons/utils/notifications/NotificationsHelper', () => ({
  showSuccessMessage: vi.fn(),
  showWarningMessage: vi.fn(),
}));

const assessment = {
  id: 5,
  number: 'M1',
  title: 'Mission One',
  type: 'Missions',
  openAt: '2020-01-01T00:00:00.000Z',
  closeAt: '2021-01-01T00:00:00.000Z',
  maxTeamSize: 2,
  isPublished: false,
};

const open = async () => {
  const view = renderAt(<GroundControl />, {
    state: {
      session: {
        role: Role.Admin,
        accessToken: 'access',
        refreshToken: 'refresh',
        sourceChapter: 1,
        assessmentOverviews: [assessment as any],
        assessmentConfigurations: [{ assessmentConfigId: 3, type: 'Missions' } as any],
      },
      languageDirectory: {
        languages: [
          { id: 'source1', name: 'Source §1' },
          { id: 'source2', name: 'Source §2' },
        ] as any,
      },
    },
  });
  await screen.findByText('Mission One');
  return view;
};

/** The button that shows only the given icon. */
const icon = (name: string, scope: ParentNode = document) =>
  scope.querySelector(`[data-icon="${name}"]`)!.closest('button')!;
const press = (element: Element) => act(async () => fireEvent.click(element));
const confirm = () => press(screen.getByRole('button', { name: 'Confirm' }));

describe('ground control', () => {
  test('fetches the assessments and the course on opening, and on request', async () => {
    const { store } = await open();
    expect(store.getActions()).toContainEqual(SessionActions.fetchCourseConfig());

    await press(screen.getByRole('button', { name: /Refresh assessments/ }));

    expect(
      store.getActions().filter(a => a.type === SessionActions.fetchAssessmentOverviews.type),
    ).toHaveLength(2);
  });

  test('publishes an assessment once that is confirmed', async () => {
    const { store, container } = await open();
    await press(container.querySelector('td input[type="checkbox"]')!);
    await confirm();

    expect(store.getActions()).toContainEqual(GroundControlActions.publishAssessment(true, 5));
  });

  test('deletes an assessment once that is confirmed', async () => {
    const { store } = await open();
    await press(icon('trash'));
    await confirm();

    expect(store.getActions()).toContainEqual(GroundControlActions.deleteAssessment(5));
  });

  test.each([
    ['cross-circle', GroundControlActions.unpublishGradingAll],
    ['endorsed', GroundControlActions.publishGradingAll],
  ])('the "%s" button releases or withdraws all grading', async (name, action) => {
    const { store } = await open();
    await press(icon(name));
    await confirm();

    expect(store.getActions()).toContainEqual(action(5));
  });

  test.each([
    ['plus', 3],
    ['minus', 1],
  ])('the "%s" button sets the team size to %i', async (name, size) => {
    const { store } = await open();
    await press(icon(name));

    expect(store.getActions()).toContainEqual(
      GroundControlActions.changeTeamSizeAssessment(5, size),
    );
  });

  test('saves the configuration of an assessment', async () => {
    const { store } = await open();
    await press(icon('cog'));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable autosave' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable voting features' }));
    await press(screen.getByRole('button', { name: /Save/ }));

    expect(store.getActions()).toContainEqual(
      GroundControlActions.configureAssessment(5, true, false, true),
    );
  });

  test('saves the dates of an assessment', async () => {
    const { store, container } = await open();
    await press(icon('edit', container));
    await confirm();

    expect(store.getActions()).toContainEqual(
      GroundControlActions.changeDateAssessment(5, assessment.openAt, assessment.closeAt),
    );
  });

  test('uploads an assessment file with its category', async () => {
    const { store, container } = await open();
    await press(screen.getByRole('button', { name: /Upload assessment/ }));
    const file = new File(['<xml/>'], 'mission.xml', { type: 'text/xml' });
    await act(async () => {
      fireEvent.change(container.querySelector('input[type="file"]')!, {
        target: { files: [file] },
      });
    });
    const prompt = (await screen.findByText('mission.xml')).parentElement!;
    fireEvent.click(within(prompt).getByRole('checkbox'));
    await press(screen.getByRole('button', { name: 'Yes' }));
    await press(screen.getByRole('button', { name: /Confirm Upload/ }));

    expect(store.getActions()).toContainEqual(GroundControlActions.uploadAssessment(file, true, 3));
  });

  test('changes the default language once that is confirmed', async () => {
    const { store } = await open();
    await press(screen.getByRole('button', { name: /Source §1/ }));
    await press(screen.getByRole('menuitem', { name: 'Source §2' }));
    await confirm();

    await waitFor(() =>
      expect(store.getActions()).toContainEqual(WorkspaceActions.changeDefaultLanguage(2)),
    );
  });
});
