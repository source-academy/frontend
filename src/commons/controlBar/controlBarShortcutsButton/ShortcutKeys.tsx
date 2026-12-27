import { Fragment } from 'react';

import type { BindableKeys } from '../../editor/languageEditorCommands';

type Props = {
  keys: BindableKeys;
  isMac: boolean;
};

/** `Ctrl-Shift-H` as keys: Ctrl + Shift + H. An alternative key follows after "or". */
function ShortcutKeys({ keys, isMac }: Props) {
  return (
    <>
      {(isMac ? keys.mac : keys.win).map((key, index) => (
        <Fragment key={key}>
          {index > 0 && ' or '}
          {key.split('-').map((part, partIndex) => (
            <Fragment key={part}>
              {partIndex > 0 && ' + '}
              <kbd>{part}</kbd>
            </Fragment>
          ))}
        </Fragment>
      ))}
    </>
  );
}

export default ShortcutKeys;
