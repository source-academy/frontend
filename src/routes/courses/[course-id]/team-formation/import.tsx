import { Button } from '@blueprintjs/core';
import { useState } from 'react';
import { FileUploader } from 'react-drag-drop-files';
import { useNavigate } from 'react-router';
import Select from 'react-select';
import type { AssessmentOverview } from 'src/commons/assessment/AssessmentTypes';
import { useAssessmentOverviewsQuery } from 'src/commons/assessment/useAssessmentOverviewsQuery';
import { useSession } from 'src/commons/hooks/useSession';
import { coursePaths } from 'src/commons/navigation/coursePaths';
import { FormContainer, FormField, FormFieldRow } from 'src/commons/ui/form';
import { useUploadTeams } from 'src/features/teamFormation/hooks/useTeamMutations';
import { useStudentsQuery } from 'src/features/teamFormation/hooks/useTeamQueries';

function TeamFormationImport() {
  const navigate = useNavigate();
  const uploadTeams = useUploadTeams();
  const fileTypes = ['XLSX', 'XLS'];
  const [file, setFile] = useState<File | null>(null);
  const { courseId } = useSession();
  const { data: assessmentOverviews } = useAssessmentOverviewsQuery();
  const { data: students } = useStudentsQuery();
  const [selectedAssessment, setSelectedAssessment] = useState<AssessmentOverview | undefined>(
    undefined,
  );
  const maxNoOfStudents = selectedAssessment?.maxTeamSize ?? 0;

  const handleChange = (uploaded: File | File[]) => {
    const selectedFile = Array.isArray(uploaded) ? (uploaded[0] ?? null) : uploaded;
    setFile(selectedFile);
  };

  const backToTeamDashboard = () => {
    navigate(coursePaths(courseId).teamFormation);
  };

  const handleAssessmentChange = (assessment: AssessmentOverview | undefined) => {
    setSelectedAssessment(assessment);
  };

  const submitForm = () => {
    // Handle the CSV file submission
    if (!selectedAssessment) {
      alert('Please select an assessment.');
      return;
    }
    if (!file) {
      alert('Please upload the teams.');
      return;
    }
    uploadTeams({ assessment: selectedAssessment, file, students });
    navigate(coursePaths(courseId).teamFormation);
  };

  return (
    <FormContainer heading="Import Team">
      <FormFieldRow>
        <FormField label="Assessment" htmlFor="assessment">
          <Select
            id="assessment"
            options={assessmentOverviews?.map(assessment => ({
              label: assessment.title,
              value: assessment,
            }))}
            value={
              selectedAssessment
                ? { label: selectedAssessment.title, value: selectedAssessment }
                : null
            }
            onChange={option => handleAssessmentChange(option?.value)}
            isSearchable
          />
        </FormField>
        {selectedAssessment && (
          <FormField label="Max No. Student:">
            <input
              type="text"
              className="flex-1 w-full h-9 rounded text-sm transition-all"
              value={maxNoOfStudents}
              readOnly
              disabled
            />
          </FormField>
        )}
      </FormFieldRow>

      <FileUploader multiple={false} handleChange={handleChange} name="file" types={fileTypes} />
      <p>{file ? `File name: ${file.name}` : 'No file uploaded'}</p>

      <div className="mt-5 mb-2.5 flex justify-between items-center">
        <Button intent="danger" onClick={backToTeamDashboard}>
          Back
        </Button>

        <div>
          <Button intent="success" onClick={submitForm} disabled={!students}>
            Submit
          </Button>
        </div>
      </div>
    </FormContainer>
  );
}

export const Component = TeamFormationImport;
