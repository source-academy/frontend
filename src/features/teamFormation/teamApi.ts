import { cloneDeep } from 'lodash-es';
import { store } from 'src/commons/application/store';
import type { AssessmentOverview } from 'src/commons/assessment/AssessmentTypes';
import {
  mockBulkUploadTeam,
  mockCreateTeam,
  mockDeleteTeam,
  mockFetchTeamFormationOverview,
  mockUpdateTeam,
} from 'src/commons/mocks/TeamFormationMocks';
import { mockFetchStudents } from 'src/commons/mocks/UserMocks';
import Constants from 'src/commons/utils/Constants';

import * as api from './api';
import type { Student, TeamFormationOverview } from './schemas';
import type { OptionType } from './TeamFormationForm';

// The requests of the team pages, or their mocks when there is no backend.

type Assessment = Pick<AssessmentOverview, 'id' | 'title' | 'type'>;

const mockToken = () => store.getState().session.accessToken ?? '';

export const fetchTeams = async (): Promise<TeamFormationOverview[]> =>
  Constants.useBackend
    ? api.getTeams()
    : // A later change to the mock data must not change what was fetched before
      cloneDeep(mockFetchTeamFormationOverview(mockToken(), false) ?? []);

export const fetchStudents = async (): Promise<Student[]> =>
  Constants.useBackend ? api.getStudents() : (mockFetchStudents(mockToken()) ?? []);

export const createTeams = async ({ id, title, type }: Assessment, teams: OptionType[][]) =>
  Constants.useBackend
    ? api.createTeams(id, teams)
    : mockCreateTeam(mockToken(), id, title, type, teams);

export const uploadTeams = async (
  { id, title, type }: Assessment,
  file: File,
  students: Student[] | undefined,
) =>
  Constants.useBackend
    ? api.uploadTeams(id, file, students)
    : mockBulkUploadTeam(mockToken(), id, title, type, file);

export const updateTeam = async (
  teamId: number,
  { id, title, type }: Assessment,
  teams: OptionType[][],
) =>
  Constants.useBackend
    ? api.updateTeam(id, teamId, teams)
    : mockUpdateTeam(mockToken(), teamId, id, title, type, teams);

export const deleteTeam = async (teamId: number) =>
  Constants.useBackend ? api.deleteTeam(teamId) : mockDeleteTeam(mockToken(), teamId);
