import { useMemo } from 'react';
import ControlBarClearButton from 'src/commons/controlBar/ControlBarClearButton';
import ControlBarEvalButton from 'src/commons/controlBar/ControlBarEvalButton';
import { useAppDispatch } from 'src/commons/hooks/useAppDispatch';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import WorkspaceActions from 'src/commons/workspace/WorkspaceActions';
import type { WorkspaceLocation } from 'src/commons/workspace/WorkspaceTypes';

import { useOutput } from './useOutput';

/** What a page gives to the REPL of its workspace. */
export function useReplProps(location: WorkspaceLocation) {
  const dispatch = useAppDispatch();
  const output = useOutput(location);
  const replValue = useAppSelector(state => state.workspaces[location].replValue);
  const browseIndex = useAppSelector(state => state.workspaces[location].replHistory.browseIndex);
  const isRunning = useAppSelector(state => state.workspaces[location].isRunning);

  const handlers = useMemo(
    () => ({
      handleReplEval: () => dispatch(WorkspaceActions.evalRepl(location)),
      handleBrowseHistoryDown: () => dispatch(WorkspaceActions.browseReplHistoryDown(location)),
      handleBrowseHistoryUp: () => dispatch(WorkspaceActions.browseReplHistoryUp(location)),
      handleReplValueChange: (newValue: string) =>
        dispatch(WorkspaceActions.updateReplValue(newValue, location)),
    }),
    [dispatch, location],
  );

  const replButtons = useMemo(
    () => [
      <ControlBarEvalButton
        handleReplEval={handlers.handleReplEval}
        isRunning={isRunning}
        key="eval_repl"
      />,
      <ControlBarClearButton
        handleReplOutputClear={() => dispatch(WorkspaceActions.clearReplOutput(location))}
        key="clear_repl"
      />,
    ],
    [dispatch, location, handlers, isRunning],
  );

  return { output, replValue, browseIndex, replButtons, ...handlers };
}
