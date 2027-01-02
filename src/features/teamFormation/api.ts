import { apiClient, coursePath } from 'src/commons/api/apiClient';
import type { User } from 'src/commons/application/types/SessionTypes';
import { read, utils } from 'xlsx';

import type { OptionType } from './TeamFormationForm';
import type { TeamFormationOverview } from './TeamFormationTypes';

const toOverview = ({
  teamId,
  assessmentId,
  assessmentName,
  assessmentType,
  studentIds,
  studentNames,
}: TeamFormationOverview): TeamFormationOverview => ({
  teamId,
  assessmentId,
  assessmentName,
  assessmentType,
  studentIds,
  studentNames,
});

export const getTeamFormationOverviews = async () => {
  const overviews = await apiClient.get<TeamFormationOverview[]>(coursePath('admin/teams'));
  return overviews.map(toOverview).sort((a, b) => b.assessmentId - a.assessmentId);
};

export const getTeamFormationOverview = async (assessmentId: number) =>
  toOverview(await apiClient.get<TeamFormationOverview>(coursePath(`team/${assessmentId}`)));

export const getStudents = async () =>
  apiClient.get<User[]>(coursePath('admin/users/teamformation'));

const studentIds = (teams: OptionType[][]) => teams.map(team => team.map(option => option?.value));

export const createTeams = async (assessmentId: number, teams: OptionType[][]) =>
  apiClient.postForStatus(coursePath('admin/teams'), {
    team: { assessment_id: assessmentId, student_ids: studentIds(teams) },
  });

/** Creates the teams listed in a spreadsheet, one per row of usernames. Unknown names are left out. */
export async function uploadTeams(assessmentId: number, file: File, students: User[] | undefined) {
  const workbook = read(await file.arrayBuffer(), { type: 'array' });
  const rows = utils.sheet_to_json<string[]>(workbook.Sheets[workbook.SheetNames[0]], {
    header: 1,
  });
  const teams = rows.map(usernames =>
    usernames.flatMap(username => {
      const student = students?.find(s => s.username.trim() === username.trim());
      return student ? [{ label: student.name, value: student }] : [];
    }),
  );
  return createTeams(assessmentId, teams);
}

export const updateTeam = async (assessmentId: number, teamId: number, teams: OptionType[][]) =>
  apiClient.putForStatus(coursePath(`admin/teams/${teamId}`), {
    teamId,
    assessmentId,
    student_ids: studentIds(teams),
  });

export const deleteTeam = async (teamId: number) =>
  apiClient.delete(coursePath(`admin/teams/${teamId}`), { teamId });
