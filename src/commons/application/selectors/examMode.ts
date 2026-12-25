import { Role } from '../ApplicationTypes';
import type { SessionState } from '../types/SessionTypes';

export const isExamStudent = (session: SessionState): boolean =>
  Boolean(session.enableExamMode && session.role === Role.Student);

export const isExamPaused = (session: SessionState): boolean =>
  isExamStudent(session) && Boolean(session.isPaused);
