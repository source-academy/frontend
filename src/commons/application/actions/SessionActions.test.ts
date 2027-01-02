import { expect, test } from 'vitest';

import { type Assessment, type AssessmentConfiguration } from '../../assessment/AssessmentTypes';
import { type GameState, Role, type Story } from '../ApplicationTypes';
import SessionActions from './SessionActions';

test('fetchAuth generates correct action object', () => {
  const code = 'luminus-code-test';
  const action = SessionActions.fetchAuth(code);
  expect(action).toEqual({
    type: SessionActions.fetchAuth.type,
    payload: { code },
  });
});

test('fetchUserAndCourse generates correct action object', () => {
  const action = SessionActions.fetchUserAndCourse();
  expect(action).toEqual({
    type: SessionActions.fetchUserAndCourse.type,
    payload: {},
  });
});

test('fetchCourseConfig generates correct action object', () => {
  const action = SessionActions.fetchCourseConfig();
  expect(action).toEqual({
    type: SessionActions.fetchCourseConfig.type,
    payload: {},
  });
});

test('fetchAssessment generates correct action object', () => {
  const id = 3;
  const action = SessionActions.fetchAssessment(id);
  expect(action).toEqual({
    type: SessionActions.fetchAssessment.type,
    payload: { assessmentId: id },
  });
});

test('login action generates correct action object', () => {
  const action = SessionActions.login('provider');
  expect(action).toEqual({
    type: SessionActions.login.type,
    payload: 'provider',
  });
});

test('setTokens generates correct action object', () => {
  const accessToken = 'access-token-test';
  const refreshToken = 'refresh-token-test';
  const action = SessionActions.setTokens({ accessToken, refreshToken });
  expect(action).toEqual({
    type: SessionActions.setTokens.type,
    payload: {
      accessToken,
      refreshToken,
    },
  });
});

test('setUser generates correct action object', () => {
  const user = {
    userId: 123,
    name: 'test student',
    username: 'test student',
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
  const action = SessionActions.setUser(user);
  expect(action).toEqual({
    type: SessionActions.setUser.type,
    payload: user,
  });
});

test('setCourseConfiguration generates correct action object', () => {
  const courseConfig = {
    courseName: `CS1101 Programming Methodology (AY20/21 Sem 1)`,
    courseShortName: `CS1101S`,
    viewable: true,
    enableGame: true,
    enableAchievements: true,
    sourceChapter: 1,
    moduleHelpText: 'Help text',
    assessmentTypes: ['Missions', 'Quests', 'Paths', 'Contests', 'Others'],
  };
  const action = SessionActions.setCourseConfiguration(courseConfig);
  expect(action).toEqual({
    type: SessionActions.setCourseConfiguration.type,
    payload: courseConfig,
  });
});

test('setCourseRegistration generates correct action object', () => {
  const courseRegistration = {
    courseRegId: 1,
    role: Role.Student,
    group: '42D',
    gameState: {
      collectibles: {},
      completed_quests: [],
    } as GameState,
    courseId: 1,
    grade: 1,
    maxGrade: 10,
    xp: 1,
    story: {
      story: '',
      playStory: false,
    } as Story,
    agreedToResearch: true,
  };
  const action = SessionActions.setCourseRegistration(courseRegistration);
  expect(action).toEqual({
    type: SessionActions.setCourseRegistration.type,
    payload: courseRegistration,
  });
});

test('setAssessmentConfigurations generates correct action object', () => {
  const assesmentConfigurations: AssessmentConfiguration[] = [
    {
      assessmentConfigId: 1,
      type: 'Mission1',
      isManuallyGraded: true,
      isGradingAutoPublished: false,
      displayInDashboard: true,
      isMinigame: false,
      hasTokenCounter: false,
      hasVotingFeatures: false,
      hoursBeforeEarlyXpDecay: 48,
      earlySubmissionXp: 200,
      isAutosaveEnabled: true,
    },
    {
      assessmentConfigId: 2,
      type: 'Mission2',
      isManuallyGraded: true,
      isGradingAutoPublished: false,
      displayInDashboard: true,
      isMinigame: false,
      hasTokenCounter: false,
      hasVotingFeatures: false,
      hoursBeforeEarlyXpDecay: 48,
      earlySubmissionXp: 200,
      isAutosaveEnabled: true,
    },
    {
      assessmentConfigId: 3,
      type: 'Mission3',
      isManuallyGraded: true,
      isGradingAutoPublished: false,
      displayInDashboard: true,
      isMinigame: false,
      hasTokenCounter: false,
      hasVotingFeatures: false,
      hoursBeforeEarlyXpDecay: 48,
      earlySubmissionXp: 200,
      isAutosaveEnabled: true,
    },
  ];
  const action = SessionActions.setAssessmentConfigurations(assesmentConfigurations);
  expect(action).toEqual({
    type: SessionActions.setAssessmentConfigurations.type,
    payload: assesmentConfigurations,
  });
});

test('setGitHubOctokitInstance generates correct action object', async () => {
  const authToken = 'testAuthToken12345';
  const action = SessionActions.setGitHubOctokitObject(authToken);
  expect(action.type).toEqual(SessionActions.setGitHubOctokitObject.type);

  const authObject = (await action.payload.auth()) as any;
  expect(authObject.token).toBe('testAuthToken12345');
  expect(authObject.tokenType).toBe('oauth');
});

test('setGitHubAccessToken generates correct action object', () => {
  const authToken = 'testAuthToken12345';
  const action = SessionActions.setGitHubAccessToken(authToken);
  expect(action).toEqual({
    type: SessionActions.setGitHubAccessToken.type,
    payload: authToken,
  });
});

test('submitAnswer generates correct action object', () => {
  const id = 3;
  const answer = 'test-answer-here';
  const action = SessionActions.submitAnswer(id, answer);
  expect(action).toEqual({
    type: SessionActions.submitAnswer.type,
    payload: {
      id,
      answer,
    },
  });
});

test('updateAssessment generates correct action object', () => {
  const assessment: Assessment = {
    type: 'Missions',
    globalDeployment: undefined,
    graderDeployment: undefined,
    id: 1,
    longSummary: 'long summary here',
    missionPDF: 'www.google.com',
    questions: [],
    title: 'first assessment',
  };

  const action = SessionActions.updateAssessment(assessment);
  expect(action).toEqual({
    type: SessionActions.updateAssessment.type,
    payload: assessment,
  });
});

test('updateLatestViewedCourse generates correct action object', () => {
  const courseId = 2;
  const action = SessionActions.updateLatestViewedCourse(courseId);
  expect(action).toEqual({
    type: SessionActions.updateLatestViewedCourse.type,
    payload: { courseId },
  });
});

test('updateCourseConfig generates correct action object', () => {
  const courseConfig = {
    courseName: `CS1101 Programming Methodology (AY20/21 Sem 1)`,
    courseShortName: `CS1101S`,
    viewable: true,
    enableGame: true,
    enableAchievements: true,
    sourceChapter: 1,
    moduleHelpText: 'Help text',
    assessmentTypes: ['Missions', 'Quests', 'Paths', 'Contests', 'Others'],
  };
  const action = SessionActions.updateCourseConfig(courseConfig);
  expect(action).toEqual({
    type: SessionActions.updateCourseConfig.type,
    payload: courseConfig,
  });
});

test('fetchAssessmentConfig generates correct action object', () => {
  const action = SessionActions.fetchAssessmentConfigs();
  expect(action).toEqual({
    type: SessionActions.fetchAssessmentConfigs.type,
    payload: {},
  });
});

test('updateAssessmentTypes generates correct action object', () => {
  const assessmentConfigs = [
    {
      assessmentConfigId: 1,
      type: 'Missions',
      isManuallyGraded: true,
      isGradingAutoPublished: false,
      displayInDashboard: true,
      isMinigame: false,
      hasTokenCounter: false,
      hasVotingFeatures: false,
      hoursBeforeEarlyXpDecay: 48,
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
      hasTokenCounter: false,
      hasVotingFeatures: false,
      hoursBeforeEarlyXpDecay: 48,
      earlySubmissionXp: 200,
      isAutosaveEnabled: true,
    },
    {
      assessmentConfigId: 3,
      type: 'Paths',
      isManuallyGraded: false,
      isGradingAutoPublished: true,
      displayInDashboard: true,
      isMinigame: false,
      hasTokenCounter: false,
      hasVotingFeatures: false,
      hoursBeforeEarlyXpDecay: 48,
      earlySubmissionXp: 200,
      isAutosaveEnabled: true,
    },
    {
      assessmentConfigId: 4,
      type: 'Contests',
      isManuallyGraded: true,
      isGradingAutoPublished: false,
      displayInDashboard: true,
      isMinigame: false,
      hasTokenCounter: false,
      hasVotingFeatures: false,
      hoursBeforeEarlyXpDecay: 48,
      earlySubmissionXp: 200,
      isAutosaveEnabled: true,
    },
    {
      assessmentConfigId: 5,
      type: 'PEs',
      isManuallyGraded: false,
      isGradingAutoPublished: false,
      displayInDashboard: true,
      isMinigame: false,
      hasTokenCounter: false,
      hasVotingFeatures: false,
      hoursBeforeEarlyXpDecay: 0,
      earlySubmissionXp: 0,
      isAutosaveEnabled: true,
    },
    {
      assessmentConfigId: 6,
      type: 'Others',
      isManuallyGraded: true,
      isGradingAutoPublished: false,
      displayInDashboard: true,
      isMinigame: false,
      hasTokenCounter: false,
      hasVotingFeatures: false,
      hoursBeforeEarlyXpDecay: 48,
      earlySubmissionXp: 200,
      isAutosaveEnabled: true,
    },
  ];
  const action = SessionActions.updateAssessmentConfigs(assessmentConfigs);
  expect(action).toEqual({
    type: SessionActions.updateAssessmentConfigs.type,
    payload: assessmentConfigs,
  });
});

test('deleteAssessmentConfig generates correct action object', () => {
  const assessmentConfig = {
    assessmentConfigId: 1,
    type: 'Mission1',
    isManuallyGraded: true,
    isGradingAutoPublished: false,
    displayInDashboard: true,
    isMinigame: false,
    hasTokenCounter: false,
    hasVotingFeatures: false,
    hoursBeforeEarlyXpDecay: 48,
    earlySubmissionXp: 200,
    isAutosaveEnabled: true,
  };
  const action = SessionActions.deleteAssessmentConfig(assessmentConfig);
  expect(action).toEqual({
    type: SessionActions.deleteAssessmentConfig.type,
    payload: assessmentConfig,
  });
});

test('updateCourseResearchAgreement generates correct action object', () => {
  const agreedToResearch = true;
  const action = SessionActions.updateCourseResearchAgreement(agreedToResearch);
  expect(action).toEqual({
    type: SessionActions.updateCourseResearchAgreement.type,
    payload: { agreedToResearch },
  });
});
