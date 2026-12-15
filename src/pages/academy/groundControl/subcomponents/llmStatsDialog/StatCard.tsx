import { Card } from '@blueprintjs/core';

type Props = {
  label: string;
  value: string | number;
};

function StatCard({ label, value }: Props) {
  return (
    <Card style={{ flex: 1, textAlign: 'center', padding: '12px', minWidth: '140px' }}>
      <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#2965cc' }}>{value}</div>
      <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>{label}</div>
    </Card>
  );
}

export default StatCard;
