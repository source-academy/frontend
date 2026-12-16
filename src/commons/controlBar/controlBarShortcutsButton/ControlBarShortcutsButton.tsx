import { HTMLTable, Popover, Position, Tooltip } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';

import { useIsMac, useShortcutRows } from '../../editor/languageEditorCommands';
import ControlButton from '../../ui/ControlButton';
import ShortcutRows from './ShortcutRows';

type ControlBarShortcutsButtonProps = {
  /** Whether the editor binds the share hotkey, so that the list shows it. */
  withShare?: boolean;
};

function ControlBarShortcutsButton({ withShare = false }: ControlBarShortcutsButtonProps) {
  const { core, language } = useShortcutRows(withShare);
  const isMac = useIsMac();

  const content = (
    <div style={{ padding: 12, maxWidth: 480 }}>
      <p className="bp6-text-muted" style={{ marginTop: 0 }}>
        These work while the editor has the keyboard focus.
      </p>
      <HTMLTable compact>
        <tbody>
          <ShortcutRows rows={core} isMac={isMac} />
          <ShortcutRows rows={language} isMac={isMac} />
        </tbody>
      </HTMLTable>
    </div>
  );

  return (
    <Popover content={content} inheritDarkTheme={false}>
      <Tooltip content="Keyboard shortcuts of the editor" placement={Position.TOP}>
        <ControlButton label="Shortcuts" icon={IconNames.KEY_COMMAND} />
      </Tooltip>
    </Popover>
  );
}

export default ControlBarShortcutsButton;
