import { useAppSelector } from 'src/commons/hooks/useAppSelector';

/**
 * False only for an evaluator that the language directory marks with `replInput: false`: it keeps
 * nothing between runs and entries, so the REPL shows output but takes no input.
 */
export function useHasReplInput(): boolean {
  return useAppSelector(state => {
    const { selectedLanguageId, selectedEvaluatorId, languageMap } = state.languageDirectory;
    const evaluator = languageMap[selectedLanguageId ?? '']?.evaluators.find(
      ({ id }) => id === selectedEvaluatorId,
    );
    // The field is not in the types of the directory version that the frontend depends on.
    return (evaluator as { replInput?: boolean } | undefined)?.replInput !== false;
  });
}
