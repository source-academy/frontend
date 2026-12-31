import type { AssessmentType } from '../assessment/AssessmentTypes';
import { assessmentTypeLink } from '../utils/ParamParseHelper';

/** The first segment of each page below a course, shared by the router and the links. */
export const coursePages = {
  achievements: 'achievements',
  adminPanel: 'adminpanel',
  dashboard: 'dashboard',
  game: 'game',
  gameSimulator: 'gamesimulator',
  grading: 'grading',
  groundControl: 'groundcontrol',
  leaderboard: 'leaderboard',
  notFound: 'not-found',
  teamFormation: 'teamformation',
} as const;

type Segment = string | number | undefined;

const join = (...segments: Segment[]) =>
  segments.filter(segment => segment !== undefined).join('/');

/** The URLs of a course. Pass `':courseId'` for route patterns. */
export const coursePaths = (courseId: Segment) => {
  const course = `/courses/${courseId}`;
  const page = (name: keyof typeof coursePages) => join(course, coursePages[name]);
  const leaderboard = page('leaderboard');

  return {
    course,
    achievements: page('achievements'),
    adminPanel: page('adminPanel'),
    dashboard: page('dashboard'),
    game: page('game'),
    gameSimulator: page('gameSimulator'),
    groundControl: page('groundControl'),
    leaderboard,
    notFound: page('notFound'),
    overallLeaderboard: join(leaderboard, 'overall'),
    teamFormation: page('teamFormation'),

    assessment: (type: AssessmentType, assessmentId?: Segment, questionId?: Segment) =>
      join(course, assessmentTypeLink(type), assessmentId, questionId),
    contestLeaderboard: (contestId?: Segment, leaderboardType?: 'score' | 'popularvote') =>
      join(leaderboard, 'contests', contestId, leaderboardType),
    grading: (submissionId?: Segment, questionId?: Segment) =>
      join(page('grading'), submissionId, questionId),
    teamEditing: (teamId: Segment) => join(page('teamFormation'), 'edit', teamId),
  };
};
