import {
  analysisCommands,
  type EditorCommandDescriptor,
  type EditorCommandEffect,
  type EditorPosition,
  toBindKey,
} from '@sourceacademy/common-editor-commands';
import { Range as AceRange } from 'ace-builds';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';

import { createAnalysisCommandsProvider } from '../../features/conductor/analysisCommands';
import { type AnalysisProvider, useAnalysisProvider } from '../../features/conductor/analysisStore';
import {
  type EditorCommandsProvider,
  useEditorCommandsProvider,
} from '../../features/conductor/editorCommandsStore';
import { useLanguageDocumentation } from '../../features/directory/useLanguageDocumentation';
import type { EditorHook } from './Editor';
import { keyBindings as coreKeyBindings } from './EditorHotkeys';
import { moveCursor } from './moveCursor';
import { useActiveEvaluatorPath } from './useActiveAceMode';
import { captureAnalysisRequest } from './useAnalysis';

type Token = { type: string; value: string } | null;

/** The page of the language's documentation for what is under the cursor, if it has one. */
function documentationUrl(languageDocsUrl: string | undefined, token: Token): string | undefined {
  if (!languageDocsUrl || token === null) {
    return undefined;
  }
  if (/\bsupport.function\b/.test(token.type) || /\bbuiltinconsts\b/.test(token.type)) {
    return `${languageDocsUrl}global.html#${token.value}`; // a builtin library name
  }
  if (/\bstorage.type\b/.test(token.type)) {
    return languageDocsUrl;
  }
  return undefined;
}

/** Whether the evaluator declares commands (as opposed to answering the analysis requests). */
function isDeclared(
  source: EditorCommandsProvider | AnalysisProvider,
): source is EditorCommandsProvider {
  return 'run' in source;
}

/** The keys that the editor's own commands use, which a language's commands may not take. */
const coreKeys = {
  win: new Set(Object.values(coreKeyBindings).map(binding => binding.win.toLowerCase())),
  mac: new Set(Object.values(coreKeyBindings).map(binding => binding.mac.toLowerCase())),
};

/**
 * The keys of a command that the editor may bind: those that are valid, and that no command of the
 * editor's own uses. A language suggests its keys and the editor decides.
 */
function bindableKeys(command: EditorCommandDescriptor): { win: string; mac: string } | undefined {
  const win: string[] = [];
  const mac: string[] = [];
  for (const key of command.keys) {
    const bound = toBindKey(key);
    if (coreKeys.win.has(bound.win.toLowerCase()) || coreKeys.mac.has(bound.mac.toLowerCase())) {
      console.warn(`The editor command "${command.id}" asks for ${key}, which the editor uses.`);
      continue;
    }
    win.push(bound.win);
    mac.push(bound.mac);
  }
  return win.length === 0 ? undefined : { win: win.join('|'), mac: mac.join('|') };
}

/**
 * The keyboard shortcuts that the selected language adds to the editor (see
 * `common-editor-commands`): bound for the commands that its evaluator declares, and removed when
 * another evaluator is selected. The editor needs no name of a language to know them.
 *
 * An evaluator that declares none but answers the analysis requests has the three commands of
 * those (see `createAnalysisCommandsProvider`).
 */
const useEditorCommands: EditorHook = (_inProps, _outProps, reactAceRef) => {
  const evaluatorPath = useActiveEvaluatorPath();
  const declared = useEditorCommandsProvider(evaluatorPath);
  const analysis = useAnalysisProvider(evaluatorPath);
  const documentation = useLanguageDocumentation();
  const documentationRef = useRef(documentation);
  useLayoutEffect(() => {
    documentationRef.current = documentation;
  }, [documentation]);

  const documentationUrlAt = useCallback(
    ({ line, character }: EditorPosition) => {
      const token = reactAceRef.current?.editor.session.getTokenAt(line, character) ?? null;
      return documentationUrl(documentationRef.current?.languageDocsUrl, token);
    },
    [reactAceRef],
  );

  // What the evaluator offers: the commands that it declares or, failing that, its analysis.
  const source = declared ?? analysis;
  const commands = useMemo(
    () => (declared ? declared.commands : analysis ? analysisCommands(analysis.capabilities) : []),
    [declared, analysis],
  );
  // A ref, so that the commands bound once still run with the current evaluator's.
  const sourceRef = useRef(source);
  useLayoutEffect(() => {
    sourceRef.current = source;
  }, [source]);

  // False once the editor has gone: an answer that comes then is for nothing.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // What a `highlight` effect marked, with the session that it was marked in.
  const markers = useRef<{ session: { removeMarker(id: number): void }; id: number }[]>([]);
  const clearMarkers = useCallback(() => {
    markers.current.forEach(({ session, id }) => session.removeMarker(id));
    markers.current = [];
  }, []);

  const run = useCallback(
    async (command: EditorCommandDescriptor) => {
      const editor = reactAceRef.current?.editor;
      if (!editor || !sourceRef.current) {
        return;
      }
      const request = captureAnalysisRequest(editor, sourceRef);
      const captured = request.provider!;
      const provider: EditorCommandsProvider = isDeclared(captured)
        ? captured
        : createAnalysisCommandsProvider(captured, documentationUrlAt);
      const selected = editor.getSelectionRange();
      const selection = selected.isEmpty()
        ? null
        : {
            start: { line: selected.start.row, character: selected.start.column },
            end: { line: selected.end.row, character: selected.end.column },
          };

      // The evaluator answers too late for a browser to let a page open a tab (it allows that for a
      // moment after a key press), so the tab is opened now, and either given the page or closed
      // when the answer is known.
      const mayOpenPage =
        command.opensPage && (provider.mayOpenPage?.(command.id, request.position) ?? true);
      const tab = mayOpenPage ? window.open('', '_blank') : null;

      let effects: EditorCommandEffect[];
      try {
        effects = await provider.run(command.id, request.code, request.position, selection);
      } catch (error) {
        console.warn(`The editor command "${command.id}" failed:`, error);
        tab?.close();
        return;
      }

      // The answer is for the editor as it was asked: not for what is there now, and not for an
      // editor that has gone.
      if (!mounted.current || reactAceRef.current?.editor !== editor || !request.isCurrent()) {
        tab?.close();
        return;
      }
      let opened = false;
      for (const effect of effects) {
        switch (effect.type) {
          case 'moveCursor':
            moveCursor(editor, { row: effect.position.line, column: effect.position.character });
            break;
          case 'select': {
            const editorSelection = editor.getSelection();
            effect.ranges.forEach(({ start, end }) =>
              editorSelection.addRange(
                new AceRange(start.line, start.character, end.line, end.character),
              ),
            );
            break;
          }
          case 'highlight':
            effect.ranges.forEach(({ start, end }) =>
              markers.current.push({
                session: editor.session,
                id: editor.session.addMarker(
                  new AceRange(start.line, start.character, end.line, end.character),
                  'ace_selection',
                  'text',
                ),
              }),
            );
            break;
          case 'openUrl':
            if (tab && !opened) {
              tab.location.href = effect.url;
            } else {
              // The tab could not be reserved (a blocked popup, say): try as it was done before.
              window.open(effect.url);
            }
            opened = true;
            break;
        }
      }
      if (!opened) {
        tab?.close();
      }
    },
    [reactAceRef, documentationUrlAt],
  );

  // The marks of a highlight last until the learner edits the code or moves the cursor, or another
  // evaluator is selected.
  useEffect(() => {
    const editor = reactAceRef.current?.editor;
    if (!editor) {
      return;
    }
    editor.on('change', clearMarkers);
    editor.on('changeSelection', clearMarkers);
    editor.on('changeSession', clearMarkers);
    return () => {
      editor.off('change', clearMarkers);
      editor.off('changeSelection', clearMarkers);
      editor.off('changeSession', clearMarkers);
      clearMarkers();
    };
  }, [reactAceRef, clearMarkers, source]);

  // Ace's own props bind commands once, when the editor mounts: these change with the evaluator.
  useEffect(() => {
    const editor = reactAceRef.current?.editor;
    if (!editor) {
      return;
    }
    const names: string[] = [];
    for (const command of commands) {
      const bindKey = bindableKeys(command);
      if (!bindKey) {
        continue;
      }
      const name = `language:${command.id}`;
      editor.commands.addCommand({ name, bindKey, exec: () => run(command) });
      names.push(name);
    }
    return () => names.forEach(name => editor.commands.removeCommand(name));
  }, [reactAceRef, commands, run]);

  return {};
};

export default useEditorCommands;
