import { NonIdealState, Spinner } from '@blueprintjs/core';

function TextbookLoading() {
  return <NonIdealState title="Loading Content" icon={<Spinner />} />;
}

export default TextbookLoading;
