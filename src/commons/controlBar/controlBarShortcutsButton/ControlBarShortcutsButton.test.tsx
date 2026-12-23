import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { ShortcutRow } from '../../editor/languageEditorCommands';
import ControlBarShortcutsButton from './ControlBarShortcutsButton';

let rows: { core: ShortcutRow[]; language: ShortcutRow[] };
let isMac = false;
vi.mock('../../editor/languageEditorCommands', () => ({
  useShortcutRows: () => rows,
  useIsMac: () => isMac,
}));

const row = (id: string, title: string, win: string[], mac: string[]): ShortcutRow => ({
  id,
  title,
  description: `${title}.`,
  keys: { win, mac },
});

beforeEach(() => {
  isMac = false;
  rows = {
    core: [row('evaluate', 'Run', ['Shift-Enter'], ['Shift-Enter'])],
    language: [row('shout', 'Shout', ['Ctrl-Shift-U', 'Ctrl-Alt-U'], ['Command-Shift-U'])],
  };
});

const open = () => {
  render(<ControlBarShortcutsButton />);
  fireEvent.click(screen.getByRole('button', { name: /Shortcuts/ }));
  return screen.findByRole('table');
};

describe('ControlBarShortcutsButton', () => {
  test('lists the shortcuts of the editor and of the language, with what they do', async () => {
    const table = await open();
    expect(within(table).getByText('Run')).toBeTruthy();
    expect(within(table).getByText('Shout')).toBeTruthy();
    expect(within(table).getByText('Shout.')).toBeTruthy();
  });

  test('shows the keys of Windows and Linux, with the alternative keys', async () => {
    const table = await open();
    const keys = within(table)
      .getAllByRole('row')
      .map(tr => tr.querySelector('td')!.textContent);
    expect(keys).toEqual(['Shift + Enter', 'Ctrl + Shift + U or Ctrl + Alt + U']);
  });

  test('shows the keys of a Mac on a Mac', async () => {
    isMac = true;
    const table = await open();
    const keys = within(table)
      .getAllByRole('row')
      .map(tr => tr.querySelector('td')!.textContent);
    expect(keys).toEqual(['Shift + Enter', 'Command + Shift + U']);
  });

  test('has no row of a language that has no shortcuts', async () => {
    rows.language = [];
    const table = await open();
    expect(within(table).getAllByRole('row')).toHaveLength(1);
  });
});
