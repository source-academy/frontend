import {
  ANALYSIS_COMMAND_IDS,
  analysisCommands,
  type EditorCommandEffect,
  type EditorPosition,
} from '@sourceacademy/common-editor-commands';

import type { AnalysisProvider } from './analysisStore';
import type { EditorCommandsProvider } from './editorCommandsStore';

/**
 * The editor commands of an evaluator that answers the analysis requests of `common-autocomplete`
 * and declares no commands of its own: bring to the declaration, modify all occurrences, and
 * highlight the scope. It works as the evaluator does today, without a change.
 *
 * @param documentationUrlAt The page of the language's documentation for what is at a position, if
 * it has one: where a name that the program does not declare (a name of the language's library, a
 * keyword) is brought to.
 */
export function createAnalysisCommandsProvider(
  analysis: AnalysisProvider,
  documentationUrlAt: (position: EditorPosition) => string | undefined,
): EditorCommandsProvider {
  return {
    commands: analysisCommands(analysis.capabilities),
    mayOpenPage: (commandId, position) =>
      commandId === ANALYSIS_COMMAND_IDS.definition && documentationUrlAt(position) !== undefined,
    async run(commandId, code, cursor): Promise<EditorCommandEffect[]> {
      switch (commandId) {
        case ANALYSIS_COMMAND_IDS.definition: {
          const url = documentationUrlAt(cursor);
          const declaration = await analysis.definition(code, cursor);
          if (declaration) {
            return [{ type: 'moveCursor', position: declaration.start }];
          }
          return url ? [{ type: 'openUrl', url }] : [];
        }
        case ANALYSIS_COMMAND_IDS.occurrences: {
          const ranges = await analysis.occurrences(code, cursor);
          return [{ type: 'select', ranges }];
        }
        case ANALYSIS_COMMAND_IDS.scope: {
          const ranges = await analysis.scope(code, cursor);
          return [{ type: 'highlight', ranges }];
        }
        default:
          throw new Error(`The command "${commandId}" is not offered.`);
      }
    },
  };
}
