import { useEffect } from 'react';

import { getRunPrepend, useTypeWarnings } from '../../features/conductor/typeWarningsStore';
import type { EditorHook } from './Editor';
import { typeWarningAnnotations } from './typeWarningAnnotations';
import { useActiveEvaluatorPath } from './useActiveAceMode';

/**
 * Shows the type warnings that the selected evaluator has published (a type check of the program
 * that does not stop it from running) as warnings in the gutter of the editor that holds the
 * program that was checked. It compares with the text of the session that is shown, so a switch to
 * another file, and an edit, take the warnings away (and a switch back brings them back).
 */
const useTypeWarningsInEditor: EditorHook = (_inProps, _outProps, reactAceRef) => {
  const published = useTypeWarnings(useActiveEvaluatorPath());

  useEffect(() => {
    const editor = reactAceRef.current?.editor;
    if (!editor) {
      return;
    }
    const show = () => {
      editor.session.setAnnotations(
        typeWarningAnnotations(published, editor.session.getValue(), getRunPrepend()),
      );
    };
    show();
    editor.on('changeSession', show);
    editor.on('change', show);
    return () => {
      editor.off('changeSession', show);
      editor.off('change', show);
      editor.session.clearAnnotations();
    };
  }, [reactAceRef, published]);

  return {};
};

export default useTypeWarningsInEditor;
