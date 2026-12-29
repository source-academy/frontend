import type { OverallState } from '../../commons/application/ApplicationTypes';

export const selectProgramRevision = (state: OverallState) => state.playground?.programRevision;
