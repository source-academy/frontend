import classNames from 'classnames';
import type {
  ContestLeaderboardRow,
  LeaderboardRow,
} from 'src/features/leaderboard/LeaderboardTypes';
import classes from 'src/styles/Leaderboard.module.scss';

type Props =
  | { type: 'overall'; data: LeaderboardRow[]; outputType: undefined }
  | { type: 'contest'; data: ContestLeaderboardRow[]; outputType: 'image' }
  | { type: 'contest'; data: ContestLeaderboardRow[]; outputType: 'audio' };

function LeaderboardPodium({ type, data, outputType }: Props) {
  // TODO(#4773): Retrieval of rune image/audio files from backend to be displayed on the podium

  return (
    <div className={classes['top-three-podium']}>
      {data
        .filter(x => x.rank <= 3)
        .slice(0, 3)
        .map((player, index) => (
          <div
            key={player.username}
            className={classNames(
              classes['top-player'],
              classes[player.rank === 1 ? 'first' : player.rank === 2 ? 'second' : 'third'],
            )}
          >
            <p className={classes['player-name']}>{player.name}</p>
            <div className={classes['player-bar']}>
              <p className={classes['player-rank']}>{player.rank}</p>
              <p className={classes['player-xp']}>
                {type === 'overall'
                  ? (player as LeaderboardRow).xp
                  : (player as ContestLeaderboardRow).score.toFixed(2)}
                {type === 'overall' ? ' XP' : ''}
              </p>
            </div>
          </div>
        ))}
    </div>
  );
}

export default LeaderboardPodium;
