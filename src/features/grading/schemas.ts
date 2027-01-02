import {
  type AutogradingResult,
  type MCQChoice,
  QuestionTypes,
  type Testcase,
} from 'src/commons/assessment/AssessmentTypes';
import { librarySchema } from 'src/commons/assessment/librarySchema';
import { z } from 'zod';

import type { AnsweredQuestion } from './GradingTypes';

const text = z
  .string()
  .nullish()
  .transform(value => value ?? '');
const listOf = <T>() =>
  z
    .array(z.custom<T>(value => typeof value === 'object' && value !== null))
    .nullish()
    .transform(list => list ?? []);

const person = z.object({ id: z.number(), name: z.string(), username: z.string() });

const questionSchema = z
  .object({
    id: z.number(),
    type: z.enum(QuestionTypes),
    content: text,
    // A list for a question that is a vote
    answer: z.union([z.string(), z.number(), z.array(z.unknown())]).nullish(),
    lastModifiedAt: z.string().nullish(),
    library: librarySchema,
    // Null for a question saved before the backend had it
    frontendGradingLibrary: librarySchema.nullish().transform(library => library ?? undefined),
    solutionTemplate: z
      .string()
      .nullish()
      .transform(value => value ?? undefined),
    prepend: text,
    postpend: text,
    testcases: listOf<Testcase>(),
    choices: z
      .array(z.custom<MCQChoice>(value => typeof value === 'object' && value !== null))
      .nullish()
      .transform(choices => choices ?? undefined),
    autogradingResults: listOf<AutogradingResult>(),
    solution: z.union([z.string(), z.number()]).nullish(),
    maxXp: z.number(),
  })
  .transform(question => ({ ...question, answer: question.answer ?? null }));

const gradeSchema = z
  .object({
    xp: z.number(),
    xpAdjustment: z.number(),
    comments: z.string().nullish(),
    grader: z.object({ id: z.number(), name: z.string() }).nullish(),
    gradedAt: z.string().nullish(),
  })
  .transform(({ xp, xpAdjustment, comments, grader, gradedAt }) => ({
    xp,
    xpAdjustment,
    comments: comments ?? undefined,
    ...(grader && { grader, gradedAt: gradedAt ?? undefined }),
  }));

const answerSchema = z
  .object({
    id: z.number(),
    // Without a name for the submission of a team, and the other way around
    student: person.partial(),
    team: z
      .union([z.array(person), z.object({})])
      .nullish()
      .transform(team => (Array.isArray(team) ? team : undefined)),
    question: questionSchema,
    solution: z.union([z.string(), z.number()]).nullish(),
    grade: gradeSchema,
    ai_comments: z
      .object({ response: z.string().nullish() })
      .nullish()
      .transform(comments => comments?.response?.split('|||') ?? []),
    prompts: z
      .array(z.object({ role: z.string(), content: z.string() }))
      .nullish()
      .transform(prompts => prompts ?? []),
  })
  .transform(({ solution, question, ...answer }) => ({
    ...answer,
    question: {
      ...question,
      solution: solution || question.solution || null,
      // Which fields a question has depends on its type, which the schema does not tell apart
    } as AnsweredQuestion,
  }));

export const gradingSchema = z.object({
  enable_llm_grading: z
    .boolean()
    .nullish()
    .transform(value => value ?? null),
  assessment: z.object({
    id: z.number(),
    title: text,
    number: text,
    summaryShort: text,
    summaryLong: text,
    coverPicture: text,
    story: text,
    reading: text,
  }),
  answers: z.array(answerSchema),
});
