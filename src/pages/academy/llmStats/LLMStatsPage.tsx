import { Navigate, useParams } from 'react-router';
import { Role } from 'src/commons/application/ApplicationTypes';
import { useSession } from 'src/commons/hooks/useSession';

import LLMStatsTab from '../../../commons/adminStats/LLMStatsTab';
import ContentDisplay from '../../../commons/ui/ContentDisplay';

// Rendered inside the course layout, which only renders children once the session holds the
// URL's course, so role and enableLlmGrading always belong to the requested course.
function LLMStatsPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const { role, enableLlmGrading } = useSession();

  if (role !== Role.Admin || !enableLlmGrading) {
    return <Navigate to={`/courses/${courseId}/not-found`} replace />;
  }

  return <ContentDisplay display={<LLMStatsTab />} fullWidth={false} />;
}

export const Component = LLMStatsPage;
