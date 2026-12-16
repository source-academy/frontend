import type { ShortcutRow } from '../../editor/languageEditorCommands';
import ShortcutKeys from './ShortcutKeys';

type Props = {
  rows: ShortcutRow[];
  isMac: boolean;
};

function ShortcutRows({ rows, isMac }: Props) {
  return rows.map(({ id, title, description, keys }) => (
    <tr key={id}>
      <td style={{ whiteSpace: 'nowrap' }}>
        <ShortcutKeys keys={keys} isMac={isMac} />
      </td>
      <td>
        <strong>{title}</strong>
        <div className="bp6-text-muted">{description}</div>
      </td>
    </tr>
  ));
}

export default ShortcutRows;
