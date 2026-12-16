import { useState } from 'react';

import { ReplInput } from './ReplInput';

type Props = {
  initial: string;
  history: string[];
};

/** A ReplInput that keeps its own value, and recalls the first entry of `history` on Up. */
function ReplInputHarness({ initial, history }: Props) {
  const [value, setValue] = useState(initial);
  return (
    <ReplInput
      handleBrowseHistoryUp={() => setValue(history[0])}
      handleBrowseHistoryDown={() => {}}
      handleReplValueChange={setValue}
      handleReplEval={() => {}}
      replValue={value}
      replButtons={[]}
      disableScrolling
    />
  );
}

export default ReplInputHarness;
