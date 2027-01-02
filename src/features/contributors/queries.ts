import { createQueryKeys } from '@lukemorales/query-key-factory';

import { fetchContributors, fetchRepos } from './ContributorsGithubApi';
import type { Contributor, Repo } from './ContributorsTypes';

export const contributorsQueries = createQueryKeys('contributors', {
  repos: {
    queryKey: null,
    queryFn: async (): Promise<Repo[]> => {
      return fetchRepos();
    },
  },
  contributors: (repos: Repo[]) => ({
    queryKey: [repos.map(r => r.key).sort()],
    queryFn: async (): Promise<Contributor[][]> => {
      return fetchContributors(repos);
    },
  }),
});
