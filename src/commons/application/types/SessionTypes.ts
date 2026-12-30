import { Octokit } from '@octokit/rest';

import type { LanguageConfig } from '../../../features/directory/languageMenu';
import type { GradingQuery } from '../../../features/grading/GradingTypes';
import type { Device, DeviceSession } from '../../../features/remoteExecution/RemoteExecutionTypes';
import type { TeamFormationOverview } from '../../../features/teamFormation/TeamFormationTypes';
import type {
  Assessment,
  AssessmentConfiguration,
  AssessmentOverview,
} from '../../assessment/AssessmentTypes';
import type { Notification } from '../../notifications/NotificationTypes';
import type { GameState, Role, Story } from '../ApplicationTypes';

export type SessionState = {
  // Tokens
  readonly accessToken?: string;
  readonly refreshToken?: string;

  // User
  readonly userId?: number;
  readonly name?: string;
  readonly courses: UserCourse[];

  // Course Registration
  readonly courseRegId?: number;
  readonly role?: Role;
  readonly group: string | null;
  readonly gameState: GameState;
  readonly courseId?: number;
  readonly xp: number;
  readonly story: Story;

  // Course Configuration
  readonly courseName?: string;
  readonly courseShortName?: string;
  readonly viewable?: boolean;
  readonly enableGame?: boolean;
  readonly enableAchievements?: boolean;
  readonly enableLlmGrading?: boolean;
  readonly enablePixelbot?: boolean;
  readonly hasLlmContent?: boolean;
  readonly llmModel?: string;
  readonly llmApiUrl?: string;
  readonly llmCourseLevelPrompt?: string;
  readonly pixelbotRoutingPrompt?: string;
  readonly pixelbotAnswerPrompt?: string;
  readonly feedbackUrl?: string;
  readonly enableOverallLeaderboard?: boolean;
  readonly enableContestLeaderboard?: boolean;
  readonly topLeaderboardDisplay?: number;
  readonly topContestLeaderboardDisplay?: number;
  /** A 1-based position in the language directory (see `deriveLanguageFromChapter`). */
  readonly sourceChapter?: number;
  readonly moduleHelpText?: string;
  readonly languageConfig?: LanguageConfig | null;
  readonly assetsPrefix?: string;

  readonly assessmentConfigurations?: AssessmentConfiguration[];
  readonly userCourseRegistrations?: AdminPanelCourseRegistration[];

  readonly llmInputCost?: number | null;
  readonly llmOutputCost?: number | null;

  // For research data collection
  readonly agreedToResearch?: boolean | null;
  readonly sessionId: number;

  readonly assessmentOverviews?: AssessmentOverview[];
  readonly assessments: { [id: number]: Assessment };
  readonly students?: User[];
  readonly teamFormationOverview?: TeamFormationOverview;
  readonly teamFormationOverviews?: TeamFormationOverview[];
  readonly gradings: { [id: number]: GradingQuery };
  readonly savingGradings: Record<string, boolean>;
  readonly notifications: Notification[];
  readonly googleUser?: string;
  readonly githubOctokitObject: { octokit: Octokit | undefined };
  readonly githubAccessToken?: string;
  readonly remoteExecutionDevices?: Device[];
  readonly remoteExecutionSession?: DeviceSession;
};

export type GradingAiCommentsPayload = {
  selectedIndices: number[];
  edits: Record<number, string>;
  /** The generated response the selection was made on; the backend rejects a stale one */
  responseRevision?: string;
};

export type Tokens = {
  accessToken: string;
  refreshToken: string;
};

export type UserCourse = {
  courseId: number;
  courseName: string;
  courseShortName: string;
  role: Role;
  viewable: boolean;
};

export type User = {
  userId: number;
  name: string;
  username: string;
  courses: UserCourse[];
};

export type CourseRegistration = {
  courseRegId: number;
  role: Role;
  group: string | null;
  gameState?: GameState;
  courseId: number;
  xp: number;
  story?: Story;
  agreedToResearch: boolean | null;
};

export type CourseConfiguration = {
  courseName: string;
  courseShortName: string;
  viewable: boolean;
  enableGame: boolean;
  enableAchievements: boolean;
  enableLlmGrading?: boolean;
  enablePixelbot?: boolean;
  hasLlmContent?: boolean;
  enableOverallLeaderboard: boolean;
  enableContestLeaderboard: boolean;
  topLeaderboardDisplay: number;
  topContestLeaderboardDisplay: number;
  /** A 1-based position in the language directory (see `deriveLanguageFromChapter`). */
  sourceChapter: number;
  moduleHelpText: string;
  languageConfig?: LanguageConfig | null;
  assetsPrefix: string;
  llmModel?: string;
  llmApiUrl?: string;
  llmCourseLevelPrompt?: string;
  pixelbotRoutingPrompt?: string;
  pixelbotAnswerPrompt?: string;
  feedbackUrl?: string;
  //For llm token consumption calc
  llmInputCost?: number | null;
  llmOutputCost?: number | null;
};

export type AdminPanelCourseRegistration = {
  courseRegId: number;
  courseId: number;
  name?: string;
  username: string;
  role: Role;
  group?: string;
};

export type UpdateCourseConfiguration = Partial<CourseConfiguration & { llmApiKey: string }>;
