import { Button, Icon, NonIdealState, Position, Spinner, SpinnerSize } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import { useEffect, useMemo, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import GradingText from 'src/commons/grading/GradingText';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { usePermissions } from 'src/commons/hooks/usePermissions';
import { useSession } from 'src/commons/hooks/useSession';
import { coursePaths } from 'src/commons/navigation/coursePaths';
import { getAllGradingOverviews } from 'src/commons/sagas/RequestsSaga';
import SimpleDropdown from 'src/commons/ui/SimpleDropdown';
import { numberRegExp } from 'src/features/academy/AcademyTypes';
import { GRADING_PAGE_SIZES } from 'src/features/grading/gradingTableParams';
import type { ColumnFilter, GradingOverview } from 'src/features/grading/GradingTypes';
import {
  convertFilterToBackendParams,
  exportGradingCSV,
  paginationToBackendParams,
  unpublishedToBackendParams,
} from 'src/features/grading/GradingUtils';
import classes from 'src/styles/Grading.module.scss';

import ContentDisplay from '../../../commons/ui/ContentDisplay';
import Flex from '../../../commons/ui/Flex';
import { convertParamToInt } from '../../../commons/utils/ParamParseHelper';
import { useGradingOverviewsQuery } from '../../../features/grading/hooks/useGradingOverviewsQuery';
import GradingSubmissionsTable from './subcomponents/GradingSubmissionsTable';
import GradingWorkspace from './subcomponents/GradingWorkspace';
import { useGradingTableParams } from './useGradingTableParams';

const groupOptions = [
  { value: true, label: 'my groups' },
  { value: false, label: 'all groups' },
];

const showOptions = [
  { value: false, label: 'unpublished' },
  { value: true, label: 'all' },
];

const pageSizeOptions = GRADING_PAGE_SIZES.map(size => ({ value: size, label: String(size) }));

function Grading() {
  const { courseId, group } = useSession();
  const { canManageCourse } = usePermissions();
  const params = useParams<{ submissionId: string; questionId: string }>();

  const defaultShowUserGroups = !canManageCourse && group !== null;

  const tableParams = useGradingTableParams();
  const {
    page,
    setPage,
    pageSize,
    setPageSize,
    showAllSubmissions,
    setShowAllSubmissions,
    sort,
    columnFilters,
  } = tableParams;
  const showUserGroups = tableParams.showUserGroups ?? defaultShowUserGroups;
  const setShowUserGroups = (value: boolean) =>
    tableParams.setShowUserGroups(value === defaultShowUserGroups ? undefined : value);
  // Text typed into the floating filters of the table
  const [cellFilters, setCellFilters] = useState<ColumnFilter[]>([]);
  const [animateRefresh, setAnimateRefresh] = useState(false); // for animation (becomes false on animation end)

  const accessToken = useAppSelector(state => state.session.accessToken);
  const refreshToken = useAppSelector(state => state.session.refreshToken);

  // Converts the filters into backend query parameters.
  const filterParams = useMemo(
    () =>
      Object.assign({}, ...[...columnFilters, ...cellFilters].map(convertFilterToBackendParams)),
    [columnFilters, cellFilters],
  );

  const {
    overviews: gradingOverviews,
    isError,
    isFetching,
    refetch,
  } = useGradingOverviewsQuery(
    {
      group: showUserGroups,
      publishedFilter: unpublishedToBackendParams(showAllSubmissions),
      pageParams: paginationToBackendParams(page, pageSize),
      filterParams,
      sortedBy: { sortBy: sort?.sortBy ?? '', sortDirection: sort?.direction ?? '' },
    },
    params.submissionId === undefined,
  );

  const submissions = useMemo<GradingOverview[]>(
    () =>
      gradingOverviews?.data.map(e =>
        !e.studentName
          ? {
              ...e,
              studentName: Array.isArray(e.studentNames)
                ? e.studentNames.join(', ')
                : e.studentNames,
            }
          : e,
      ) ?? [],
    [gradingOverviews],
  );

  const isPastLastPage =
    !isFetching && gradingOverviews?.data.length === 0 && gradingOverviews.count > 0;
  useEffect(() => {
    if (isPastLastPage) {
      setPage(0);
    }
  }, [isPastLastPage, setPage]);

  // If submissionId or questionId is defined but not numeric, redirect back to the Grading overviews page
  if (
    (params.submissionId && !params.submissionId?.match(numberRegExp)) ||
    (params.questionId && !params.questionId?.match(numberRegExp))
  ) {
    return <Navigate to={coursePaths(courseId).grading()} />;
  }

  const submissionId: number | null = convertParamToInt(params.submissionId);
  // default questionId is 0 (the first question)
  const questionId: number = convertParamToInt(params.questionId) || 0;

  /* Create a workspace to grade a submission. */
  if (submissionId !== null) {
    return <GradingWorkspace questionId={questionId} submissionId={submissionId} />;
  }

  /* Display either a loading screen or a table with overviews. */
  const loadingDisplay =
    isError && !isFetching ? (
      <NonIdealState
        className="Grading"
        description="Could not fetch the submissions."
        icon={IconNames.ERROR}
        action={<Button onClick={() => refetch()}>Retry</Button>}
      />
    ) : (
      <NonIdealState
        className="Grading"
        description="Fetching submissions..."
        icon={<Spinner size={SpinnerSize.LARGE} />}
      />
    );

  return (
    <ContentDisplay
      display={
        gradingOverviews === undefined ? (
          loadingDisplay
        ) : (
          <div className={classes['grading-table-wrapper']}>
            <Flex justifyContent="space-between">
              <Flex justifyContent="flex-start" style={{ columnGap: '1.5rem' }}>
                <GradingText style={{ fontSize: '1.125rem', opacity: 0.9 }}>
                  Submissions
                </GradingText>
                <Button
                  variant="minimal"
                  icon={IconNames.EXPORT}
                  onClick={() => {
                    const tokens = {
                      accessToken: accessToken!,
                      refreshToken: refreshToken!,
                    };
                    getAllGradingOverviews(tokens).then(resp => exportGradingCSV(resp?.data));
                  }}
                  className={classes['export-csv-btn']}
                >
                  Export to CSV
                </Button>
              </Flex>
            </Flex>
            <Flex justifyContent="flex-start" style={{ columnGap: '0.5rem', marginTop: '0.5rem' }}>
              <GradingText>Viewing</GradingText>
              <SimpleDropdown
                options={showOptions}
                selectedValue={showAllSubmissions}
                onClick={setShowAllSubmissions}
                popoverProps={{ position: Position.BOTTOM }}
                buttonProps={{ variant: 'minimal', endIcon: 'caret-down' }}
              />
              <GradingText>submissions from</GradingText>
              <SimpleDropdown
                options={groupOptions}
                selectedValue={showUserGroups}
                onClick={setShowUserGroups}
                popoverProps={{ position: Position.BOTTOM }}
                buttonProps={{ variant: 'minimal', endIcon: 'caret-down' }}
              />
              <GradingText>showing</GradingText>
              <SimpleDropdown
                options={pageSizeOptions}
                selectedValue={pageSize}
                onClick={setPageSize}
                popoverProps={{ position: Position.BOTTOM }}
                buttonProps={{ variant: 'minimal', endIcon: 'caret-down' }}
              />
              <GradingText>entries per page.</GradingText>
              <Button
                className={animateRefresh ? classes['grading-refresh-loop'] : ''}
                variant="minimal"
                style={{ padding: 0 }}
                onClick={() => {
                  refetch();
                  setAnimateRefresh(true);
                }}
                onAnimationEnd={e => setAnimateRefresh(false)}
                disabled={isFetching}
              >
                <Icon htmlTitle="Refresh" icon={IconNames.REFRESH} />
              </Button>
            </Flex>
            <GradingSubmissionsTable
              showAllSubmissions={showAllSubmissions}
              totalRows={gradingOverviews.count}
              pageSize={pageSize}
              submissions={submissions}
              isLoading={isFetching}
              onCellFiltersChange={setCellFilters}
            />
          </div>
        )
      }
      fullWidth
    />
  );
}

export const Component = Grading;

export default Grading;
