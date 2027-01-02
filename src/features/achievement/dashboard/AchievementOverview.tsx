import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { useTotalXpQuery } from 'src/commons/profile/useTotalXpQuery';
import type { AchievementUser } from 'src/features/achievement/AchievementTypes';
import classes from 'src/styles/AchievementDashboard.module.scss';

import AchievementLevel from './overview/AchievementLevel';

type Props = {
  name: string;
  userState: [AchievementUser | undefined, any];
};

function AchievementOverview({ name, userState }: Props) {
  const [selectedUser] = userState;
  const crid = selectedUser?.courseRegId;
  const userCrid = useAppSelector(store => store.session.courseRegId);

  // Only staff may ask for the XP of a user by their registration
  const courseRegId = crid === userCrid ? undefined : crid;
  const { data: studentXp = 0 } = useTotalXpQuery({ courseRegId });

  return (
    <div className={classes['achievement-overview']}>
      <AchievementLevel studentXp={studentXp} />
      <h3>{name}</h3>
    </div>
  );
}

export default AchievementOverview;
