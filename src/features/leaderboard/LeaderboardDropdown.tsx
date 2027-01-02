import { Fragment } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { coursePaths } from 'src/commons/navigation/coursePaths';
import classes from 'src/styles/Leaderboard.module.scss';

import { useContestsQuery } from './hooks/useContestsQuery';

function LeaderboardDropdown() {
  const enableOverallLeaderboard = useAppSelector(store => store.session.enableOverallLeaderboard);
  const enableContestLeaderboard = useAppSelector(store => store.session.enableContestLeaderboard);
  const crid = useAppSelector(store => store.session.courseId);
  const paths = coursePaths(crid);

  // Handle Navigation to other contest leaderboards
  const navigate = useNavigate();
  const location = useLocation();
  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedValue = e.target.value;
    navigate(selectedValue);
  };

  const currentPath = location.pathname;
  const { data: contests = [] } = useContestsQuery();
  const publishedContests = enableContestLeaderboard
    ? contests.filter(contest => contest.published)
    : [];

  return (
    <select className={classes['dropdown']} onChange={handleChange} value={currentPath}>
      {enableOverallLeaderboard && <option value={paths.overallLeaderboard}>Overall XP</option>}
      {enableContestLeaderboard &&
        publishedContests.map(({ title, contest_id: id }) => (
          <Fragment key={id}>
            <option value={paths.contestLeaderboard(id, 'score')}>{title} (Score)</option>
            <option value={paths.contestLeaderboard(id, 'popularvote')}>
              {title} (Popular Vote)
            </option>
          </Fragment>
        ))}
    </select>
  );
}

export default LeaderboardDropdown;
