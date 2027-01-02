import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import ControlBarVersionHistoryButton from '../controlBar/ControlBarVersionHistoryButton';
import VersionHistoryPanel from '../controlBar/VersionHistoryPanel';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { useAppSelector } from '../hooks/useAppSelector';
import { renameVersion } from './renameVersion';
import { versionQueries } from './versionQueries';
import WorkspaceActions from './WorkspaceActions';
import type { CodeVersion } from './WorkspaceTypes';

/** The versions of the answer to the question on the screen, once that is known. */
export function useVersionHistory(
  location: 'assessment' | 'grading',
  questionId: number | undefined,
) {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const courseId = useAppSelector(state => state.session.courseId);
  const currentCode = useAppSelector(state => {
    const { editorTabs, activeEditorTabIndex } = state.workspaces[location];
    return editorTabs[activeEditorTabIndex ?? 0]?.value ?? '';
  });
  const [isOpen, setIsOpen] = useState(false);
  const [chosenId, setChosenId] = useState<string>();

  const isAssessment = location === 'assessment';
  const {
    data: versions = [],
    isLoading,
    refetch,
  } = useQuery({
    ...versionQueries.list(courseId, questionId ?? 0),
    enabled: questionId !== undefined && (isOpen || isAssessment),
  });
  const selected = versions.find(({ id }) => id === chosenId) ?? versions.at(0);
  const { data: selectedCode = null, isFetching: isLoadingCode } = useQuery({
    ...versionQueries.code(courseId, questionId ?? 0, selected?.id ?? ''),
    enabled: isOpen && questionId !== undefined && selected !== undefined,
    staleTime: Infinity,
  });

  const open = () => {
    setChosenId(undefined);
    setIsOpen(true);
    if (isAssessment) {
      // The code in the editor becomes a version, too, and then the versions are fetched again
      dispatch(WorkspaceActions.saveVersion(location));
    } else if (questionId !== undefined) {
      refetch();
    }
  };

  const restore = ({ id, name, timestamp, code }: CodeVersion) =>
    dispatch(WorkspaceActions.restoreVersion(location, id, name, timestamp, code));

  const rename = (versionId: string, name: string) => {
    if (questionId !== undefined) {
      renameVersion(queryClient, { courseId, questionId, versionId }, name);
    }
  };

  const button = <ControlBarVersionHistoryButton onClick={open} key="version_history" />;

  const panel = (
    <VersionHistoryPanel
      versions={versions}
      currentCode={currentCode}
      isOpen={isOpen}
      isLoading={isLoading}
      selectedVersion={selected ?? null}
      selectedVersionCode={selectedCode}
      isLoadingCode={isLoadingCode}
      onClose={() => setIsOpen(false)}
      onSelectVersion={({ id }) => setChosenId(id)}
      onRestore={restore}
      onRename={rename}
    />
  );

  return { button, panel };
}
