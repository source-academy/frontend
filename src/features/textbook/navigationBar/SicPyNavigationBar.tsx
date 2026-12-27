import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { getNext, getPrev } from 'src/features/sicp/TableOfContentsHelper';
import { queries } from 'src/queryKeys';

import { fetchSicpySearchData } from './autocomplete/query';
import SicpTextbookNavigationBar from './SicpTextbookNavigationBar';

function SicPyNavigationBar() {
  const { section = '' } = useParams<{ section: string }>();
  const navigate = useNavigate();
  const { data: toc, isError: tocError, refetch: refetchToc } = useQuery(queries.sicp.tocPy);
  const { data: tocNavigation } = useQuery(queries.sicp.tocNavigationPy);

  return (
    <SicpTextbookNavigationBar
      section={section}
      onNavigate={destination => navigate(`/sicpy/${destination}`)}
      getPrev={section => getPrev(tocNavigation ?? {}, section)}
      getNext={section => getNext(tocNavigation ?? {}, section)}
      queryKey="sicpPySearchData"
      fetchSearchData={fetchSicpySearchData}
      toc={toc ?? []}
      tocError={tocError}
      onRetryToc={() => void refetchToc()}
    />
  );
}

export default SicPyNavigationBar;
