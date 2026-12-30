import {
  Button,
  Dialog,
  Divider,
  H3,
  Icon,
  type IconName,
  Intent,
  NumericInput,
  Position,
  Pre,
} from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactMdeProps } from 'react-mde';
import ReactMde from 'react-mde';
import { useStore } from 'react-redux';
import type { OverallState } from 'src/commons/application/ApplicationTypes';
import type { GradingAiCommentsPayload, Tokens } from 'src/commons/application/types/SessionTypes';
import type { AutogradingResult, LLMPrompt } from 'src/commons/assessment/AssessmentTypes';
import { useAppDispatch } from 'src/commons/hooks/useAppDispatch';
import { useAppSelector } from 'src/commons/hooks/useAppSelector';
import { useTokens } from 'src/commons/hooks/useTokens';
import { BRIEF_NOTIFICATION_TIMEOUT_MS } from 'src/commons/utils/notifications/notificationConstants';

import SessionActions from '../../../../commons/application/actions/SessionActions';
import NavigationPrompt from '../../../../commons/navigation/NavigationPrompt';
import { postGenerateComments } from '../../../../commons/sagas/RequestsSaga';
import ControlButton from '../../../../commons/ui/ControlButton';
import Markdown from '../../../../commons/ui/Markdown';
import { getPrettyDate } from '../../../../commons/utils/DateHelper';
import { showSimpleConfirmDialog } from '../../../../commons/utils/DialogHelper';
import {
  showSuccessMessage,
  showWarningMessage,
} from '../../../../commons/utils/notifications/NotificationsHelper';
import { convertParamToInt } from '../../../../commons/utils/ParamParseHelper';
import GradingCommentSelector from './GradingCommentSelector';
import LLMFeedbackButton from './LLMFeedbackButton';

type GradingSaveFunction = (
  submissionId: number,
  questionId: number,
  xpAdjustment: number | undefined,
  comments?: string,
  aiComments?: GradingAiCommentsPayload,
) => void;

type Props = {
  prompts: LLMPrompt[];
  answer_id: number;
  solution: number | string | null;
  assessmentId: number;
  questionId: number;
  submissionId: number;
  initialXp: number;
  xpAdjustment: number;
  maxXp: number;
  studentNames: string[];
  studentUsernames: string[];
  is_llm: boolean;
  comments: string;
  autoGradingStatus: string;
  autoGradingResults: AutogradingResult[];
  studentAnswer: string | null;
  graderName?: string;
  gradedAt?: string;
  ai_comments?: {
    comments: string[];
    selectedIndices: number[];
    selectedEdits: Record<number, string>;
    responseRevision?: string;
  };
};

const gradingEditorButtonClass = 'grading-editor-button';

type SelectedComment = {
  originalIndex: number;
  text: string;
  isEdited: boolean;
};

const normalizeCommentText = (text: string): string => text.replace(/^\n+/, '');

const hydrateSelectedComments = (
  sourceSuggestions: string[],
  persistedSelectedIndices: number[],
  persistedSelectedEdits: Record<number, string>,
): SelectedComment[] => {
  const validSelectedIndices = [...new Set(persistedSelectedIndices)]
    .filter(index => index >= 0 && index < sourceSuggestions.length)
    .sort((a, b) => a - b);

  return validSelectedIndices.map(index => {
    const original = normalizeCommentText(sourceSuggestions[index] ?? '');
    const text = normalizeCommentText(persistedSelectedEdits[index] ?? original);
    return {
      originalIndex: index,
      text,
      isEdited: text !== original,
    };
  });
};

const buildSelectionPayload = (selected: SelectedComment[], sourceSuggestions: string[]) => {
  const sorted = [...selected].sort((a, b) => a.originalIndex - b.originalIndex);
  const selectedIndices = sorted.map(comment => comment.originalIndex);
  const changedEdits: Record<number, string> = {};

  sorted.forEach(comment => {
    const original = normalizeCommentText(sourceSuggestions[comment.originalIndex] ?? '');
    if (comment.text !== original) {
      changedEdits[comment.originalIndex] = comment.text;
    }
  });

  return { selectedIndices, changedEdits };
};

const buildSelectionKey = (selected: SelectedComment[], sourceSuggestions: string[]) => {
  const payload = buildSelectionPayload(selected, sourceSuggestions);
  return JSON.stringify({
    selected_indices: payload.selectedIndices,
    edits: payload.changedEdits,
  });
};

/** The AI comments of an answer, as stored in the database. */
const getInitialAiState = (aiComments: Props['ai_comments']) => {
  const suggestions = aiComments?.comments || [];
  const selectedComments = hydrateSelectedComments(
    suggestions,
    aiComments?.selectedIndices || [],
    aiComments?.selectedEdits || {},
  );
  return {
    suggestions,
    selectedComments,
    selectionKey: buildSelectionKey(selectedComments, suggestions),
    responseRevision: aiComments?.responseRevision,
  };
};

function GradingEditor(props: Props) {
  const dispatch = useAppDispatch();
  const tokens = useTokens();
  const prompts = props.prompts ?? [];
  const hasPrompts = prompts.length > 0;
  const store = useStore<OverallState>();
  const isSaveInFlight = useAppSelector(state =>
    Boolean(state.session.savingGradings[`${props.submissionId}-${props.questionId}`]),
  );
  const isMountedRef = useRef(true);
  const aiCommentTextareaRefs = useRef<Record<number, HTMLTextAreaElement | null>>({});
  const { handleGradingSave, handleGradingSaveAndContinue, handleReautogradeAnswer } = useMemo(
    () =>
      ({
        handleGradingSave: (...args) => dispatch(SessionActions.submitGrading(...args)),
        handleGradingSaveAndContinue: (...args) =>
          dispatch(SessionActions.submitGradingAndContinue(...args)),
        handleReautogradeAnswer: (...args) => dispatch(SessionActions.reautogradeAnswer(...args)),
      }) satisfies {
        handleGradingSave: GradingSaveFunction;
        handleGradingSaveAndContinue: GradingSaveFunction;
        handleReautogradeAnswer: (submissionId: number, questionId: number) => void;
      },
    [dispatch],
  );

  /**
   * A potentially null string which defines the
   * result for the number XP input. This property being null
   * will show the hint text in the NumericInput. This property is a string
   * so as to allow input such as the '-' character.
   */
  const [xpAdjustmentInput, setXpAdjustmentInput] = useState<string | null>(
    props.xpAdjustment.toString(),
  );
  const [userText, setUserText] = useState(props.comments);
  /**
   * The selected tab for the react-mde editor (either 'write' or 'preview')
   */
  const [selectedTab, setSelectedTab] = useState<ReactMdeProps['selectedTab']>('write');

  const [initialAiState] = useState(() => getInitialAiState(props.ai_comments));
  const [suggestions, setSuggestions] = useState<string[]>(initialAiState.suggestions);
  const [selectedComments, setSelectedComments] = useState<SelectedComment[]>(
    initialAiState.selectedComments,
  );
  const [responseRevision, setResponseRevision] = useState(initialAiState.responseRevision);
  const persistedSelectionKey = useMemo(
    () => getInitialAiState(props.ai_comments).selectionKey,
    [props.ai_comments],
  );
  const [hasClickedGenerate, setHasClickedGenerate] = useState<boolean>(false);
  const [isViewLLMPromptOpen, setIsViewLLMPromptOpen] = useState<boolean>(false);
  //If generate comments button has been pressed
  const [hasGenerated, setHasGenerated] = useState<boolean>(suggestions.length > 0);

  const applyAiState = (aiState: ReturnType<typeof getInitialAiState>) => {
    setSuggestions(aiState.suggestions);
    // Lock the button if we already have comments for this submission
    setHasGenerated(aiState.suggestions.length > 0);
    setSelectedComments(aiState.selectedComments);
    setResponseRevision(aiState.responseRevision);
  };

  // A selection only applies to the response it was made on, so when the stored response is
  // replaced, show the new one. The XP and comments being edited are kept.
  const storedRevision = props.ai_comments?.responseRevision;
  const [lastStoredRevision, setLastStoredRevision] = useState(storedRevision);
  if (storedRevision !== lastStoredRevision) {
    setLastStoredRevision(storedRevision);
    if (storedRevision !== responseRevision) {
      applyAiState(getInitialAiState(props.ai_comments));
    }
  }

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const resetEditorState = () => {
    setXpAdjustmentInput(props.xpAdjustment.toString());
    setSelectedTab('write');
    setUserText(props.comments);
    applyAiState(getInitialAiState(props.ai_comments));
  };

  useEffect(() => {
    selectedComments.forEach(comment => {
      const textarea = aiCommentTextareaRefs.current[comment.originalIndex];
      if (!textarea) {
        return;
      }

      textarea.style.height = '0px';
      textarea.style.height = `${textarea.scrollHeight}px`;
    });
  }, [selectedComments]);

  const getLatestTokens = (): Tokens => {
    const { accessToken, refreshToken } = store.getState().session;
    if (accessToken && refreshToken) {
      return { accessToken, refreshToken };
    }
    return tokens;
  };

  const syncAiCommentsToStore = (
    selected: SelectedComment[],
    sourceSuggestions: string[],
    newResponseRevision: string | undefined,
  ) => {
    const latestGrading = store.getState().session.gradings[props.submissionId];
    if (!latestGrading) {
      return;
    }

    const { selectedIndices, changedEdits } = buildSelectionPayload(selected, sourceSuggestions);
    const updatedAnswers = latestGrading.answers.map(answer => {
      if (answer.question.id !== props.questionId) {
        return answer;
      }

      return {
        ...answer,
        ai_comments: {
          comments: sourceSuggestions,
          selectedIndices,
          selectedEdits: changedEdits,
          responseRevision: newResponseRevision,
        },
      };
    });

    dispatch(
      SessionActions.updateGrading(props.submissionId, {
        ...latestGrading,
        answers: updatedAnswers,
      }),
    );
  };

  const onToggleComment = (index: number) => {
    setSelectedComments(prev => {
      const alreadySelected = prev.some(comment => comment.originalIndex === index);
      if (alreadySelected) {
        return prev.filter(comment => comment.originalIndex !== index);
      }

      const original = suggestions[index] ?? '';
      return [
        ...prev,
        { originalIndex: index, text: normalizeCommentText(original), isEdited: false },
      ].sort((a, b) => a.originalIndex - b.originalIndex);
    });
  };

  const onSelectedCommentTextChange = (originalIndex: number, text: string) => {
    const normalizedText = normalizeCommentText(text);
    setSelectedComments(prev =>
      prev.map(comment => {
        if (comment.originalIndex !== originalIndex) {
          return comment;
        }
        const original = normalizeCommentText(suggestions[originalIndex] ?? '');
        return { ...comment, text: normalizedText, isEdited: normalizedText !== original };
      }),
    );

    window.requestAnimationFrame(() => {
      const textarea = aiCommentTextareaRefs.current[originalIndex];
      if (!textarea) {
        return;
      }

      textarea.style.height = '0px';
      textarea.style.height = `${textarea.scrollHeight}px`;
    });
  };

  /**
   * A custom icons provider. It uses a bulky mapping function
   * defined below.
   *
   * See {@link https://github.com/andrerpena/react-mde}
   */
  function blueprintIconProvider(name: string) {
    const blueprintIcon = mdeToBlueprintIconMapping(name);
    return <Icon icon={blueprintIcon.iconName} htmlTitle={blueprintIcon.title} />;
  }

  /**
   * Saves the grading and any changed AI comment selection atomically in a single request
   * ('Save Changes' and 'Save and Continue' buttons), after validating XP bounds.
   */
  const onSave = (saveAndContinue: boolean) => {
    if (isSaveInFlight || hasClickedGenerate) {
      return;
    }

    const newXpAdjustmentInput = convertParamToInt(xpAdjustmentInput || undefined) || undefined;
    const xp = props.initialXp + (newXpAdjustmentInput || 0);

    if (xp < 0 || xp > props.maxXp) {
      showWarningMessage(
        `XP ${xp.toString()} is out of bounds. Maximum xp is ${props.maxXp.toString()}.`,
      );
      return;
    }

    const currentSelectionKey = buildSelectionKey(selectedComments, suggestions);
    let aiCommentsPayload: GradingAiCommentsPayload | undefined;
    if (props.is_llm && suggestions.length > 0 && currentSelectionKey !== persistedSelectionKey) {
      if (selectedComments.some(comment => comment.text.trim() === '')) {
        showWarningMessage('Selected AI comments cannot be empty.');
        return;
      }

      const { selectedIndices, changedEdits } = buildSelectionPayload(
        selectedComments,
        suggestions,
      );
      aiCommentsPayload = {
        selectedIndices,
        edits: changedEdits,
        responseRevision,
      };
    }

    const save = saveAndContinue ? handleGradingSaveAndContinue : handleGradingSave;
    save(props.submissionId, props.questionId, newXpAdjustmentInput, userText, aiCommentsPayload);
  };

  const onClickReautogradeAnswer = async () => {
    const confirm = await showSimpleConfirmDialog({
      contents: (
        <>
          <p>Reautograde this answer?</p>
          <p>Note: manual adjustments will be reset to 0.</p>
        </>
      ),
      positiveLabel: 'Reautograde',
      positiveIntent: 'danger',
    });
    if (confirm) {
      handleReautogradeAnswer(props.submissionId, props.questionId);
    }
  };

  /**
   * Send a warning prompt that loading from a local draft
   * will overwrite any unsaved changes
   */
  const discardChanges = (): void => {
    if (isSaveInFlight || hasClickedGenerate) {
      return;
    }
    if (!checkHasUnsavedChanges() || window.confirm('This will reset the editor. Are you sure?')) {
      resetEditorState();
      showSuccessMessage('Discarded!', BRIEF_NOTIFICATION_TIMEOUT_MS);
    }
  };

  /**
   * Handles changes in the XP NumericInput, and updates the local State.
   *
   * @param valueAsNumber an unused parameter, as we use strings for the input. @see State
   * @param valueAsString a string that contains the input. To be parsed by another function.
   */
  const onXpAdjustmentInputChange = (valueAsNumber: number, valueAsString: string | null) => {
    setXpAdjustmentInput(valueAsString);
  };

  const checkHasUnsavedChanges = () => {
    const newXpAdjustmentInput = convertParamToInt(xpAdjustmentInput || undefined);
    const hasTextChanges = props.comments !== userText;
    const hasSelectionChanges =
      buildSelectionKey(selectedComments, suggestions) !== persistedSelectionKey;
    return props.xpAdjustment !== newXpAdjustmentInput || hasTextChanges || hasSelectionChanges;
  };

  const checkIsNewQuestion = () => {
    return props.gradedAt === undefined;
  };

  const generateMarkdownPreview = (markdown: string) =>
    Promise.resolve(
      <Markdown
        content={markdown}
        simplifiedAutoLink
        strikethrough
        tasklists
        openLinksInNewWindow
      />,
    );

  const copyComposedPromptToClipboard = () => {
    navigator.clipboard.writeText(
      prompts
        .map(prompt => {
          return `**${prompt.role} Prompt**\n\n${prompt.content}`;
        })
        .join('\n\n'),
    );
    showSuccessMessage('Composed prompt copied to clipboard!', 2000);
  };

  // Render
  const hasUnsavedChanges = checkHasUnsavedChanges();
  const isNewQuestion = checkIsNewQuestion();
  const saveButtonOpts = {
    intent: hasUnsavedChanges || isNewQuestion ? Intent.WARNING : Intent.NONE,
    minimal: !hasUnsavedChanges && !isNewQuestion,
    className: gradingEditorButtonClass,
  };
  const discardButtonOpts = {
    intent: hasUnsavedChanges ? Intent.DANGER : Intent.NONE,
    minimal: !hasUnsavedChanges,
    className: gradingEditorButtonClass,
  };
  const saveAndContinueButtonOpts = {
    intent: hasUnsavedChanges || isNewQuestion ? Intent.SUCCESS : Intent.NONE,
    minimal: !hasUnsavedChanges && !isNewQuestion,
    className: gradingEditorButtonClass,
  };
  const onTabChange = (tab: ReactMdeProps['selectedTab']) => setSelectedTab(tab);

  // Derived values
  const totalXp = props.initialXp + (convertParamToInt(xpAdjustmentInput || undefined) || 0);
  const xpPlaceholder = `${props.initialXp > 0 ? '-' : ''}${props.initialXp} to ${
    props.maxXp - props.initialXp
  }`;

  const handleGenerate = async (force: boolean = false) => {
    if (isSaveInFlight) {
      return;
    }

    if (force) {
      const confirm = await showSimpleConfirmDialog({
        contents: (
          <>
            <p>Are you sure? Doing so will result in the previous prompt results being lost.</p>
            <p>
              <b>Note: This will incur additional LLM token costs.</b>
            </p>
          </>
        ),
        positiveLabel: 'Re-generate',
        positiveIntent: Intent.DANGER,
      });

      if (
        !confirm ||
        store.getState().session.savingGradings[`${props.submissionId}-${props.questionId}`]
      ) {
        return;
      }
    }

    setHasClickedGenerate(true);

    try {
      const resp = await postGenerateComments(getLatestTokens(), props.answer_id);

      if (resp && resp.comments) {
        syncAiCommentsToStore([], resp.comments, resp.responseRevision);
        if (isMountedRef.current) {
          setSuggestions(resp.comments);
          setHasGenerated(true);
          setSelectedComments([]);
          setResponseRevision(resp.responseRevision);
        }

        showSuccessMessage(force ? 'Comments re-generated!' : 'Comments generated!');
      }
    } catch {
      showWarningMessage('Failed to generate comments. Please try again.');
    } finally {
      if (isMountedRef.current) {
        setHasClickedGenerate(false);
      }
    }
  };

  return (
    <div className="GradingEditor">
      <NavigationPrompt
        when={!isSaveInFlight && hasUnsavedChanges}
        message={'You have unsaved changes. Are you sure you want to leave?'}
      />

      <div className="grading-editor-header">
        <H3>
          Currently Grading:
          <br />
          {props.studentNames.map((name, index) => (
            <div key={index}>
              <span>
                {name} ({props.studentUsernames[index]})
              </span>
              <br />
            </div>
          ))}
        </H3>
      </div>
      {props.solution !== null ? (
        <div className="grading-editor-marking-scheme">
          <Pre>{props.solution.toString()} </Pre>
        </div>
      ) : null}

      <div className="grading-editor-container">
        <div className="grading-editor-xp">
          <div className="autograder-xp">
            <div>Autograder XP:</div>
            <div>
              {`${props.initialXp} / ${props.maxXp}`}{' '}
              <Button
                icon="refresh"
                size="small"
                variant="minimal"
                onClick={onClickReautogradeAnswer}
              />
            </div>
          </div>
          <div className="xp-adjustment">
            <div>XP adjustment:</div>
            <div>
              <NumericInput
                className="adjustment-input"
                onValueChange={onXpAdjustmentInputChange}
                value={xpAdjustmentInput || ''}
                buttonPosition={Position.RIGHT}
                fill
                placeholder={xpPlaceholder}
                intent={totalXp < 0 || totalXp > props.maxXp ? Intent.DANGER : Intent.NONE}
                min={0 - props.initialXp}
                max={props.maxXp > props.initialXp ? props.maxXp - props.initialXp : undefined}
                stepSize={50}
                minorStepSize={25}
                majorStepSize={100}
              />
            </div>
          </div>
          <div className="final-xp">
            <div>Final XP:</div>
            <div>{`${totalXp} / ${props.maxXp}`}</div>
          </div>
        </div>
      </div>

      {props.is_llm && (
        <>
          {hasPrompts && (
            <Dialog
              title="Full Composed LLM Prompt"
              icon={IconNames.WRENCH}
              isOpen={isViewLLMPromptOpen}
              onClose={() => setIsViewLLMPromptOpen(false)}
            >
              <div className="llm-prompt-dialog">
                <div className="forenote-section">
                  <span className="forenote">
                    <b>Note:</b> The titles here are provided merely to distinguish the different
                    sections. They are not included in the final prompt.
                  </span>
                  <Button
                    onClick={() => {
                      copyComposedPromptToClipboard();
                    }}
                  >
                    <Icon icon={IconNames.Clipboard} />
                  </Button>
                </div>
                {prompts.map(prompt => {
                  return (
                    <>
                      <H3>{prompt.role} Level Prompt</H3>
                      <Divider />
                      {prompt.content}
                    </>
                  );
                })}
              </div>
            </Dialog>
          )}
          <div style={{ marginBottom: '10px' }}>
            <GradingCommentSelector
              onToggle={onToggleComment}
              isLoading={hasClickedGenerate}
              comments={suggestions}
              selectedIndices={selectedComments.map(comment => comment.originalIndex)}
            />
            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem' }}>
              {hasPrompts && (
                <Button
                  onClick={async () => {
                    setIsViewLLMPromptOpen(true);
                  }}
                >
                  View Prompt
                </Button>
              )}

              {hasPrompts && (
                <Button
                  intent={hasGenerated ? Intent.NONE : Intent.PRIMARY}
                  loading={hasClickedGenerate}
                  disabled={hasClickedGenerate || isSaveInFlight}
                  onClick={() => handleGenerate(hasGenerated)}
                >
                  {hasGenerated ? 'Re-generate Comments' : 'Generate Comments'}
                </Button>
              )}

              <LLMFeedbackButton
                tokens={tokens}
                assessmentId={props.assessmentId}
                questionId={props.questionId}
              />
            </div>
          </div>
        </>
      )}

      <div
        className={`react-mde-parent grading-editor-writing-surface${
          selectedComments.length > 0 ? ' with-ai-comments' : ''
        }`}
      >
        <ReactMde
          value={userText}
          onChange={setUserText}
          selectedTab={selectedTab}
          onTabChange={onTabChange}
          generateMarkdownPreview={generateMarkdownPreview}
          minEditorHeight={200}
          maxEditorHeight={1000}
          minPreviewHeight={240}
          getIcon={blueprintIconProvider}
        />

        {selectedComments.length > 0 && (
          <div className="grading-editor-ai-comment-blocks">
            {selectedComments
              .slice()
              .sort((a, b) => a.originalIndex - b.originalIndex)
              .map(comment => (
                <textarea
                  className="grading-editor-ai-comment-input"
                  aria-label={`AI comment ${comment.originalIndex + 1}`}
                  ref={node => {
                    aiCommentTextareaRefs.current[comment.originalIndex] = node;
                  }}
                  key={comment.originalIndex}
                  value={comment.text}
                  onChange={event =>
                    onSelectedCommentTextChange(comment.originalIndex, event.target.value)
                  }
                  rows={1}
                  style={{
                    resize: 'none',
                    margin: 0,
                    display: 'block',
                    width: '100%',
                    overflow: 'hidden',
                  }}
                />
              ))}
          </div>
        )}
      </div>

      {selectedTab === 'write' && (
        <div className="grading-editor-draft-buttons">
          <div className="grading-editor-save-button">
            <ControlButton
              label="Save Changes"
              icon={IconNames.FLOPPY_DISK}
              onClick={() => onSave(false)}
              options={saveButtonOpts}
              isDisabled={isSaveInFlight || hasClickedGenerate}
            />
          </div>
          <div className="grading-editor-discard-button">
            <ControlButton
              label="Discard Changes"
              icon={IconNames.TRASH}
              onClick={discardChanges}
              options={discardButtonOpts}
              isDisabled={isSaveInFlight || hasClickedGenerate}
            />
          </div>
        </div>
      )}
      <div className="grading-editor-save-continue-button">
        <ControlButton
          label="Save and Continue"
          icon={IconNames.UPDATED}
          onClick={() => onSave(true)}
          options={saveAndContinueButtonOpts}
          isDisabled={isSaveInFlight || hasClickedGenerate}
        />
      </div>
      {props.graderName && props.gradedAt && (
        <>
          <Divider />
          <div className="grading-editor-last-graded-details">
            Last edited by <b>{props.graderName}</b> on {getPrettyDate(props.gradedAt)}
          </div>
        </>
      )}
    </div>
  );
}

const mdeToBlueprintIconMap: Readonly<Record<string, readonly [IconName, string?]>> = {
  header: [IconNames.HEADER, 'Header Styles'],
  bold: [IconNames.BOLD, 'Bold'],
  italic: [IconNames.ITALIC, 'Italic'],
  strikethrough: [IconNames.STRIKETHROUGH, 'Strikethrough'],
  link: [IconNames.LINK, 'Link'],
  quote: [IconNames.CITATION, 'Quote'],
  code: [IconNames.CODE, 'Monospaced'],
  image: [IconNames.MEDIA, 'Image'],
  'unordered-list': [IconNames.UNGROUP_OBJECTS, 'Bullets'],
  'ordered-list': [IconNames.NUMBERED_LIST, 'Numbering'],
  'checked-list': [IconNames.SQUARE, 'Checkboxes'],
} as const;

/**
 * Maps react-mde icon names to blueprintjs counterparts
 * to reduce the number of dependencies on icons and
 * keep a more consistent look
 *
 * Also, generate a HTML title for the icon to be shown on mouse hover
 *
 * By default, react-mde would use FontAwesome5 icons if this
 * icon mapping is not provided
 */
const mdeToBlueprintIconMapping = (name: string): { iconName: IconName; title?: string } => {
  switch (name) {
    case 'header':
    case 'bold':
    case 'italic':
    case 'strikethrough':
    case 'link':
    case 'quote':
    case 'code':
    case 'image':
    case 'unordered-list':
    case 'ordered-list':
    case 'checked-list': {
      const [iconName, title] = mdeToBlueprintIconMap[name];
      return { iconName, title };
    }
    default:
      // For unknown icons, a question mark icon is returned
      return {
        iconName: IconNames.HELP,
      };
  }
};

export default GradingEditor;
