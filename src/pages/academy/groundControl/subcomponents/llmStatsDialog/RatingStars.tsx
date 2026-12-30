import { Icon } from '@blueprintjs/core';
import { IconNames } from '@blueprintjs/icons';

type Props = {
  rating: number | null;
};

function RatingStars({ rating }: Props) {
  if (rating === null || rating === undefined) {
    return <span style={{ color: '#888' }}>N/A</span>;
  }
  return (
    <span>
      {Array.from({ length: 5 }, (_, i) => (
        <Icon
          key={i}
          icon={i < rating ? IconNames.STAR : IconNames.STAR_EMPTY}
          style={{ color: i < rating ? '#f5a623' : '#ccc' }}
          size={14}
        />
      ))}
    </span>
  );
}

export default RatingStars;
