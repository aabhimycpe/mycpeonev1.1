import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";
import { applicationsTable } from "./applications";
import { candidatesTable } from "./candidates";

// ── Simulation: Matching ──────────────────────────────────────────────────
// A matching exercise asks the candidate to pair each item on the left with the
// correct item on the right (e.g. "match each account to Asset / Liability /
// Equity"). `payload` is candidate-safe (no answers); `answerKey` is server-only.
export type MatchingOption = { id: string; label: string };
export type MatchingPayload = {
  prompt: string;
  left: MatchingOption[];
  right: MatchingOption[];
  ui?: { shuffleLeft?: boolean; shuffleRight?: boolean };
};
export type MatchingPair = { leftId: string; rightId: string; points?: number };
export type MatchingAnswerKey = {
  pairs: MatchingPair[];
  // proportional = credit per correct pair; all_or_nothing = full marks only
  // when every pair is correct.
  partialCredit: "proportional" | "all_or_nothing";
};
// The candidate's response to a matching item: the pairs they formed.
export type MatchingResponse = {
  pairs: { leftId: string; rightId: string }[];
};

// A single quiz item stored on an attempt. `itemType` discriminates MCQ (the
// legacy/default shape: options + correctIndex) from simulation types like
// "matching" (payload + answerKey). `correctIndex`/`answerKey` are stored
// server-side only and never returned to the candidate while an attempt is in
// progress. A single attempt is homogeneous — all MCQ or all one simulation
// type — because a profile drives exactly one assessment category.
export type QuizQuestion = {
  // Undefined is treated as "mcq" for backward compatibility with attempts
  // recorded before simulations existed.
  itemType?: "mcq" | "matching";
  question: string;
  options: string[];
  // Null for simulation items.
  correctIndex: number | null;
  skill: string;
  // Simulation-only fields (present when itemType !== "mcq").
  payload?: MatchingPayload;
  answerKey?: MatchingAnswerKey;
  gradingConfig?: Record<string, unknown>;
};

// A candidate's answer to one quiz item. MCQ = selected option index (or null);
// matching = the formed pairs (or null when unanswered).
export type QuizAnswer = number | null | MatchingResponse;

// A recorded video answer to one of the assessment's video prompts. The video
// itself lives in R2 (objectKey); only metadata + AI evaluation are stored here.
// `transcript` is the speech-to-text of the answer; `aiScore` (0-5) and
// `aiComment` are the AI evaluation of the spoken answer against the question.
export type VideoResponse = {
  questionIndex: number;
  question: string;
  objectKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadStatus: "pending" | "uploaded" | "failed";
  durationSeconds: number;
  transcript: string | null;
  aiScore: number | null;
  aiComment: string | null;
};

// Assessment definitions, scoped per business. An assessment targets either a
// specific job (jobId) or every job in an industry (industry, jobId null). The
// quiz is AI-generated and auto-graded; video prompts are answered by recording.
export const assessmentsTable = pgTable("assessments", {
  id: serial("id").primaryKey(),
  businessId: integer("business_id")
    .notNull()
    .references(() => businessesTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  // Exactly one of jobId / industry scopes the assessment. jobId wins over
  // industry when both could match an application.
  jobId: integer("job_id"),
  industry: text("industry"),
  quizEnabled: boolean("quiz_enabled").notNull().default(true),
  quizQuestionCount: integer("quiz_question_count").notNull().default(5),
  // Question source override for this assessment/JD. null = inherit from the
  // linked profile's sourceMode (or legacy "auto" when no profile). Values:
  // auto | bank. Resolution: assessment override → profile → auto.
  quizSource: text("quiz_source"),
  // Optional link to an L&D assessment profile (its curated bank + defaults).
  profileId: integer("profile_id"),
  // Optional bank selection config, e.g. { randomize: true, difficultyMix: {} }.
  bankSelector: jsonb("bank_selector").$type<Record<string, unknown>>(),
  videoEnabled: boolean("video_enabled").notNull().default(false),
  videoQuestions: jsonb("video_questions")
    .$type<string[]>()
    .notNull()
    .default([]),
  // Minimum quiz score (0-100) at which a candidate is considered "qualified"
  // — the signal consumed by the talent marketplace in Phase 4.
  passScore: integer("pass_score").notNull().default(60),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// One attempt per application. Generated quiz questions (with answers) and the
// candidate's answers/score, plus recorded video responses and an AI summary.
export const assessmentAttemptsTable = pgTable(
  "assessment_attempts",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    // RESTRICT (not cascade): an assessment that has been taken cannot be
    // hard-deleted out from under its attempts — the route soft-deletes
    // instead, preserving the "qualified" history attached to applications.
    assessmentId: integer("assessment_id")
      .notNull()
      .references(() => assessmentsTable.id, { onDelete: "restrict" }),
    applicationId: integer("application_id")
      .notNull()
      .references(() => applicationsTable.id, { onDelete: "cascade" }),
    candidateId: integer("candidate_id")
      .notNull()
      .references(() => candidatesTable.id, { onDelete: "cascade" }),
    // in_progress until the candidate submits the quiz / completes video answers.
    status: text("status").notNull().default("in_progress"),
    quizQuestions: jsonb("quiz_questions")
      .$type<QuizQuestion[]>()
      .notNull()
      .default([]),
    // The candidate's answer per question: MCQ = selected option index (null =
    // unanswered); simulation = the formed response (e.g. matching pairs).
    quizAnswers: jsonb("quiz_answers")
      .$type<QuizAnswer[]>()
      .notNull()
      .default([]),
    quizScore: integer("quiz_score"),
    videoResponses: jsonb("video_responses")
      .$type<VideoResponse[]>()
      .notNull()
      .default([]),
    aiSummary: text("ai_summary").notNull().default(""),
    qualified: boolean("qualified").notNull().default(false),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    attemptPerApplication: uniqueIndex(
      "assessment_attempts_application_unique",
    ).on(t.applicationId),
  }),
);

export type Assessment = typeof assessmentsTable.$inferSelect;
export type InsertAssessment = typeof assessmentsTable.$inferInsert;
export type AssessmentAttempt = typeof assessmentAttemptsTable.$inferSelect;
export type InsertAssessmentAttempt =
  typeof assessmentAttemptsTable.$inferInsert;
