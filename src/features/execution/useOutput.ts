import { useSyncExternalStore } from 'react';
import { useStore } from 'react-redux';

import type { WorkspaceLocation } from '../../commons/workspace/WorkspaceTypes';
import type { OutputStore } from './outputStore';

export function useOutput(location: WorkspaceLocation) {
  const { outputs } = useStore() as unknown as { outputs: OutputStore };
  return useSyncExternalStore(outputs.subscribe, () => outputs.get(location));
}
