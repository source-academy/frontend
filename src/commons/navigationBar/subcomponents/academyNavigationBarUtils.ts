import { type IconName, IconNames } from '@blueprintjs/icons';
import { assessmentTypeLink } from 'src/commons/utils/ParamParseHelper';

import type { Role } from '../../application/ApplicationTypes';
import { permissionsFor } from '../../permissions/permissions';
import type { NavbarEntryInfo } from '../NavigationBarTypes';

const icons: IconName[] = [
  IconNames.FLAME,
  IconNames.LIGHTBULB,
  IconNames.PREDICTIVE_ANALYSIS,
  IconNames.COMPARISON,
  IconNames.MANUAL,
  IconNames.GRAPH,
  IconNames.FORM,
  IconNames.LAB_TEST,
  IconNames.CALCULATOR,
];

export const assessmentTypesToNavlinkInfo = ({
  assessmentTypes = [],
  courseId,
  isEnrolledInACourse,
}: {
  assessmentTypes?: string[];
  courseId?: number;
  isEnrolledInACourse: boolean;
}): NavbarEntryInfo[] =>
  assessmentTypes.map((assessmentType, idx) => ({
    to: `/courses/${courseId}/${assessmentTypeLink(assessmentType)}`,
    icon: icons[idx],
    text: assessmentType,
    disabled: !isEnrolledInACourse,
    hasNotifications: true,
    hiddenInBreakpoints: ['xs', 'sm'],
  }));

const getStaffNavlinkInfo = ({
  courseId,
  role,
}: {
  courseId?: number;
  role?: Role;
}): NavbarEntryInfo[] => {
  const permissions = permissionsFor(role);

  return [
    {
      to: `/courses/${courseId}/groundcontrol`,
      icon: IconNames.SATELLITE,
      text: 'Ground Control',
      disabled: !permissions.canManageCourse,
      hiddenInBreakpoints: ['xs', 'sm'],
    },
    {
      to: `/courses/${courseId}/dashboard`,
      icon: IconNames.GLOBE,
      text: 'Dashboard',
      disabled: !permissions.canViewDashboard,
      hiddenInBreakpoints: ['xs', 'sm'],
    },
    {
      to: `/courses/${courseId}/teamformation`,
      icon: IconNames.FORM,
      text: 'Team Formation',
      disabled: !permissions.canManageTeams,
      hiddenInBreakpoints: ['xs', 'sm', 'md'],
    },
    {
      to: `/courses/${courseId}/grading`,
      icon: IconNames.ENDORSED,
      text: 'Grading',
      disabled: !permissions.canGrade,
      hasNotifications: true,
      hiddenInBreakpoints: ['xs', 'sm', 'md'],
    },
    {
      to: `/courses/${courseId}/gamesimulator`,
      icon: IconNames.CROWN,
      text: 'Game Simulator',
      disabled: !permissions.canUseGameSimulator,
      hiddenInBreakpoints: ['xs', 'sm', 'md'],
    },
    {
      to: `/courses/${courseId}/adminpanel`,
      icon: IconNames.SETTINGS,
      text: 'Admin Panel',
      disabled: !permissions.canManageCourse,
      hiddenInBreakpoints: ['xs', 'sm', 'md', 'lg'],
    },
  ];
};

export const getAcademyNavbarRightInfo = ({
  isEnrolledInACourse,
  courseId,
  role,
}: {
  isEnrolledInACourse: boolean;
  courseId?: number;
  role?: Role;
}): NavbarEntryInfo[] => [...getStaffNavlinkInfo({ courseId, role })];
