import { Ace, Range } from 'ace-builds';
import { useCallback, useEffect } from 'react';
import { useLocation } from 'react-router';
import { useAppDispatch } from 'src/commons/hooks/useAppDispatch';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { Links } from 'src/commons/utils/Constants';
import LanguageDirectoryActions from 'src/features/directory/LanguageDirectoryActions';
import PlaygroundCore from 'src/features/playground/PlaygroundCore';
import { selectLanguagePosition } from 'src/features/playground/selectLanguagePosition';

import { hashNamesLanguage, languageOfSnippetAt } from './snippetLanguage';
import { snippetShareHash } from './snippetShareHash';

type Props = {
  initialEditorValueHash?: string;
  prependLength?: number;
};

/** The editor of a snippet of the textbook, or of the chatbot. */
function SnippetPlayground({ initialEditorValueHash, prependLength }: Props) {
  const dispatch = useAppDispatch();
  const { pathname } = useLocation();
  const languageDirectory = useAppSelector(state => state.languageDirectory);
  // The effect below can change the language after the event-log session started, and the events
  // belong to that language, so each language has a session.
  const languagePosition = useAppSelector(selectLanguagePosition);

  // A snippet of the textbook whose link names no language runs in the language of its chapter.
  // The directory loads asynchronously, so this waits for it.
  const { languages } = languageDirectory;
  useEffect(() => {
    if (!initialEditorValueHash || hashNamesLanguage(initialEditorValueHash)) {
      return;
    }
    const language = languageOfSnippetAt(languages, pathname);
    if (language) {
      dispatch(LanguageDirectoryActions.setSelectedLanguage(language.id));
    }
  }, [dispatch, initialEditorValueHash, languages, pathname]);

  const foldPrepended = useCallback(
    (editor: Ace.Editor) => {
      const addFold = () => {
        editor.getSession().addFold('    ', new Range(1, 0, prependLength!, 0));
        editor.renderer.off('afterRender', addFold);
      };

      editor.renderer.on('afterRender', addFold);
    },
    [prependLength],
  );

  return (
    <PlaygroundCore
      workspaceLocation="sicp"
      hash={initialEditorValueHash}
      shareQueryString={
        Links.playground + '#' + snippetShareHash(initialEditorValueHash ?? '', languageDirectory)
      }
      isSicpShare
      sessionLanguage={languagePosition}
      onEditorLoad={prependLength ? foldPrepended : undefined}
      disableReplScrolling
    />
  );
}

export default SnippetPlayground;
