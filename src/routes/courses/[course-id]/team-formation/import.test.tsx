import { act, fireEvent, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { renderAt } from '../../../../commons/utils/__fixtures__/renderAt';
import { Component as TeamFormationImport } from './import';

vi.mock('react-select', () => ({
  default: ({ options, onChange }: any) => (
    <button onClick={() => onChange(options[0])}>Choose assessment</button>
  ),
}));
vi.mock('react-drag-drop-files', () => ({
  FileUploader: ({ handleChange }: any) => (
    <button onClick={() => handleChange(new File([], 'teams.xlsx'))}>Choose file</button>
  ),
}));

const open = () =>
  renderAt(<TeamFormationImport />, {
    url: '/courses/7/teamformation/import',
    state: {
      session: {
        courseId: 7,
        assessmentOverviews: [{ id: 2, title: 'Runes', maxTeamSize: 2 }] as any,
      },
    },
  });

const click = (text: string) => act(async () => fireEvent.click(screen.getByText(text)));

test('"Back" leads back to the teams', async () => {
  const { pathname } = open();
  await click('Back');
  expect(pathname()).toBe('/courses/7/teamformation');
});

test('submitting a file leads back to the teams', async () => {
  const { pathname } = open();
  await click('Choose assessment');
  await click('Choose file');
  await click('Submit');
  expect(pathname()).toBe('/courses/7/teamformation');
});
