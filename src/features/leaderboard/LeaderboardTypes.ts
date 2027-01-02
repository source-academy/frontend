export type LeaderboardRow = {
  rank: number;
  name: string;
  username: string;
  xp: number;
  avatar: string;
  achievements: string;
};

export type ContestLeaderboardRow = {
  rank: number;
  name: string;
  username: string;
  score: number;
  avatar: string;
  code: string;
  votingId: number;
};

export type ContestLeaderboardType = 'score' | 'popularvote';

export type LeaderboardState = {
  code: string;
  initialRun: { [id: number]: boolean };
};
