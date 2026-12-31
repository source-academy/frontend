import { Role } from '../application/ApplicationTypes';

/**
 * What a user with the given role may do in a course; without a role, nothing. This decides what the
 * frontend offers, while the backend enforces access.
 */
export const permissionsFor = (role: Role | undefined) => {
  const isAdmin = role === Role.Admin;
  const isStaff = isAdmin || role === Role.Staff;

  return {
    canAttemptUnreleased: isStaff,
    canExportLeaderboard: isStaff,
    canGrade: isStaff,
    canManageAchievements: isStaff,
    canManageCourse: isAdmin,
    canManageTeams: isStaff,
    canSubmitLate: isStaff,
    canUseGameSimulator: isStaff,
    canViewDashboard: isStaff,
  };
};

export type Permission = keyof ReturnType<typeof permissionsFor>;

/** About the user being removed, not the one removing them. */
export const canBeRemovedFromCourse = (role: Role) => role !== Role.Admin;
