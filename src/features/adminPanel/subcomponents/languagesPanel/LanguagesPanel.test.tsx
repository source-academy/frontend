import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

// The Admin Panel holds the draft, so each change of it is rendered again here.
function renderPanel(
  savedConfig: LanguageConfig | null | undefined,
  onSave: () => void,
  panelStore = store(),
) {
  const panel = (draft?: LanguageConfig) => (
    <Provider store={panelStore}>
      <LanguagesPanel
        savedConfig={savedConfig}
        draft={draft}
        onDraftChange={next => rerender(panel(next))}
        onSave={onSave}
      />
    </Provider>
  );
  const { rerender } = render(panel());
}

describe('LanguagesPanel', () => {
  it('adds a language to an empty course and saves it in a group', async () => {
    const onSave = vi.fn();
    renderPanel({ version: 1, languages: [], groups: [] }, onSave);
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
    renderPanel(null, vi.fn());

    expect(screen.getByText(/has not been configured/)).toBeTruthy();
    expect(screen.getByText('Save').closest('button')?.disabled).toBe(true);
  });

  it('offers no editing before the configuration and the directory have arrived', () => {
    renderPanel(undefined, vi.fn());
    expect(screen.queryByText('Save')).toBeNull();

    const empty = mockInitialStore({ languageDirectory: { languages: [], languageMap: {} } });
    renderPanel(null, vi.fn(), empty);
    expect(screen.queryByText('Add menu group')).toBeNull();
  });
});
