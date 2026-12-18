import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import LLMStatsTab from './LLMStatsTab';

const mocks = vi.hoisted(() => ({
  getLLMCourseStats: vi.fn(),
}));

vi.mock('../hooks/useTokens', () => ({
  useTokens: () => ({ accessToken: 'access-token', refreshToken: 'refresh-token' }),
}));

vi.mock('../sagas/RequestsSaga', () => ({
  getLLMCourseStats: mocks.getLLMCourseStats,
}));

describe('LLMStatsTab', () => {
  beforeEach(() => {
    mocks.getLLMCourseStats.mockReset();
  });

  test('shows staff-oriented empty state copy when there is no LLM usage data', async () => {
    mocks.getLLMCourseStats.mockResolvedValue({
      course_total_input_tokens: 0,
      course_total_output_tokens: 0,
      course_total_cost: 0,
      assessments: [],
    });

    render(<LLMStatsTab />);

    expect(
      await screen.findByText(
        'Once staff start generating AI comments, this panel will show LLM statistics.',
      ),
    ).toBeTruthy();
  });

  test('renders Blueprint v6 HTMLTable and RFC 4180 escapes exported CSV fields', async () => {
    mocks.getLLMCourseStats.mockResolvedValue({
      course_total_input_tokens: 1000,
      course_total_output_tokens: 500,
      course_total_cost: 0.012345,
      assessments: [
        {
          assessment_id: 1,
          title: 'Mission 1, "Recursion"',
          category: 'Missions, Core',
          total_uses: 2,
          llm_total_input_tokens: 1000,
          llm_total_output_tokens: 500,
          llm_total_cost: 0.012345,
          avg_rating: 4.5,
          questions: [
            {
              question_id: 10,
              display_order: 1,
              total_uses: 2,
              llm_total_input_tokens: 1000,
              llm_total_output_tokens: 500,
              llm_total_cost: 0.012345,
              avg_rating: 4.5,
            },
          ],
        },
      ],
    });

    let capturedBlob: Blob | null = null;
    const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockImplementation(blob => {
      capturedBlob = blob as Blob;
      return 'blob:mock';
    });
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      const { container } = render(<LLMStatsTab />);

      const titleCell = await screen.findByText('Mission 1, "Recursion"');
      expect(container.querySelector('.bp3-html-table')).toBeNull();
      expect(container.querySelector('.bp6-html-table')).not.toBeNull();

      // Expand nested question table and verify Blueprint v6 class there too
      fireEvent.click(titleCell);
      await waitFor(() => expect(container.querySelectorAll('.bp6-html-table').length).toBe(2));
      expect(container.querySelector('.bp3-html-table')).toBeNull();

      fireEvent.click(screen.getByText('Download Report'));
      expect(capturedBlob).not.toBeNull();
      const csvText = await capturedBlob!.text();
      expect(csvText).toContain('"Mission 1, ""Recursion""","Missions, Core",1,2,1000,500,1500');
    } finally {
      createObjectURLSpy.mockRestore();
      revokeObjectURLSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }
  });
});
