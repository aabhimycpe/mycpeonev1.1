import type { ParsedResumeData, QuizQuestion } from "@workspace/db";
import {
  buildWorkflowDraft,
  type GeneratedWorkflowDraft,
  type WorkflowAgentSummary,
} from "./workflowDraft";

const FIRST_PARAGRAPHS = [
  "We are seeking an exceptional",
  "Join our growing team as a",
  "Our company is hiring an experienced",
];

export function generateJobDescription(input: {
  title: string;
  seniority?: string | null;
  skills: string[];
}): string {
  const lead = FIRST_PARAGRAPHS[input.title.length % FIRST_PARAGRAPHS.length];
  const seniority = input.seniority ?? "mid-level";
  const skillsLine = input.skills.length
    ? input.skills.join(", ")
    : "modern engineering practices";
  return `${lead} ${seniority} ${input.title} to help shape the future of our product organization.

About the role
You will collaborate closely with cross-functional partners across product, design, and engineering. Your work will directly impact roadmaps, customer outcomes, and the technical foundation we are building for the next decade.

What you will do
- Lead the design, implementation, and delivery of high-impact initiatives end to end
- Partner with senior stakeholders to translate ambiguous problems into shipped solutions
- Mentor teammates, raise the engineering bar, and contribute to a culture of craftsmanship
- Own quality, observability, and operational excellence in everything you ship

What we are looking for
- Strong, demonstrable experience as a ${input.title}
- Hands-on expertise in ${skillsLine}
- A bias for action, clear written communication, and a track record of taking ideas from zero to one
- The ability to navigate ambiguity and bring others along with you

Why you'll love it here
- A talented, mission-driven team that genuinely enjoys working together
- Generous compensation, equity, and benefits
- Remote-friendly with quarterly in-person offsites
- Real ownership of the problems you choose to solve`;
}

const SKILL_BANK = [
  "JavaScript",
  "TypeScript",
  "React",
  "Node.js",
  "Python",
  "Go",
  "Rust",
  "Kubernetes",
  "AWS",
  "GCP",
  "Terraform",
  "PostgreSQL",
  "Redis",
  "GraphQL",
  "REST APIs",
  "System Design",
  "Distributed Systems",
  "CI/CD",
  "Docker",
  "Microservices",
  "Next.js",
  "Vue",
  "Tailwind CSS",
  "Figma",
  "Product Strategy",
  "Agile",
  "Scrum",
  "OKRs",
  "Data Modeling",
  "Machine Learning",
];

export function parseResume(input: {
  resumeText?: string | null;
  currentTitle?: string | null;
  currentCompany?: string | null;
}): ParsedResumeData {
  const text = (input.resumeText ?? "").toLowerCase();
  const detected = SKILL_BANK.filter((s) => text.includes(s.toLowerCase()));
  const fallback = SKILL_BANK.slice(0, 6);
  const skills = detected.length >= 3 ? detected : fallback;
  const yoe = Math.min(15, Math.max(2, Math.round(text.length / 400) || 5));
  const currentYear = new Date().getFullYear();
  return {
    skills,
    yearsOfExperience: yoe,
    education: [
      {
        degree: "B.Tech, Computer Science",
        institution: "Indian Institute of Technology",
        year: currentYear - yoe - 4,
      },
    ],
    workHistory: [
      {
        title: input.currentTitle ?? "Software Engineer",
        company: input.currentCompany ?? "Confidential",
        startYear: currentYear - Math.min(yoe, 4),
        endYear: null,
      },
      {
        title: "Software Engineer",
        company: "Acme Corp",
        startYear: currentYear - yoe,
        endYear: currentYear - Math.min(yoe, 4),
      },
    ],
  };
}

export function computeMatchScore(
  candidateSkills: string[],
  jobSkills: string[],
  candidateYoe: number,
  jobMinYoe: number,
): number {
  if (jobSkills.length === 0) return 70;
  const candSet = new Set(candidateSkills.map((s) => s.toLowerCase()));
  const matched = jobSkills.filter((s) => candSet.has(s.toLowerCase())).length;
  const skillScore = Math.round((matched / jobSkills.length) * 80);
  const yoeBonus = candidateYoe >= jobMinYoe ? 20 : Math.max(0, 20 - (jobMinYoe - candidateYoe) * 5);
  return Math.min(100, Math.max(15, skillScore + yoeBonus));
}

const SUMMARY_TEMPLATES = [
  "Strong technical screen. Candidate demonstrated solid fundamentals and asked thoughtful questions about the team.",
  "Excellent culture fit. Candidate is motivated by impact and has experience scaling teams from 5 to 30+ engineers.",
  "Promising profile but compensation expectations are above the band. Worth a follow-up with the hiring manager.",
  "Candidate is exploring multiple offers. Decision expected within 10 days. Recommend fast-tracking the loop.",
];

const KEY_POINTS = [
  ["Deep experience with the target stack", "Open to relocation", "Available in 4 weeks"],
  ["Looking for staff-level scope", "Strong systems thinking", "Comp expectations on the higher end"],
  ["Recently led a 0→1 product launch", "Direct experience in our domain", "Excited about the mission"],
  ["Has competing offer from a FAANG", "Prefers remote-first", "Wants visibility into roadmap"],
];

// ─────────────────────────────────────────────────────────────────────
// Assessments (Phase 2). Deterministic fallbacks used when no AI credential
// is configured, mirroring the live AI generators in aiClient.ts.
// ─────────────────────────────────────────────────────────────────────

const QUIZ_TEMPLATES: Array<{
  q: (skill: string) => string;
  correct: (skill: string) => string;
  distractors: string[];
}> = [
  {
    q: (s) => `Which statement best describes a strong practice when working with ${s}?`,
    correct: (s) => `Apply ${s} with clear, well-tested, maintainable patterns`,
    distractors: [
      "Avoid documentation to move faster",
      "Skip code review whenever possible",
      "Hard-code configuration values everywhere",
    ],
  },
  {
    q: (s) => `When debugging an issue involving ${s}, what is the best first step?`,
    correct: () => "Reproduce the problem and isolate its root cause",
    distractors: [
      "Rewrite the whole module from scratch",
      "Disable error logging to reduce noise",
      "Push directly to production to test",
    ],
  },
  {
    q: (s) => `What most improves long-term quality in a ${s} codebase?`,
    correct: () => "Automated tests and consistent conventions",
    distractors: [
      "Removing all comments and types",
      "Deploying without any review",
      "Duplicating logic across files",
    ],
  },
  {
    q: (s) => `Which approach scales best when a ${s} workload grows?`,
    correct: () => "Measure first, then optimize the proven bottleneck",
    distractors: [
      "Add servers blindly without metrics",
      "Cache everything indefinitely",
      "Ignore performance until users complain",
    ],
  },
];

function pseudoShuffle<T>(arr: T[], seed: number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const j = seed % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Deterministic, no-AI fallback for {@link import("./aiClient").aiGenerateQuizQuestions}.
 * Builds `count` multiple-choice questions seeded from the provided skills so the
 * candidate always gets a gradeable quiz even without an AI credential.
 */
export function generateQuizQuestions(input: {
  skills: string[];
  industry?: string | null;
  jobTitle?: string | null;
  count: number;
  difficulty?: "easy" | "medium" | "hard" | null;
}): QuizQuestion[] {
  const count = Math.max(1, Math.min(20, input.count));
  const pool =
    input.skills.length > 0
      ? input.skills
      : ["problem solving", "communication", "attention to detail"];
  const questions: QuizQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const skill = pool[i % pool.length];
    const tpl = QUIZ_TEMPLATES[i % QUIZ_TEMPLATES.length];
    const correct = tpl.correct(skill);
    const options = pseudoShuffle([correct, ...tpl.distractors], i + skill.length);
    questions.push({
      question: tpl.q(skill),
      options,
      correctIndex: options.indexOf(correct),
      skill,
    });
  }
  return questions;
}

/**
 * Deterministic, no-AI fallback for {@link import("./aiClient").aiGenerateMatchingItems}.
 * Builds `count` "matching" simulation items seeded from the provided skills so a
 * candidate always gets a gradeable simulation even without an AI credential.
 * Each item asks the candidate to pair four terms with their correct category.
 */
export function generateMatchingItems(input: {
  skills: string[];
  industry?: string | null;
  jobTitle?: string | null;
  count: number;
  difficulty?: "easy" | "medium" | "hard" | null;
}): QuizQuestion[] {
  const count = Math.max(1, Math.min(20, input.count));
  const pool =
    input.skills.length > 0
      ? input.skills
      : ["problem solving", "communication", "attention to detail"];
  const categories = ["Foundational", "Intermediate", "Advanced", "Expert"];
  const items: QuizQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const skill = pool[i % pool.length];
    // Four left terms, each correctly paired to one of four right categories.
    const left = categories.map((_c, k) => ({
      id: `l${k + 1}`,
      label: `${skill} concept ${i * 4 + k + 1}`,
    }));
    const right = categories.map((c, k) => ({ id: `r${k + 1}`, label: `${c} level` }));
    const pairs = left.map((l, k) => ({ leftId: l.id, rightId: right[k].id }));
    items.push({
      itemType: "matching",
      question: `Match each ${skill} concept to its proficiency level`,
      options: [],
      correctIndex: null,
      skill,
      payload: {
        prompt: `Match each ${skill} concept to its proficiency level`,
        left,
        // Present the right column shuffled so the answer isn't positional.
        right: pseudoShuffle(right, i + skill.length),
        ui: { shuffleLeft: false, shuffleRight: true },
      },
      answerKey: { pairs, partialCredit: "proportional" },
      gradingConfig: {},
    });
  }
  return items;
}

/**
 * Deterministic, no-AI fallback for the assessment summary. Grounded in the real
 * quiz score and per-skill breakdown plus the number of video responses.
 */
export function summarizeAssessment(input: {
  quizEnabled: boolean;
  quizScore: number | null;
  strongSkills: string[];
  weakSkills: string[];
  videoCount: number;
  passScore: number;
  videoEvaluations?: Array<{ score: number | null; transcript: string | null }>;
}): string {
  const parts: string[] = [];
  if (input.quizEnabled && input.quizScore != null) {
    const verdict =
      input.quizScore >= input.passScore
        ? `meets the ${input.passScore}% qualifying bar`
        : `is below the ${input.passScore}% qualifying bar`;
    parts.push(`Scored ${input.quizScore}% on the auto-graded quiz, which ${verdict}.`);
    if (input.strongSkills.length > 0) {
      parts.push(`Strongest areas: ${input.strongSkills.slice(0, 4).join(", ")}.`);
    }
    if (input.weakSkills.length > 0) {
      parts.push(`Needs review: ${input.weakSkills.slice(0, 4).join(", ")}.`);
    }
  }
  const evals = input.videoEvaluations ?? [];
  const scored = evals.filter((e) => typeof e.score === "number") as Array<{
    score: number;
  }>;
  if (scored.length > 0) {
    const avg =
      scored.reduce((sum, e) => sum + e.score, 0) / scored.length;
    parts.push(
      `Video answers averaged ${avg.toFixed(1)}/5 across ${scored.length} AI-evaluated ${scored.length === 1 ? "response" : "responses"}.`,
    );
  } else if (input.videoCount > 0) {
    parts.push(
      `Recorded ${input.videoCount} video ${input.videoCount === 1 ? "response" : "responses"} available for reviewer playback.`,
    );
  }
  return parts.join(" ") || "Assessment completed.";
}

/**
 * Deterministic, no-AI fallback for {@link import("./aiClient").aiEvaluateVideoResponses}.
 * Scores each answer 0-5 from transcript content (length + lexical variety) so
 * that recorded answers always carry a reviewer-facing signal even without an AI
 * credential. Answers with no transcript score 0.
 */
export function evaluateVideoResponses(input: {
  responses: Array<{ questionIndex: number; question: string; transcript: string | null }>;
}): Array<{ questionIndex: number; score: number; comment: string }> {
  return input.responses.map((r) => {
    const transcript = (r.transcript ?? "").trim();
    if (transcript.length === 0) {
      return {
        questionIndex: r.questionIndex,
        score: 0,
        comment: "No transcript available; review the recording manually.",
      };
    }
    const words = transcript.split(/\s+/).filter(Boolean);
    const unique = new Set(words.map((w) => w.toLowerCase())).size;
    // Reward longer, more varied answers, capped at 5.
    const lengthScore = Math.min(3, Math.floor(words.length / 25));
    const varietyScore = Math.min(2, Math.floor(unique / 20));
    const score = Math.max(1, Math.min(5, lengthScore + varietyScore));
    const comment =
      score >= 4
        ? "Detailed, substantive spoken answer."
        : score >= 2
          ? "Adequate spoken answer; some depth."
          : "Brief spoken answer; limited detail.";
    return { questionIndex: r.questionIndex, score, comment };
  });
}

/**
 * Deterministic, no-AI fallback for
 * {@link import("./aiClient").aiSummarizeMarketplaceProfile}. Builds an
 * anonymized teaser headline (no PII) and a staff-facing summary purely from the
 * curated offshore-profile facts, so every pooled candidate always carries a
 * blurb even without an AI credential.
 */
export function summarizeMarketplaceProfile(input: {
  roleTitle: string;
  seniority: string;
  yearsExperience: number;
  skills: string[];
  industry: string;
  englishProficiency: string;
  timeZone: string;
  workingHoursOverlap: string;
  engagementModel: string;
  availability: string;
}): { headline: string; summary: string } {
  const role = input.roleTitle.trim() || "Offshore professional";
  const sen = input.seniority.trim();
  const topSkills = input.skills.filter(Boolean).slice(0, 4);
  const yoe = input.yearsExperience;

  const headlineBits = [
    [sen, role].filter(Boolean).join(" "),
    yoe > 0 ? `${yoe} yr${yoe === 1 ? "" : "s"}` : "",
    input.workingHoursOverlap.trim(),
  ].filter(Boolean);
  const headline = headlineBits.join(" • ") || role;

  const parts: string[] = [];
  const lead = [sen, role].filter(Boolean).join(" ") || role;
  parts.push(
    `${lead}${yoe > 0 ? ` with ${yoe} year${yoe === 1 ? "" : "s"} of experience` : ""}${input.industry.trim() ? ` in ${input.industry.trim()}` : ""}.`,
  );
  if (topSkills.length > 0) {
    parts.push(`Core skills: ${topSkills.join(", ")}.`);
  }
  const logistics: string[] = [];
  if (input.englishProficiency.trim()) logistics.push(`${input.englishProficiency.trim()} English`);
  if (input.timeZone.trim()) logistics.push(input.timeZone.trim());
  if (input.engagementModel.trim()) logistics.push(input.engagementModel.trim().replace(/_/g, " "));
  if (logistics.length > 0) parts.push(`${logistics.join(", ")}.`);
  parts.push(
    input.availability === "available"
      ? "Currently available for engagement."
      : input.availability === "placed"
        ? "Currently placed."
        : "Not currently available.",
  );

  return { headline, summary: parts.join(" ") };
}

export function summarizeCall(input: { title: string; transcript?: string | null }) {
  const seed = (input.title.length + (input.transcript?.length ?? 0)) % SUMMARY_TEMPLATES.length;
  const sentiments = ["positive", "neutral", "positive", "neutral"] as const;
  return {
    summary: SUMMARY_TEMPLATES[seed],
    keyPoints: KEY_POINTS[seed],
    sentiment: sentiments[seed],
  };
}

const WORKFLOW_STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "your", "you",
  "are", "our", "all", "any", "can", "will", "should", "would", "when", "then",
  "each", "every", "use", "using", "via", "via", "make", "want", "need", "needs",
  "create", "build", "workflow", "agent", "agents", "step", "steps", "auto",
  "automatically", "automate", "automation", "new", "out", "get",
]);

/**
 * Deterministic, no-AI fallback for {@link import("./aiClient").aiGenerateWorkflow}.
 * Picks the best-matching EXISTING agents for the prompt (keyword overlap with
 * each agent's name/department/description) and chains them sequentially. When
 * nothing matches, it seeds a short starter chain from the first few agents so
 * the user still gets an editable scaffold. Returns null only when there are no
 * agents at all.
 */
export function generateWorkflowDraft(input: {
  prompt: string;
  agents: WorkflowAgentSummary[];
}): GeneratedWorkflowDraft | null {
  if (input.agents.length === 0) return null;
  const prompt = input.prompt.trim();
  const tokens = (prompt.toLowerCase().match(/[a-z0-9]+/g) ?? ([] as string[])).filter(
    (t) => t.length >= 3 && !WORKFLOW_STOPWORDS.has(t),
  );
  const tokenSet = new Set(tokens);

  const scored = input.agents.map((a) => {
    const hay = `${a.name} ${a.department} ${a.description}`.toLowerCase();
    let score = 0;
    for (const t of tokenSet) if (hay.includes(t)) score += 1;
    return { agent: a, score };
  });
  const matched = scored
    .filter((s) => s.score > 0)
    .sort((x, y) => y.score - x.score)
    .map((s) => s.agent);
  const chosen = (matched.length > 0 ? matched : input.agents.slice(0, 3)).slice(0, 4);

  const name = prompt ? `Draft: ${prompt.slice(0, 60)}` : "New workflow";
  const raw = {
    name,
    description: prompt
      ? `Starter workflow built from your agents for: "${prompt.slice(0, 200)}". Review and adjust each step before saving.`
      : "Starter workflow built from your agents. Review and adjust each step before saving.",
    triggerType: "manual",
    triggerConfig: {},
    steps: chosen.map((a, i) => ({
      ref: `s${i}`,
      agentId: a.id,
      instruction: prompt
        ? `Use ${a.name} to handle part of: ${prompt.slice(0, 160)}`
        : "",
      approvalRequired: false,
    })),
    edges: [
      { from: null as string | null, to: "s0" },
      ...chosen.slice(1).map((_, i) => ({ from: `s${i}`, to: `s${i + 1}` })),
    ],
  };

  return buildWorkflowDraft(raw, input.agents, name);
}
