import { afterEach, describe, expect, test, vi } from 'vitest';

import { AssessmentStatuses, ProgressStatuses } from '../../commons/assessment/AssessmentTypes';
import { ColumnFields } from './GradingTypes';
import {
  backendParamsToProgressStatus,
  convertFilterToBackendParams,
  exportGradingCSV,
  paginationToBackendParams,
  unpublishedToBackendParams,
} from './GradingUtils';

afterEach(() => vi.unstubAllGlobals());

const submitted = AssessmentStatuses.submitted;

test.each([
  [false, false, submitted, 0, 1, ProgressStatuses.autograded],
  [true, false, AssessmentStatuses.attempting, 0, 1, AssessmentStatuses.attempting],
  [true, false, submitted, 0, 1, ProgressStatuses.submitted],
  [true, false, submitted, 1, 1, ProgressStatuses.graded],
  [true, true, submitted, 1, 1, ProgressStatuses.published],
])('progress of (%s, %s, %s, %i of %i) is %s', (manual, published, status, done, of, expected) => {
  expect(backendParamsToProgressStatus(manual, published, status, done, of)).toBe(expected);
});

describe('the filters sent to the backend', () => {
  test.each([
    [ColumnFields.assessmentName, { title: 'x' }],
    [ColumnFields.assessmentType, { type: 'x' }],
    [ColumnFields.studentName, { name: 'x' }],
    [ColumnFields.studentUsername, { username: 'x' }],
    [ColumnFields.groupName, { groupName: 'x' }],
    ['unknown', {}],
  ])('for the column %s are %o', (id, expected) => {
    expect(convertFilterToBackendParams({ id, value: 'x' })).toEqual(expected);
  });

  test.each([
    [ProgressStatuses.autograded, { isManuallyGraded: false }],
    [ProgressStatuses.published, { isGradingPublished: true, isFullyGraded: true }],
    [ProgressStatuses.graded, { isGradingPublished: false, isFullyGraded: true }],
    [ProgressStatuses.submitted, { isGradingPublished: false, isFullyGraded: false }],
    [ProgressStatuses.attempted, { isGradingPublished: false, status: 'attempted' }],
  ])('for the progress %s include %o', (value, expected) => {
    expect(convertFilterToBackendParams({ id: ColumnFields.progressStatus, value })).toMatchObject(
      expected,
    );
  });

  test('cover pages and ungraded work', () => {
    expect(paginationToBackendParams(2, 10)).toEqual({ offset: 20, pageSize: 10 });
    expect(unpublishedToBackendParams(true)).toEqual({});
    expect(unpublishedToBackendParams(false)).toEqual({
      status: submitted,
      isManuallyGraded: true,
      isGradingPublished: false,
    });
  });
});

test('exports the gradings as a CSV file', async () => {
  let blob: Blob | undefined;
  window.URL.createObjectURL = vi.fn(value => {
    blob = value as Blob;
    return 'blob:csv';
  });
  window.URL.revokeObjectURL = vi.fn();
  // jsdom does not take Vitest's window as the view of a mouse event
  vi.stubGlobal('MouseEvent', window.Event);

  exportGradingCSV(undefined);
  expect(blob).toBeUndefined();
  exportGradingCSV([{ assessmentName: 'Mission, one', studentName: 'Ada' } as any]);

  const [header, row] = (await blob!.text()).split('\n');
  expect(header).toContain('"Assessment Name","Student Name"');
  expect(row).toContain('"Mission, one","Ada"');
});
