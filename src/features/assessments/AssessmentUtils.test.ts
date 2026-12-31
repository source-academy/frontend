import { describe, expect, test } from 'vitest';

import { Role } from '../../commons/application/ApplicationTypes';
import {
  type AssessmentOverview,
  AssessmentStatuses,
} from '../../commons/assessment/AssessmentTypes';
import { canSaveAssessment } from './AssessmentUtils';

const overview = (status: AssessmentStatuses, closeAt: string) =>
  ({ status, closeAt }) as AssessmentOverview;

const open = overview(AssessmentStatuses.attempting, '2999-01-01');
const submitted = overview(AssessmentStatuses.submitted, '2999-01-01');
const closed = overview(AssessmentStatuses.attempting, '2000-01-01');

describe('canSaveAssessment', () => {
  test('lets a student save until they submit or the assessment closes', () => {
    expect(canSaveAssessment(Role.Student, open)).toBe(true);
    expect(canSaveAssessment(Role.Student, submitted)).toBe(false);
    expect(canSaveAssessment(Role.Student, closed)).toBe(false);
  });

  test.each([Role.Staff, Role.Admin])('always lets a user with role %s save', role => {
    expect(canSaveAssessment(role, submitted)).toBe(true);
    expect(canSaveAssessment(role, closed)).toBe(true);
  });
});
