import { Navigate, useParams } from 'react-router';
import { usePermissions } from 'src/commons/hooks/usePermissions';
import { useSession } from 'src/commons/hooks/useSession';
import { assessmentTypeLink } from 'src/commons/utils/ParamParseHelper';

const notFoundPath = 'not-found';

// Rendered inside the course layout, which only renders its children once the session holds the
// course of the URL. Deciding the landing page here, and not in a route guard, means that it never
// reads the previous course's configuration when the user switches courses.
function IndexPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const { enableGame, assessmentConfigurations } = useSession();
  const { canManageCourse } = usePermissions();
  const coursePath = `/courses/${courseId}`;

  if (enableGame) {
    return <Navigate to={`${coursePath}/game`} replace />;
  }
  if (assessmentConfigurations && assessmentConfigurations.length > 0) {
    return (
      <Navigate
        to={`${coursePath}/${assessmentTypeLink(assessmentConfigurations[0].type)}`}
        replace
      />
    );
  }
  if (canManageCourse) {
    return <Navigate to={`${coursePath}/adminpanel`} replace />;
  }
  return <Navigate to={`${coursePath}/${notFoundPath}`} replace />;
}

export default IndexPage;
