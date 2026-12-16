import { useEffect } from 'react';

import { useTypeWarnings } from '../../features/conductor/typeWarningsStore';
import type { EditorHook } from './Editor';
import { typeWarningAnnotations } from './typeWarningAnnotations';
import { useActiveEvaluatorPath } from './useActiveAceMode';

/**
 * Shows the type warnings that the selected evaluator has published (a type check of the program
 * that does not stop it from running) as warnings in the gutter of the editor that holds the
 * program that was checked.
 */
const useTypeWarningsInEditor: EditorHook = ({ editorValue }, _outProps, reactAceRef) => {
  const published = useTypeWarnings(useActiveEvaluatorPath());
  useEffect(() => {
    const session = reactAceRef.current?.editor.session;
    if (!session) {
      return;
    }
    session.setAnnotations(typeWarningAnnotations(published, editorValue));
    return () => session.clearAnnotations();
  }, [reactAceRef, published, editorValue]);

  return {};
};

export default useTypeWarningsInEditor;
