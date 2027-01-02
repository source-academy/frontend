import { apiClient, coursePath } from 'src/commons/api/apiClient';
import { read, utils } from 'xlsx';
import { z } from 'zod';

import { type Student, studentSchema, teamSchema } from './schemas';
import type { OptionType } from './TeamFormationForm';

export const getTeams = async () => {
  const teams = await apiClient.getValidated(coursePath('admin/teams'), z.array(teamSchema));
  return teams.sort((a, b) => b.assessmentId - a.assessmentId);
};

/** The team of the user. */
export const getTeam = async (assessmentId: number) =>
  apiClient.getValidated(coursePath(`team/${assessmentId}`), teamSchema);

export const getStudents = async () =>
  apiClient.getValidated(coursePath('admin/users/teamformation'), z.array(studentSchema));

const studentIds = (teams: OptionType[][]) => teams.map(team => team.map(option => option?.value));

export const createTeams = async (assessmentId: number, teams: OptionType[][]) =>
  apiClient.postForStatus(coursePath('admin/teams'), {
    team: { assessment_id: assessmentId, student_ids: studentIds(teams) },
  });

/** Creates the teams listed in a spreadsheet, one per row of usernames. Unknown names are left out. */
export async function uploadTeams(
  assessmentId: number,
  file: File,
  students: Student[] | undefined,
) {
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
