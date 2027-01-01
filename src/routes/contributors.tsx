import { Elevation } from '@blueprintjs/core';
import { PageCard, PageWrapper } from 'src/commons/ui/page';

import ContributorsDetails from '../features/contributors/ContributorsDetails';
import ContributorsList from '../features/contributors/ContributorsList';

function ContributorsPage() {
  return (
    <PageWrapper>
      <PageCard elevation={Elevation.THREE}>
        <ContributorsDetails />
        <ContributorsList />
      </PageCard>
    </PageWrapper>
  );
}

export const Component = ContributorsPage;
