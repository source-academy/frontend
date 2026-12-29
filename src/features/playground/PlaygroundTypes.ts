import type { EditorTabState } from '../../commons/workspace/WorkspaceTypes';
import type { GitHubSaveInfo } from '../github/GitHubTypes';
import type { PersistenceFile } from '../persistence/PersistenceTypes';

export type ShareLinkState =
  | { status: 'idle' }
  | { status: 'generating' }
  | { status: 'ready'; url: string }
  | { status: 'failed' };

export type SavedProgram = {
  editorTabs: EditorTabState[];
  activeEditorTabIndex: number | null;
};

export type PlaygroundState = {
  readonly queryString?: string;
  readonly shareLink: ShareLinkState;
  readonly persistenceFile?: PersistenceFile;
  readonly githubSaveInfo: GitHubSaveInfo;
  /** The key of the program in the editor, or nothing if the next selection is to take it over. */
  readonly programKey?: string;
  /** The language that was selected for the program in the editor. */
  readonly programLanguageId?: string;
  /** Counts the replacements of the editor's program, so that a save in flight can tell. */
  readonly programRevision: number;
  /** The programs that are not in the editor, by key. */
  readonly savedPrograms: Record<string, SavedProgram>;
};
