import { createMemoryRouter } from 'react-router';
import { call } from 'redux-saga/effects';
import { expectSaga } from 'redux-saga-test-plan';
import { mockTeamFormationOverviews } from 'src/commons/mocks/TeamFormationMocks';
import { describe, test, vi } from 'vitest';

import SessionActions from '../application/actions/SessionActions';
import { type GameState, Role, type Story } from '../application/ApplicationTypes';
import type {
  CourseConfiguration,
  CourseRegistration,
  User,
} from '../application/types/SessionTypes';
import { type Assessment, type AssessmentConfiguration } from '../assessment/AssessmentTypes';
import { AuthProviderType } from '../auth/authTypes';
import { mockAssessmentOverviews, mockAssessments } from '../mocks/AssessmentMocks';
import { mockNotifications } from '../mocks/UserMocks';
import { computeFrontendRedirectUri } from '../utils/AuthHelper';
import Constants from '../utils/Constants';
import BackendSaga from './BackendSaga';
import {
  getLatestCourseRegistrationAndConfiguration,
  getUser,
  postAuth,
  putLatestViewedCourse,
} from './RequestsSaga';

// ----------------------------------------
// Constants to use for testing

const mockAssessment: Assessment = mockAssessments[0];

const mockMapAssessments = Object.fromEntries(mockAssessments.map(a => [a.id, a]));

const mockTeamFormationOverview = mockTeamFormationOverviews[0];

const mockTokens = { accessToken: 'access', refreshToken: 'refresherOrb' };

const mockUser: User = {
  userId: 123,
  name: 'user',
  username: 'user',
  courses: [
    {
      courseId: 1,
      courseName: `CS1101 Programming Methodology (AY20/21 Sem 1)`,
      courseShortName: `CS1101S`,
      role: Role.Admin,
      viewable: true,
    },
    {
      courseId: 2,
      courseName: `CS2030S Programming Methodology II (AY20/21 Sem 2)`,
      courseShortName: `CS2030S`,
      role: Role.Staff,
      viewable: true,
    },
  ],
};

const mockCourseRegistration1: CourseRegistration = {
  courseRegId: 1,
  role: Role.Student,
  group: '42D',
  gameState: {
    collectibles: {},
    completed_quests: [],
  } as GameState,
  courseId: 1,
  xp: 1,
  story: {
    story: '',
    playStory: false,
  } as Story,
  agreedToResearch: null,
};

const mockCourseConfiguration1: CourseConfiguration = {
  courseName: `CS1101 Programming Methodology (AY20/21 Sem 1)`,
  courseShortName: `CS1101S`,
  viewable: true,
  enableGame: true,
  enableAchievements: true,
  enableOverallLeaderboard: true,
  enableContestLeaderboard: true,
  topLeaderboardDisplay: 100,
  topContestLeaderboardDisplay: 10,
  sourceChapter: 1,
  moduleHelpText: 'Help text',
  assetsPrefix: '',
};

const mockCourseRegistration2: CourseRegistration = {
  courseRegId: 2,
  role: Role.Student,
  group: '4D',
  gameState: {
    collectibles: {},
    completed_quests: [],
  } as GameState,
  courseId: 2,
  xp: 1,
  story: {
    story: '',
    playStory: false,
  } as Story,
  agreedToResearch: true,
};

const mockCourseConfiguration2: CourseConfiguration = {
  courseName: `CS2030S Programming Methodology II (AY20/21 Sem 2)`,
  courseShortName: `CS2030S`,
  viewable: true,
  enableGame: true,
  enableAchievements: true,
  enableOverallLeaderboard: true,
  enableContestLeaderboard: true,
  topLeaderboardDisplay: 100,
  topContestLeaderboardDisplay: 10,
  sourceChapter: 4,
  moduleHelpText: 'Help text',
  assetsPrefix: '',
};

const mockAssessmentConfigurations: AssessmentConfiguration[] = [
  {
    assessmentConfigId: 1,
    type: 'Missions',
    isManuallyGraded: true,
    isGradingAutoPublished: false,
    displayInDashboard: true,
    isMinigame: false,
    hoursBeforeEarlyXpDecay: 48,
    hasTokenCounter: false,
    hasVotingFeatures: false,
    earlySubmissionXp: 200,
    isAutosaveEnabled: true,
  },
  {
    assessmentConfigId: 2,
    type: 'Quests',
    isManuallyGraded: true,
    isGradingAutoPublished: false,
    displayInDashboard: true,
    isMinigame: false,
    hoursBeforeEarlyXpDecay: 48,
    hasTokenCounter: false,
    hasVotingFeatures: false,
    earlySubmissionXp: 200,
    isAutosaveEnabled: true,
  },
  {
    assessmentConfigId: 3,
    type: 'Paths',
    isManuallyGraded: false,
    isGradingAutoPublished: true,
    displayInDashboard: false,
    isMinigame: false,
    hoursBeforeEarlyXpDecay: 48,
    hasTokenCounter: false,
    hasVotingFeatures: false,
    earlySubmissionXp: 200,
    isAutosaveEnabled: true,
  },
  {
    assessmentConfigId: 4,
    type: 'Contests',
    isManuallyGraded: false,
    isGradingAutoPublished: false,
    displayInDashboard: false,
    isMinigame: false,
    hoursBeforeEarlyXpDecay: 48,
    hasTokenCounter: false,
    hasVotingFeatures: true,
    earlySubmissionXp: 200,
    isAutosaveEnabled: true,
  },
  {
    assessmentConfigId: 5,
    type: 'Others',
    isManuallyGraded: true,
    isGradingAutoPublished: false,
    displayInDashboard: false,
    isMinigame: false,
    hoursBeforeEarlyXpDecay: 48,
    hasTokenCounter: false,
    hasVotingFeatures: false,
    earlySubmissionXp: 200,
    isAutosaveEnabled: true,
  },
];

const mockRouter = createMemoryRouter([
  {
    path: '/',
    element: null,
  },
]);

const mockVscodeSlice = {
  vscode: {
    isVscode: false,
  },
};

const mockStates = {
  router: mockRouter,
  session: {
    assessmentOverviews: mockAssessmentOverviews,
    assessments: mockMapAssessments,
    teamFormationOverviews: mockTeamFormationOverviews,
    teamFormationOverview: mockTeamFormationOverview,
    notifications: mockNotifications,
    ...mockTokens,
    ...mockUser,
    ...mockCourseRegistration1,
    ...mockCourseConfiguration1,
  },
  workspaces: {
    assessment: { currentAssessment: mockAssessment.id },
  },
  ...mockVscodeSlice,
};

const okResp = { ok: true };
const errorResp = { ok: false, text: () => 'Some Error' };
// ----------------------------------------

describe('Test FETCH_AUTH action', () => {
  const code = 'luminusCode';
  const providerId = 'provider';
  const clientId = 'clientId';
  Constants.authProviders.set(providerId, {
    name: providerId,
    endpoint: `https://test/?client_id=${clientId}`,
    isDefault: true,
    type: AuthProviderType.OAUTH2,
    screen: 'default',
  });
  const redirectUrl = computeFrontendRedirectUri(providerId);

  const user = mockUser;
  const courseConfiguration = mockCourseConfiguration1;
  const courseRegistration = mockCourseRegistration1;
  const assessmentConfigurations = mockAssessmentConfigurations;

  // API call is made when dispatching subsequent action, causing console warning
  vi.spyOn(global, 'fetch').mockReturnValue(Promise.resolve({} as Response));

  test('when tokens, user, course registration and course configuration are obtained', () => {
    return expectSaga(BackendSaga)
      .withState(mockStates)
      .call(postAuth, code, providerId, clientId, redirectUrl)
      .put(SessionActions.setTokens(mockTokens))
      .call(getUser, mockTokens)
      .put(SessionActions.setUser(user))
      .not.put.actionType(SessionActions.updateLatestViewedCourse.type)
      .put(SessionActions.setCourseRegistration(courseRegistration))
      .put(SessionActions.setCourseConfiguration(courseConfiguration))
      .put(SessionActions.setAssessmentConfigurations(assessmentConfigurations))
      .provide([
        [call(postAuth, code, providerId, clientId, redirectUrl), mockTokens],
        [
          call(getUser, mockTokens),
          { user, courseRegistration, courseConfiguration, assessmentConfigurations },
        ],
      ])
      .dispatch({ type: SessionActions.fetchAuth.type, payload: { code, providerId } })
      .silentRun();
  });

  test('when tokens is null', () => {
    return expectSaga(BackendSaga)
      .withState(mockStates)
      .provide([[call(postAuth, code, providerId, clientId, redirectUrl), null]])
      .call(postAuth, code, providerId, clientId, redirectUrl)
      .not.put.actionType(SessionActions.setTokens.type)
      .not.call.fn(getUser)
      .not.put.actionType(SessionActions.setUser.type)
      .not.put.actionType(SessionActions.updateLatestViewedCourse.type)
      .not.put.actionType(SessionActions.setCourseRegistration.type)
      .not.put.actionType(SessionActions.setCourseConfiguration.type)
      .not.put.actionType(SessionActions.setAssessmentConfigurations.type)
      .dispatch({ type: SessionActions.fetchAuth.type, payload: { code, providerId } })
      .silentRun();
  });

  test('when user is obtained (user has no courses), but course registration, course configuration and assessmentConfigurations are null', () => {
    const userWithNoCourse = { ...user, courses: [] };
    return expectSaga(BackendSaga)
      .withState(mockStates)
      .provide([
        [call(postAuth, code, providerId, clientId, redirectUrl), mockTokens],
        [
          call(getUser, mockTokens),
          {
            user: userWithNoCourse,
            courseRegistration: null,
            courseConfiguration: null,
            assessmentConfigurations: null,
          },
        ],
      ])
      .call(postAuth, code, providerId, clientId, redirectUrl)
      .put(SessionActions.setTokens(mockTokens))
      .call(getUser, mockTokens)
      .put(SessionActions.setUser(userWithNoCourse))
      .not.put.actionType(SessionActions.updateLatestViewedCourse.type)
      .not.put.actionType(SessionActions.setCourseRegistration.type)
      .not.put.actionType(SessionActions.setCourseConfiguration.type)
      .not.put.actionType(SessionActions.setAssessmentConfigurations.type)
      .dispatch({ type: SessionActions.fetchAuth.type, payload: { code, providerId } })
      .silentRun();
  });

  test('when user is obtained (user has courses), but course registration, course configuration and assessmentConfigurations are null', () => {
    return expectSaga(BackendSaga)
      .provide([
        [call(postAuth, code, providerId, clientId, redirectUrl), mockTokens],
        [
          call(getUser, mockTokens),
          {
            user,
            courseRegistration: null,
            courseConfiguration: null,
            assessmentConfigurations: null,
          },
        ],
      ])
      .withState({ session: mockTokens, ...mockVscodeSlice }) // need to mock tokens for updateLatestViewedCourse call
      .call(postAuth, code, providerId, clientId, redirectUrl)
      .put(SessionActions.setTokens(mockTokens))
      .call(getUser, mockTokens)
      .put(SessionActions.setUser(user))
      .put(SessionActions.updateLatestViewedCourse(user.courses[0].courseId))
      .not.put.actionType(SessionActions.setCourseRegistration.type)
      .not.put.actionType(SessionActions.setCourseConfiguration.type)
      .not.put.actionType(SessionActions.setAssessmentConfigurations.type)
      .dispatch({ type: SessionActions.fetchAuth.type, payload: { code, providerId } })
      .silentRun();
  });

  test('when user is null', () => {
    return expectSaga(BackendSaga)
      .withState({ session: mockTokens, ...mockVscodeSlice }) // need to mock tokens for the selectTokens() call
      .provide([
        [call(postAuth, code, providerId, clientId, redirectUrl), mockTokens],
        [
          call(getUser, mockTokens),
          {
            user: null,
            courseRegistration: null,
            courseConfiguration: null,
            assessmentConfigurations: null,
          },
        ],
      ])
      .call(postAuth, code, providerId, clientId, redirectUrl)
      .put(SessionActions.setTokens(mockTokens))
      .call(getUser, mockTokens)
      .not.put.actionType(SessionActions.setUser.type)
      .not.put.actionType(SessionActions.updateLatestViewedCourse.type)
      .not.put.actionType(SessionActions.setCourseRegistration.type)
      .not.put.actionType(SessionActions.setCourseConfiguration.type)
      .not.put.actionType(SessionActions.setAssessmentConfigurations.type)
      .dispatch({ type: SessionActions.fetchAuth.type, payload: { code, providerId } })
      .silentRun();
  });
});

describe('Test FETCH_USER_AND_COURSE action', () => {
  const user = mockUser;
  const courseConfiguration = mockCourseConfiguration1;
  const courseRegistration = mockCourseRegistration1;
  const assessmentConfigurations = mockAssessmentConfigurations;

  test('when user, course registration and course configuration are obtained', () => {
    return expectSaga(BackendSaga)
      .withState({ session: mockTokens })
      .call(getUser, mockTokens)
      .put(SessionActions.setUser(user))
      .not.put.actionType(SessionActions.updateLatestViewedCourse.type)
      .put(SessionActions.setCourseRegistration(courseRegistration))
      .put(SessionActions.setCourseConfiguration(courseConfiguration))
      .put(SessionActions.setAssessmentConfigurations(assessmentConfigurations))
      .provide([
        [
          call(getUser, mockTokens),
          { user, courseRegistration, courseConfiguration, assessmentConfigurations },
        ],
      ])
      .dispatch({ type: SessionActions.fetchUserAndCourse.type, payload: true })
      .silentRun();
  });

  test('when user (with courses) is obtained, but course registration, course configuration and assessment configurations are null', () => {
    return expectSaga(BackendSaga)
      .withState({ session: mockTokens })
      .provide([
        [
          call(getUser, mockTokens),
          {
            user,
            courseRegistration: null,
            courseConfiguration: null,
            assessmentConfigurations: null,
          },
        ],
      ])
      .call(getUser, mockTokens)
      .put(SessionActions.setUser(user))
      .put(SessionActions.updateLatestViewedCourse(user.courses[0].courseId))
      .not.put.actionType(SessionActions.setCourseRegistration.type)
      .not.put.actionType(SessionActions.setCourseConfiguration.type)
      .not.put.actionType(SessionActions.setAssessmentConfigurations.type)
      .dispatch({ type: SessionActions.fetchUserAndCourse.type, payload: true })
      .silentRun();
  });

  test('when user (without courses) is obtained, but course registration, course configuration and assessment configurations are null', () => {
    const userWithNoCourse = { ...user, courses: [] };
    return expectSaga(BackendSaga)
      .withState({ session: mockTokens })
      .provide([
        [
          call(getUser, mockTokens),
          {
            user: userWithNoCourse,
            courseRegistration: null,
            courseConfiguration: null,
            assessmentConfigurations: null,
          },
        ],
      ])
      .call(getUser, mockTokens)
      .put(SessionActions.setUser(userWithNoCourse))
      .not.put.actionType(SessionActions.updateLatestViewedCourse.type)
      .not.put.actionType(SessionActions.setCourseRegistration.type)
      .not.put.actionType(SessionActions.setCourseConfiguration.type)
      .not.put.actionType(SessionActions.setAssessmentConfigurations.type)
      .dispatch({ type: SessionActions.fetchUserAndCourse.type, payload: true })
      .silentRun();
  });

  test('when user is null', () => {
    return expectSaga(BackendSaga)
      .withState({ session: mockTokens })
      .provide([
        [
          call(getUser, mockTokens),
          {
            user: null,
            courseRegistration: null,
            courseConfiguration: null,
            assessmentConfigurations: null,
          },
        ],
      ])
      .call(getUser, mockTokens)
      .not.put.actionType(SessionActions.setUser.type)
      .not.put.actionType(SessionActions.updateLatestViewedCourse.type)
      .not.put.actionType(SessionActions.setCourseRegistration.type)
      .not.put.actionType(SessionActions.setCourseConfiguration.type)
      .not.put.actionType(SessionActions.setAssessmentConfigurations.type)
      .dispatch({ type: SessionActions.fetchUserAndCourse.type, payload: true })
      .silentRun();
  });
});

describe('Test UPDATE_LATEST_VIEWED_COURSE action', () => {
  const courseId = 2;

  test('when latest viewed course is changed', () => {
    return expectSaga(BackendSaga)
      .withState(mockStates)
      .call(putLatestViewedCourse, mockTokens, courseId)
      .call(getLatestCourseRegistrationAndConfiguration, mockTokens)
      .put(SessionActions.setCourseRegistration(mockCourseRegistration2))
      .put(SessionActions.setCourseConfiguration(mockCourseConfiguration2))
      .put(SessionActions.setAssessmentConfigurations(mockAssessmentConfigurations))
      .provide([
        [call(putLatestViewedCourse, mockTokens, courseId), okResp],
        [
          call(getLatestCourseRegistrationAndConfiguration, mockTokens),
          {
            courseRegistration: mockCourseRegistration2,
            courseConfiguration: mockCourseConfiguration2,
            assessmentConfigurations: mockAssessmentConfigurations,
          },
        ],
      ])
      .dispatch({ type: SessionActions.updateLatestViewedCourse.type, payload: { courseId } })
      .silentRun();
  });

  test('when latest viewed course update returns error', () => {
    return expectSaga(BackendSaga)
      .withState(mockStates)
      .provide([[call(putLatestViewedCourse, mockTokens, courseId), errorResp]])
      .call(putLatestViewedCourse, mockTokens, courseId)
      .not.call.fn(getLatestCourseRegistrationAndConfiguration)
      .not.put.actionType(SessionActions.setCourseRegistration.type)
      .not.put.actionType(SessionActions.setCourseConfiguration.type)
      .dispatch({ type: SessionActions.updateLatestViewedCourse.type, payload: { courseId } })
      .silentRun();
  });

  test('when fail to load course after update', () => {
    return expectSaga(BackendSaga)
      .withState(mockStates)
      .provide([
        [call(putLatestViewedCourse, mockTokens, courseId), okResp],
        [
          call(getLatestCourseRegistrationAndConfiguration, mockTokens),
          { courseRegistration: null, courseConfiguration: null },
        ],
      ])
      .call(putLatestViewedCourse, mockTokens, courseId)
      .call(getLatestCourseRegistrationAndConfiguration, mockTokens)
      .not.put.actionType(SessionActions.setCourseRegistration.type)
      .not.put.actionType(SessionActions.setCourseConfiguration.type)
      .dispatch({ type: SessionActions.updateLatestViewedCourse.type, payload: { courseId } })
      .silentRun();
  });
});
