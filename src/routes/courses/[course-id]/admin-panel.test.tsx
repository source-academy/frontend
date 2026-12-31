import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import SessionActions from '../../../commons/application/actions/SessionActions';
import { Role } from '../../../commons/application/ApplicationTypes';
import { renderAt } from '../../../commons/utils/__fixtures__/renderAt';
import { Component as AdminPanel } from './admin-panel';

vi.mock('ag-grid-react', async () => ({
  AgGridReact: (await import('../../../commons/utils/__fixtures__/AgGridRows')).default,
}));

const config = { assessmentConfigId: 1, type: 'Missions' } as any;

const open = () =>
  renderAt(<AdminPanel />, {
    state: {
      session: {
        role: Role.Admin,
        courseId: 7,
        courseName: 'Programming',
        courseShortName: 'CS',
        assessmentConfigurations: [config],
        userCourseRegistrations: [],
      },
    },
  });

const tab = (name: string) => act(async () => fireEvent.click(screen.getByRole('tab', { name })));

describe('the admin panel', () => {
  test('fetches what it shows', () => {
    const { store } = open();

    expect(store.getActions()).toEqual([
      SessionActions.fetchCourseConfig(),
      SessionActions.fetchAssessmentConfigs(),
      SessionActions.fetchAdminPanelCourseRegistrations(),
    ]);
  });

  test('saves a changed course configuration', () => {
    const { store } = open();
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByDisplayValue('Programming'), { target: { value: 'Algorithms' } });
    fireEvent.click(save);

    expect(store.getActions()).toContainEqual(
      expect.objectContaining({
        type: SessionActions.updateCourseConfig.type,
        payload: expect.objectContaining({ courseName: 'Algorithms', courseShortName: 'CS' }),
      }),
    );
    expect(save).toBeDisabled();
  });

  test.each(['Languages', 'Users', 'Add Users', 'Pixelbot Settings'])(
    'has a tab for %s',
    async name => {
      open();
      await tab(name);

      expect(screen.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tabpanel')).not.toBeEmptyDOMElement();
    },
  );
});
