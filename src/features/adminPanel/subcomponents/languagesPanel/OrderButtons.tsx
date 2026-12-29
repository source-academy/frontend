import { Button, ButtonGroup } from '@blueprintjs/core';

type Props = {
  label: string;
  onUp: () => void;
  onDown: () => void;
  onRemove?: () => void;
};

function OrderButtons({ label, onUp, onDown, onRemove }: Props) {
  return (
    <ButtonGroup>
      <Button variant="minimal" icon="arrow-up" aria-label={`Move ${label} up`} onClick={onUp} />
      <Button
        variant="minimal"
        icon="arrow-down"
        aria-label={`Move ${label} down`}
        onClick={onDown}
      />
      {onRemove && (
        <Button variant="minimal" icon="cross" aria-label={`Remove ${label}`} onClick={onRemove} />
      )}
    </ButtonGroup>
  );
}

export default OrderButtons;
