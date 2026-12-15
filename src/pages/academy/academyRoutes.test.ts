import { describe, expect, test, vi } from 'vitest';

const getState = vi.fn();
// the real store can't be created in a test, it leads to import cycles
vi.mock('../../commons/application/store', () => ({ store: { getState } }));

const { ensureLlmGradingEnabled } = await import('./academyRoutes');

const callMiddleware = () =>
  (ensureLlmGradingEnabled as unknown as (args: { params: { courseId: string } }) => unknown)({
    params: { courseId: '1' },
  });

describe('ensureLlmGradingEnabled', () => {
  test('lets the request through when LLM grading is enabled, even without LLM content', () => {
    getState.mockReturnValue({ session: { enableLlmGrading: true, hasLlmContent: false } });
    expect(callMiddleware()).toBeNull();
  });

  test('redirects to not-found when LLM grading is disabled', () => {
    getState.mockReturnValue({ session: { enableLlmGrading: false } });
    expect(callMiddleware).toThrow();
  });
});
