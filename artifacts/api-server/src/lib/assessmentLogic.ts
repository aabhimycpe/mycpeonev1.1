import type {
  QuizQuestion,
  QuizAnswer,
  MatchingResponse,
  MatchingAnswerKey,
} from "@workspace/db";

export type QuizBreakdownEntry = {
  question: string;
  skill: string;
  itemType: "mcq" | "matching";
  // Points earned / available for this item (MCQ is always out of 1).
  earned: number;
  max: number;
  // Fully correct (used for strong/weak skill rollups). For matching this means
  // every pair was correct, not just partial credit.
  correct: boolean;
  // MCQ-only review fields (omitted for simulation items).
  options?: string[];
  correctIndex?: number | null;
  selectedIndex?: number | null;
};

export type GradedQuiz = {
  score: number; // 0-100
  correctCount: number;
  total: number;
  breakdown: QuizBreakdownEntry[];
  strongSkills: string[];
  weakSkills: string[];
};

function isMatchingResponse(a: QuizAnswer | undefined): a is MatchingResponse {
  return (
    !!a &&
    typeof a === "object" &&
    Array.isArray((a as MatchingResponse).pairs)
  );
}

// Deterministically grade a matching item against its answer key. Supports
// proportional (credit per correct pair) and all-or-nothing partial credit.
function gradeMatching(
  q: QuizQuestion,
  answer: QuizAnswer | undefined,
): { earned: number; max: number } {
  const key = q.answerKey as MatchingAnswerKey | undefined;
  const keyPairs = key?.pairs ?? [];
  const max = keyPairs.reduce((sum, p) => sum + (p.points ?? 1), 0);
  if (max <= 0) return { earned: 0, max: 0 };

  const response = isMatchingResponse(answer) ? answer : { pairs: [] };
  const chosen = new Map(response.pairs.map((p) => [p.leftId, p.rightId]));
  let earned = 0;
  let allCorrect = true;
  for (const p of keyPairs) {
    if (chosen.get(p.leftId) === p.rightId) earned += p.points ?? 1;
    else allCorrect = false;
  }
  if ((key?.partialCredit ?? "proportional") === "all_or_nothing") {
    return { earned: allCorrect ? max : 0, max };
  }
  return { earned, max };
}

/**
 * Auto-grade an attempt. Dispatches per item type: MCQ compares the selected
 * option index against the stored `correctIndex` (1 point each); matching grades
 * the candidate's pairs against the answer key with partial credit. Score is
 * round(total earned / total available * 100). Also returns a per-item breakdown
 * plus the distinct skills the candidate got fully right (strong) and not (weak).
 *
 * A single attempt is homogeneous (all MCQ or all one simulation type), but the
 * earned/max formula generalizes cleanly regardless.
 */
export function gradeQuiz(
  questions: QuizQuestion[],
  answers: QuizAnswer[],
): GradedQuiz {
  const breakdown: QuizBreakdownEntry[] = questions.map((q, i) => {
    const answer = answers[i];
    if (q.itemType === "matching") {
      const { earned, max } = gradeMatching(q, answer);
      return {
        question: q.question,
        skill: q.skill,
        itemType: "matching",
        earned,
        max,
        correct: max > 0 && earned === max,
      };
    }
    const selectedIndex = typeof answer === "number" ? answer : null;
    const correct =
      q.correctIndex != null && selectedIndex === q.correctIndex;
    return {
      question: q.question,
      skill: q.skill,
      itemType: "mcq",
      earned: correct ? 1 : 0,
      max: 1,
      correct,
      options: q.options,
      correctIndex: q.correctIndex,
      selectedIndex,
    };
  });

  const total = questions.length;
  const correctCount = breakdown.filter((b) => b.correct).length;
  const earnedTotal = breakdown.reduce((s, b) => s + b.earned, 0);
  const maxTotal = breakdown.reduce((s, b) => s + b.max, 0);
  const score = maxTotal > 0 ? Math.round((earnedTotal / maxTotal) * 100) : 0;
  const strongSkills = dedupe(
    breakdown.filter((b) => b.correct).map((b) => b.skill),
  );
  const weakSkills = dedupe(
    breakdown.filter((b) => !b.correct).map((b) => b.skill),
  );
  return { score, correctCount, total, breakdown, strongSkills, weakSkills };
}

function dedupe(arr: string[]): string[] {
  return Array.from(new Set(arr.filter((s) => s && s.length > 0)));
}
