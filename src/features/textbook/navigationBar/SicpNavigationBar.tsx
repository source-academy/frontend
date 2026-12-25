import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { getNext, getPrev } from 'src/features/sicp/TableOfContentsHelper';
import { queries } from 'src/queryKeys';

import { fetchSicpSearchData } from './autocomplete/query';
import SicpTextbookNavigationBar from './SicpTextbookNavigationBar';

function SicpNavigationBar() {
  const { section = '' } = useParams<{ section: string }>();
  const navigate = useNavigate();
  const { data: toc, isError: tocError, refetch: refetchToc } = useQuery(queries.sicp.tocJs);
  const { data: tocNavigation } = useQuery(queries.sicp.tocNavigationJs);

  return (
    <SicpTextbookNavigationBar
      section={section}
      onNavigate={destination => navigate(`/sicpjs/${destination}`)}
      getPrev={section => getPrev(tocNavigation ?? {}, section)}
      getNext={section => getNext(tocNavigation ?? {}, section)}
      queryKey="sicpSearchData"
      fetchSearchData={fetchSicpSearchData}
      toc={toc ?? []}
      tocError={tocError}
      onRetryToc={() => void refetchToc()}
    />
  );
}

export default SicpNavigationBar;
