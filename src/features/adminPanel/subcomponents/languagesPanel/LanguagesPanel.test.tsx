import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Provider } from 'react-redux';
import { mockInitialStore } from 'src/commons/mocks/StoreMocks';
import type { LanguageConfig } from 'src/features/directory/languageMenu';
import { describe, expect, it, vi } from 'vitest';

import LanguagesPanel from './LanguagesPanel';

const scheme = {
  id: 'scheme',
  name: 'Scheme',
  evaluators: [{ id: 'schemeDefault', name: 'Default' }],
};

const store = () =>
  mockInitialStore({
    languageDirectory: { languages: [scheme], languageMap: { scheme } },
  });

type Props = { savedConfig: LanguageConfig | null; onSave: (config: LanguageConfig) => void };

function Panel(props: Props) {
  const [draft, setDraft] = useState<LanguageConfig>();
  return <LanguagesPanel {...props} draft={draft} onDraftChange={setDraft} />;
}

describe('LanguagesPanel', () => {
  it('adds a language to an empty course and saves it in a group', async () => {
    const onSave = vi.fn();
    render(
      <Provider store={store()}>
        <Panel savedConfig={{ version: 1, languages: [], groups: [] }} onSave={onSave} />
      </Provider>,
    );
    const user = userEvent.setup();

    await user.click(screen.getByText('Add language'));
    await user.click(await screen.findByText('Scheme'));
    await user.click(screen.getByText('Save'));

    expect(onSave).toHaveBeenCalledWith({
      version: 1,
      languages: [
        {
          id: 'scheme',
          name: 'Scheme',
          textbook: false,
          evaluators: [{ id: 'schemeDefault', name: 'Default' }],
          tools: [],
        },
      ],
      groups: [{ id: expect.any(String), name: 'Scheme', languages: ['scheme'] }],
    });
    // Nothing says that the save succeeded, so the edit is still there to be saved again.
    await user.click(screen.getByText('Save'));
    expect(onSave).toHaveBeenCalledTimes(2);
  });

  it('warns that an unconfigured course offers everything, and has nothing to save yet', () => {
    render(
      <Provider store={store()}>
        <Panel savedConfig={null} onSave={vi.fn()} />
      </Provider>,
    );

    expect(screen.getByText(/has not been configured/)).toBeTruthy();
    expect(screen.getByText('Save').closest('button')?.disabled).toBe(true);
  });
});
