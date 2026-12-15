import LLMStatsTab from '../../../commons/adminStats/LLMStatsTab';
import ContentDisplay from '../../../commons/ui/ContentDisplay';

function LLMStatsPage() {
  return <ContentDisplay display={<LLMStatsTab />} fullWidth={false} />;
}

export const Component = LLMStatsPage;
