import { createActions } from 'src/commons/redux/utils';

const LeaderboardActions = createActions('leaderboard', {
  saveCode: (code: string) => code,
  clearCode: 0,
  setWorkspaceInitialRun: (contestID: number) => contestID,
});

export default LeaderboardActions;
