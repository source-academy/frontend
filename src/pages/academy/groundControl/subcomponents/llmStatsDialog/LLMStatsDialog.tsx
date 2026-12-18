import {
  Button,
  Card,
  Dialog,
  DialogBody,
  Divider,
  H3,
  H4,
  H5,
  Icon,
  NonIdealState,
  Spinner,
  SpinnerSize,
} from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTokens } from 'src/commons/hooks/useTokens';

import {
  getLLMAssessmentStats,
  getLLMFeedback,
  getLLMQuestionStats,
} from '../../../../../commons/sagas/RequestsSaga';
import type { FeedbackEntry } from './FeedbackList';
import FeedbackList from './FeedbackList';
import StatCard from './StatCard';

type QuestionStat = {
  question_id: number;
  display_order: number;
  total_uses: number;
  unique_submissions: number;
  unique_users: number;
};

type AssessmentStats = {
  total_uses: number;
  unique_submissions: number;
  unique_users: number;
  questions: QuestionStat[];
  llm_total_cost?: string | number;
  llm_total_input_tokens?: number;
  llm_total_output_tokens?: number;
  llm_total_cached_tokens?: number;
};

type QuestionDetailStats = {
  total_uses: number;
  unique_submissions: number;
  unique_users: number;
};

// =====================
// Main Dialog Component
// =====================
type Props = {
  isOpen: boolean;
  onClose: () => void;
  assessmentId: number;
  assessmentTitle: string;
  //for cost tracking
  llmTotalInputTokens?: number;
  llmTotalOutputTokens?: number;
  llmTotalCachedTokens?: number;
  llmTotalCost?: string | number;
};

function LLMStatsDialog({
  isOpen,
  onClose,
  assessmentId,
  assessmentTitle,
  llmTotalInputTokens,
  llmTotalOutputTokens,
  llmTotalCachedTokens,
  llmTotalCost,
}: Props) {
  // useTokens returns a new object on every render, so depend on the token strings instead
  const { accessToken, refreshToken } = useTokens();

  // Assessment-level state; null until fetched for the current assessment, and reset on close
  const [assessmentData, setAssessmentData] = useState<{
    assessmentId: number;
    stats: AssessmentStats | null;
    feedback: FeedbackEntry[];
    feedbackError: boolean;
  } | null>(null);
  const currentAssessmentData =
    assessmentData?.assessmentId === assessmentId ? assessmentData : null;
  const stats = currentAssessmentData?.stats ?? null;
  const feedback = currentAssessmentData?.feedback ?? [];
  const feedbackError = currentAssessmentData?.feedbackError ?? false;
  const loading = isOpen && currentAssessmentData === null;
  const feedbackLoading = loading;

  // Task (question) drill-down state
  const [selectedQuestionState, setSelectedQuestionState] = useState<{
    assessmentId: number;
    question: QuestionStat;
  } | null>(null);
  const selectedQuestion =
    selectedQuestionState?.assessmentId === assessmentId ? selectedQuestionState.question : null;
  const selectedQuestionId = selectedQuestion?.question_id ?? null;

  const [questionData, setQuestionData] = useState<{
    assessmentId: number;
    questionId: number;
    stats: QuestionDetailStats | null;
    feedback: FeedbackEntry[];
    feedbackError: boolean;
  } | null>(null);
  const currentQuestionData =
    selectedQuestion !== null &&
    questionData?.assessmentId === assessmentId &&
    questionData?.questionId === selectedQuestion.question_id
      ? questionData
      : null;
  const questionDetail = currentQuestionData?.stats ?? null;
  const questionFeedback = currentQuestionData?.feedback ?? [];
  const questionFeedbackError = currentQuestionData?.feedbackError ?? false;
  const questionLoading = isOpen && selectedQuestion !== null && currentQuestionData === null;
  const questionFeedbackLoading = questionLoading;

  const questionDisplayOrderById = useMemo(() => {
    const map = new Map<number, number>();
    stats?.questions.forEach(q => map.set(q.question_id, q.display_order));
    return map;
  }, [stats]);

  // Fetch assessment-level stats + feedback while the dialog is open
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    let isCancelled = false;
    const tokens = { accessToken, refreshToken };
    Promise.all([
      getLLMAssessmentStats(tokens, assessmentId).catch(() => null),
      getLLMFeedback(tokens, assessmentId).catch(() => null),
    ]).then(([statsData, feedbackData]) => {
      if (!isCancelled) {
        setAssessmentData({
          assessmentId,
          stats: statsData,
          feedback: feedbackData ?? [],
          feedbackError: feedbackData === null,
        });
      }
    });
    return () => {
      isCancelled = true;
    };
  }, [isOpen, assessmentId, accessToken, refreshToken]);

  // Fetch task-level stats + feedback while drilled into a specific question;
  // cancels automatically on Back, selecting another task, closing, or unmount
  useEffect(() => {
    if (!isOpen || selectedQuestionId === null) {
      return;
    }
    let isCancelled = false;
    const tokens = { accessToken, refreshToken };
    Promise.all([
      getLLMQuestionStats(tokens, assessmentId, selectedQuestionId).catch(() => null),
      getLLMFeedback(tokens, assessmentId, selectedQuestionId).catch(() => null),
    ]).then(([qStats, qFeedback]) => {
      if (!isCancelled) {
        setQuestionData({
          assessmentId,
          questionId: selectedQuestionId,
          stats: qStats,
          feedback: qFeedback ?? [],
          feedbackError: qFeedback === null,
        });
      }
    });
    return () => {
      isCancelled = true;
    };
  }, [isOpen, assessmentId, selectedQuestionId, accessToken, refreshToken]);

  const handleClose = () => {
    setAssessmentData(null);
    setSelectedQuestionState(null);
    setQuestionData(null);
    onClose();
  };

  // Drill into a specific task
  const handleSelectQuestion = useCallback(
    (question: QuestionStat) => {
      setSelectedQuestionState({ assessmentId, question });
      setQuestionData(null);
    },
    [assessmentId],
  );

  const handleBackToAssessment = useCallback(() => {
    setSelectedQuestionState(null);
    setQuestionData(null);
  }, []);

  return (
    <Dialog
      icon={IconNames.CHART}
      isOpen={isOpen}
      onClose={handleClose}
      title={`LLM Statistics — ${assessmentTitle}`}
      canOutsideClickClose
      style={{ width: '700px', maxHeight: '80vh' }}
    >
      <DialogBody style={{ maxHeight: '70vh', overflowY: 'auto' }}>
        {loading ? (
          <NonIdealState
            description="Loading statistics..."
            icon={<Spinner size={SpinnerSize.LARGE} />}
          />
        ) : !stats ? (
          <NonIdealState description="Failed to load statistics" icon={IconNames.ERROR} />
        ) : selectedQuestion ? (
          // ============ Task (Question) Detail View ============
          <div>
            <Button
              icon={IconNames.ARROW_LEFT}
              minimal
              onClick={handleBackToAssessment}
              style={{ marginBottom: '12px' }}
            >
              Back to assessment
            </Button>
            <H3>Task {selectedQuestion.display_order}</H3>
            <Divider />

            {questionLoading ? (
              <Spinner size={SpinnerSize.STANDARD} />
            ) : questionDetail ? (
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }}>
                <StatCard label="Total Uses" value={questionDetail.total_uses} />
                <StatCard label="Unique Submissions" value={questionDetail.unique_submissions} />
                <StatCard label="Unique Users" value={questionDetail.unique_users} />
              </div>
            ) : (
              <NonIdealState description="No data for this task" icon={IconNames.SEARCH} />
            )}

            {/* Task-specific feedback */}
            <Divider style={{ margin: '16px 0' }} />
            <H4>Task Feedback</H4>
            <FeedbackList
              feedback={questionFeedback}
              loading={questionFeedbackLoading}
              emptyMessage={
                questionFeedbackError
                  ? 'Failed to load feedback for this task.'
                  : 'No feedback received for this task.'
              }
              getTaskLabel={() => `Task ${selectedQuestion.display_order}`}
            />
          </div>
        ) : (
          // ============ Assessment Overview ============
          <div>
            {/* Summary Stats */}
            <H5>Overview</H5>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }}>
              <StatCard label="Total Uses" value={stats.total_uses} />
              <StatCard label="Unique Submissions" value={stats.unique_submissions} />
              <StatCard label="Unique Users" value={stats.unique_users} />
            </div>

            <Divider style={{ margin: '20px 0' }} />

            {/* LLM Usage & Cost */}
            <H5>LLM Usage & Cost</H5>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '24px' }}>
              <Card
                style={{
                  flex: 1,
                  textAlign: 'center',
                  padding: '12px',
                  minWidth: '140px',
                  borderTop: '3px solid #0F9960',
                }}
              >
                <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#0F9960' }}>
                  {/* Read from stats first, fallback to props, then 0 */}
                  {`$${parseFloat(String(stats.llm_total_cost ?? llmTotalCost ?? 0)).toFixed(4)}`}
                </div>
                <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
                  Total Cost (SGD)
                </div>
              </Card>
              <StatCard
                label="Standard Input"
                value={(stats.llm_total_input_tokens ?? llmTotalInputTokens ?? 0).toLocaleString()}
              />
              <StatCard
                label="Cached (Saved)"
                value={(
                  stats.llm_total_cached_tokens ??
                  llmTotalCachedTokens ??
                  0
                ).toLocaleString()}
              />
              <StatCard
                label="Output Tokens"
                value={(
                  stats.llm_total_output_tokens ??
                  llmTotalOutputTokens ??
                  0
                ).toLocaleString()}
              />
            </div>

            {/* Task List */}
            <Divider style={{ margin: '16px 0' }} />
            <H4>Tasks</H4>
            {stats.questions.length === 0 ? (
              <p style={{ color: '#888', fontStyle: 'italic' }}>
                No LLM usage data for any tasks yet.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {stats.questions.map(q => (
                  <Card
                    key={q.question_id}
                    interactive
                    onClick={() => handleSelectQuestion(q)}
                    style={{
                      padding: '10px 14px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <strong>Task {q.display_order}</strong>
                      <div style={{ fontSize: '12px', color: '#666', marginTop: '2px' }}>
                        {q.total_uses} uses &middot; {q.unique_submissions} submissions &middot;{' '}
                        {q.unique_users} users
                      </div>
                    </div>
                    <Icon icon={IconNames.CHEVRON_RIGHT} />
                  </Card>
                ))}
              </div>
            )}

            {/* Assessment-level Feedback */}
            <Divider style={{ margin: '16px 0' }} />
            <H4>Feedback</H4>
            <FeedbackList
              feedback={feedback}
              loading={feedbackLoading}
              emptyMessage={
                feedbackError
                  ? 'Failed to load feedback for this assessment.'
                  : 'No feedback received for this assessment.'
              }
              getTaskLabel={questionId => {
                const displayOrder = questionDisplayOrderById.get(questionId);
                return displayOrder ? `Task ${displayOrder}` : `Task ${questionId}`;
              }}
            />
          </div>
        )}
      </DialogBody>
    </Dialog>
  );
}

export default LLMStatsDialog;
