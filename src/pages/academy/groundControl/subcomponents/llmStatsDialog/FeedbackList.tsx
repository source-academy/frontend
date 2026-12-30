import { Card, Intent, Spinner, SpinnerSize, Tag } from '@blueprintjs/core';

import { getPrettyDate } from '../../../../../commons/utils/DateHelper';
import RatingStars from './RatingStars';

export type FeedbackEntry = {
  id: number;
  rating: number | null;
  body: string;
  user_name: string | null;
  question_id: number | null;
  inserted_at: string;
};

type Props = {
  feedback: FeedbackEntry[];
  loading: boolean;
  emptyMessage: string;
  getTaskLabel?: (questionId: number) => string;
};

function FeedbackList({ feedback, loading, emptyMessage, getTaskLabel }: Props) {
  if (loading) {
    return <Spinner size={SpinnerSize.SMALL} />;
  }
  if (feedback.length === 0) {
    return <p style={{ color: '#888', fontStyle: 'italic' }}>{emptyMessage}</p>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {feedback.map(f => (
        <Card key={f.id} style={{ padding: '10px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '4px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontWeight: 'bold' }}>{f.user_name ?? 'Deleted user'}</span>
              {f.question_id !== null && (
                <Tag minimal intent={Intent.PRIMARY} style={{ fontSize: '10px' }}>
                  {getTaskLabel ? getTaskLabel(f.question_id) : `Task ${f.question_id}`}
                </Tag>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <RatingStars rating={f.rating} />
              <span style={{ fontSize: '11px', color: '#888' }}>
                {getPrettyDate(f.inserted_at)}
              </span>
            </div>
          </div>
          <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{f.body}</p>
        </Card>
      ))}
    </div>
  );
}

export default FeedbackList;
