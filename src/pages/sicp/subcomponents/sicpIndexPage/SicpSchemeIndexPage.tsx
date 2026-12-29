import { H2 } from '@blueprintjs/core';
import { useQuery } from '@tanstack/react-query';
import { queries } from 'src/queryKeys';

import SicpIndexPageWrapper from './SicpIndexPageWrapper';

type Props = {
  titleImageUrl?: string;
};

function SicpSchemeIndexPage({ titleImageUrl }: Props) {
  const { data: toc, isError: tocError } = useQuery(queries.sicp.tocScm);

  return (
    <SicpIndexPageWrapper
      toc={toc ?? []}
      tocError={tocError}
      routePrefix="/sicp"
      titleImageUrl={titleImageUrl ?? undefined}
      titleAlt="SICP"
      coverImageStyle={{ maxHeight: '400px', width: 'auto' }}
      titleNode={
        <>
          <H2>Structure and Interpretation of Computer Programs</H2>
          <p style={{ color: 'grey', marginTop: 0 }}>Second Edition</p>
        </>
      }
      contentHeading="Contents"
      contentHeadingStyle={{ paddingLeft: '2rem' }}
      showTopBreak={false}
    />
  );
}

export default SicpSchemeIndexPage;
