import { useRef, useState } from 'react';

import { ReplInput } from './ReplInput';

type Props = {
  initial: string;
  history: string[];
};

/**
 * A ReplInput that keeps its own value and history position, like the workspace state does: Up
 * recalls the next entry of `history`, which may repeat an earlier one.
 */
function ReplInputHarness({ initial, history }: Props) {
  const [value, setValue] = useState(initial);
  const [browseIndex, setBrowseIndex] = useState<number | null>(null);
  // Ace keeps the handler it was given, so the handler reads the latest position from a ref.
  const latestBrowseIndex = useRef<number | null>(null);
  return (
    <ReplInput
      handleBrowseHistoryUp={() => {
        const next = latestBrowseIndex.current === null ? 0 : latestBrowseIndex.current + 1;
        if (history[next] !== undefined) {
          latestBrowseIndex.current = next;
          setBrowseIndex(next);
          setValue(history[next]);
        }
      }}
      handleBrowseHistoryDown={() => {}}
      handleReplValueChange={setValue}
      handleReplEval={() => {}}
      replValue={value}
      browseIndex={browseIndex}
      replButtons={[]}
      disableScrolling
    />
  );
}

export default ReplInputHarness;
