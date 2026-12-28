import { Tooltip } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import { useHasReplInput } from 'src/features/directory/useHasReplInput';

import ControlButton from '../ui/ControlButton';

type Props = {
  handleReplEval: () => void;
  isRunning: boolean;
};

function ControlBarEvalButton({ handleReplEval, isRunning }: Props) {
  const hasReplInput = useHasReplInput();
  return isRunning && hasReplInput ? (
    <Tooltip content="...or press shift-enter in the REPL">
      <ControlButton label="Eval" icon={IconNames.CODE} onClick={handleReplEval} />
    </Tooltip>
  ) : null;
}

export default ControlBarEvalButton;
