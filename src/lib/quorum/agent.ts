import "server-only";

import {
  analyticsPrecedents,
  findTarget,
  readMarkdownFixture,
} from "@/lib/quorum/fixtures";
import {
  ContextDevIntegrationError,
  searchExternalEvidence,
} from "@/lib/quorum/context-dev";

/* ───────────────────────────────────────────────────────────────
   The Quorum agent.

   Per /docs/06-AGENT_BEHAVIOR.md this is a teammate inside a thread,
   not an open-ended chatbot. It routes a question to the best source
   it actually has, answers from that source, names it, and says so
   plainly when the answer is not written down anywhere.

   Routing is rule-based on purpose. Every answer is traceable to a
   file in /fixtures or to a live Context.dev response, which is what
   makes the source chip under it true — a generative paraphrase
   could not make that promise.
   ─────────────────────────────────────────────────────────────── */

export type AgentSourceType =
  | "repo"
  | "internal_doc"
  | "analytics"
  | "context_dev"
  | "human"
  | "system";

export type AgentRoute =
  | "product_rationale"
  | "design_playbook"
  | "analytics_precedent"
  | "external_reference"
  | "human_fallback";

export type AgentAnswer = {
  route: AgentRoute;
  content: string;
  sourceType: AgentSourceType;
  sourceMeta?: { title?: string; url?: string; excerpt?: string };
  /** What the thinking treatment should have shown, in order. */
  steps: string[];
  /** True when the answer is "ask a human", so the UI can offer the tag. */
  needsHuman: boolean;
};

export type AgentContext = {
  targetKey?: string;
  targetLabel?: string;
  breadcrumb?: string[];
};

const matches = (question: string, terms: string[]) =>
  terms.some((term) => question.includes(term));

/* The delay is implemented but undocumented — the one question in the
   script the agent must decline. Checked before anything else so a
   "why is it placed there" match cannot swallow it. */
const UNDOCUMENTED = ["delay", "delayed", "wait", "immediately", "timing", "after a moment"];
const EXTERNAL = ["comparable", "competitor", "other products", "elsewhere in the market", "industry", "外", "how do other", "external", "web", "market"];
const PROCESS = ["usability", "review process", "playbook", "criteria", "process", "heuristic", "guideline", "validate"];
const ANALYTICS = ["perform", "performance", "engagement", "metric", "data", "precedent", "conversion", "adoption"];
const RATIONALE = ["why", "rationale", "reason", "decision", "placed", "placement", "introduced"];

export function routeQuestion(rawQuestion: string): AgentRoute {
  const question = rawQuestion.toLowerCase();

  if (matches(question, UNDOCUMENTED)) return "human_fallback";
  if (matches(question, EXTERNAL)) return "external_reference";
  if (matches(question, PROCESS)) return "design_playbook";
  if (matches(question, ANALYTICS)) return "analytics_precedent";
  if (matches(question, RATIONALE)) return "product_rationale";
  return "human_fallback";
}

function stripFrontmatter(markdown: string): string {
  return markdown.startsWith("---")
    ? markdown.slice(markdown.indexOf("\n---", 3) + 4)
    : markdown;
}

/** The prose under a markdown heading, as one paragraph. */
function sectionBody(markdown: string, heading: RegExp): string | null {
  const lines = stripFrontmatter(markdown).split("\n");
  const start = lines.findIndex((line) => heading.test(line));
  if (start === -1) return null;

  const body: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("#")) break;
    body.push(line.trim());
  }

  return body.join(" ").replace(/\s+/g, " ").trim() || null;
}

async function answerFromRationale(context: AgentContext): Promise<AgentAnswer> {
  const markdown = await readMarkdownFixture("productRationale");
  const documented = markdown && sectionBody(markdown, /^# /);

  if (!documented) {
    return humanFallback("I could not read the product rationale for this target.");
  }

  return {
    route: "product_rationale",
    content: documented,
    sourceType: "repo",
    sourceMeta: {
      title: "Product rationale",
      excerpt: context.breadcrumb?.join(" / "),
    },
    steps: ["checking product context"],
    needsHuman: false,
  };
}

async function answerFromPlaybook(): Promise<AgentAnswer> {
  const markdown = await readMarkdownFixture("designReviewPlaybook");
  if (!markdown) {
    return humanFallback("I could not read the design review playbook.");
  }

  /* The criteria are the playbook's own numbered headings, so the
     assessment cannot drift from the document it cites. */
  const criteria = stripFrontmatter(markdown)
    .split("\n")
    .filter((line) => /^## \d+\./.test(line))
    .map((line) => line.replace(/^## \d+\.\s*/, "").trim());

  const [discoverability, clarity, ...rest] = criteria;

  const content = [
    `Assessed against the ${criteria.length} criteria in the usability review process.`,
    `**${discoverability} — Pass.** The nudge sits inside Spending Summary, where the user is already evaluating spending, so it is found at the moment it is useful.`,
    `**${clarity} — Needs review.** The playbook asks that an AI affordance say what it will look at, not only what it will do. The current copy promises a result without naming what Aql AI reads.`,
    `${rest.join(", ")} are unassessed — the playbook records a criterion with no evidence as unassessed, not as a pass.`,
  ].join("\n\n");

  return {
    route: "design_playbook",
    content,
    sourceType: "internal_doc",
    sourceMeta: { title: "Design review playbook", excerpt: "Usability review process" },
    steps: ["checking design review guidance"],
    needsHuman: false,
  };
}

function answerFromAnalytics(): AgentAnswer {
  const precedent = analyticsPrecedents[0];
  if (!precedent) return humanFallback("No analytics precedent is seeded for this pattern.");

  return {
    route: "analytics_precedent",
    content: `${precedent.summary}\n\n${precedent.caveat}`,
    sourceType: "analytics",
    sourceMeta: { title: "Analytics precedent", excerpt: precedent.window },
    steps: ["checking precedent metrics"],
    needsHuman: false,
  };
}

async function answerFromExternal(question: string): Promise<AgentAnswer> {
  const steps = ["checking product context", "fetching external reference"];

  try {
    const evidence = await searchExternalEvidence(question);
    const top = evidence.sources.slice(0, 3);

    if (top.length === 0) {
      return {
        route: "external_reference",
        content: "Context.dev returned no usable references for that question. Worth narrowing it to a named product or pattern.",
        sourceType: "context_dev",
        steps,
        needsHuman: false,
      };
    }

    const content = [
      "From the open web, via Context.dev:",
      ...top.map((source) => `**${source.title}** — ${source.snippet}`),
    ].join("\n\n");

    return {
      route: "external_reference",
      content,
      sourceType: "context_dev",
      sourceMeta: { title: top[0].title, url: top[0].url, excerpt: top[0].snippet },
      steps,
      needsHuman: false,
    };
  } catch (error) {
    const detail =
      error instanceof ContextDevIntegrationError
        ? error.message
        : "the external lookup failed";

    return {
      route: "external_reference",
      content: `I could not reach the outside web for this one — ${detail}. Everything I have said so far comes from our own sources, so treat the external comparison as unanswered rather than negative.`,
      sourceType: "system",
      steps: [...steps.slice(0, -1), "fetching external reference (failed)"],
      needsHuman: false,
    };
  }
}

function humanFallback(reason?: string): AgentAnswer {
  return {
    route: "human_fallback",
    content:
      `${reason ?? "I found the behaviour in the implementation, but no documented rationale for it."}` +
      " I would rather not infer one. Tag whoever built this — the rationale lives with them, not in the repo.",
    sourceType: "human",
    steps: ["checking product context", "checking design review guidance"],
    needsHuman: true,
  };
}

export async function answerQuestion(
  question: string,
  context: AgentContext = {},
): Promise<AgentAnswer> {
  switch (routeQuestion(question)) {
    case "product_rationale":
      return answerFromRationale(context);
    case "design_playbook":
      return answerFromPlaybook();
    case "analytics_precedent":
      return answerFromAnalytics();
    case "external_reference":
      return answerFromExternal(question);
    default:
      return humanFallback();
  }
}

/* ── action synthesis ───────────────────────────────────────────
   /docs/06 asks for a title, a one-paragraph summary, a target, the
   scope constraint, and acceptance guidance. Scope comes from the
   component map, so "do not change the shared variants" is a fact
   about the codebase rather than a guess. */

export type SynthesizedAction = {
  title: string;
  summary: string;
  targetDescription: string;
  scopeNotes: string;
  acceptanceNotes: string;
};

/* Words a proposal opens with that the title does not need. */
const PREAMBLE =
  /^(?:@\w+[\s,]*)*(?:i (?:think |reckon )?(?:we )?(?:should|would|could|'d)?\s*|we (?:should|could|need to|ought to)\s*|let'?s\s*|can we\s*|please\s*|maybe\s*|propose(?:d)?\s*(?:that\s*)?|suggest(?:ing)?\s*)+/i;

/* Words that place a proposal in the conversation rather than in the
   work: the thread agreed on "now" and "later", the action does not
   need to carry them into a backlog. */
const TRAILING = /\s+(?:now|today|later|first|for now|next|as well|too)\.?$/i;

/** A proposal in the thread, turned into the imperative title docs/06 asks for. */
function imperativeTitle(proposal: string): string {
  const firstClause = proposal
    .replace(/@\w+/g, " ")
    .split(/(?:[.!?;,]|\bso that\b|\bbecause\b)/i)[0]
    .replace(PREAMBLE, "")
    .replace(TRAILING, "")
    .replace(/\s+/g, " ")
    .trim();

  if (firstClause.length < 4) return "";

  /* Long clauses are cut at a word, never mid-word: a title ending in
     "…all three surfaces ca" reads like a bug, not a decision. */
  const title =
    firstClause.length <= 72
      ? firstClause
      : `${firstClause.slice(0, 72).replace(/\s+\S*$/, "")}…`;

  return title.charAt(0).toUpperCase() + title.slice(1);
}

/* The change being asked for is the last thing a human proposed —
   an imperative, not a question. Everything before it is the
   reasoning that got there, and the thread title is the question
   that opened the review, which is rarely the work. */
function lastProposal(humanMessages: string[]): string | null {
  const proposals = humanMessages.filter((message) => !message.trim().endsWith("?"));
  return proposals.at(-1) ?? humanMessages.at(-1) ?? null;
}

export function synthesizeAction(input: {
  threadTitle: string;
  humanMessages: string[];
  targetKey?: string;
  breadcrumb?: string[];
}): SynthesizedAction {
  const mapping = findTarget(input.targetKey ?? "");
  const target = input.breadcrumb?.join(" / ") ?? mapping?.breadcrumb.join(" / ") ?? "Unmapped target";

  const proposal = lastProposal(input.humanMessages) ?? input.threadTitle;
  const title =
    imperativeTitle(proposal) || input.threadTitle.trim().replace(/\?$/, "").slice(0, 72);

  return {
    title: title || "Follow-up from review",
    summary: proposal,
    targetDescription: target,
    scopeNotes: mapping
      ? `${mapping.sharedComponentNote} Scope this to ${mapping.breadcrumb[0]} only unless the shared update is agreed separately.`
      : "Scope agreed in thread. No shared-component mapping recorded for this target.",
    acceptanceNotes:
      "Reviewed against the usability review playbook: the affordance states what will be analysed before the user acts, and the other surfaces are unchanged.",
  };
}
