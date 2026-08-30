import type { ActorId } from "@/lib/quorum/cast";

/* ───────────────────────────────────────────────────────────────
   The demo script, as data.

   /docs/09-DEMO_WIZARD.md asks for a step registry rather than
   sequencing logic buried in components, and for each step to
   trigger the real interaction — the same Convex writes, the same
   thinking states, the same animations a hand on the mouse would
   produce. Nothing here renders anything: a step declares what it
   wants done, and the conductor asks the review layer to do it.

   The lines are the ones in /docs/07-DEMO_STORY.md and
   /docs/08-DEMO_DATA.md, so the rehearsed run and the written
   scenario cannot drift apart.
   ─────────────────────────────────────────────────────────────── */

export type Stage =
  /** Put the review layer into a mode. */
  | { kind: "mode"; mode: "browse" | "select" | "draw" }
  /** Pick a mapped target on the host page and open a thread on it. */
  | { kind: "select"; targetKey: string }
  /** Say something as one of the cast — a real message row. */
  | { kind: "say"; actor: ActorId; text: string }
  /** Synthesise an action from the thread as it now stands. */
  | { kind: "action" }
  /** Resolve or reopen the open thread. */
  | { kind: "resolve"; resolved: boolean }
  /** Open one of the toolbar popovers. */
  | { kind: "surface"; surface: "threads" | "actions" | null }
  /** Leave the review for the workspace. */
  | { kind: "workspace" };

export type Step = {
  id: string;
  /** Shown in the conductor's own strip, for the presenter only. */
  label: string;
  stage: Stage;
  /** Writes to Convex, so it is worth a beat before advancing. */
  writes?: boolean;
  /** Depends on the outside world and may fail; never blocks the run. */
  external?: boolean;
};

export const script: Step[] = [
  {
    id: "open",
    label: "Review mode over the running product",
    stage: { kind: "mode", mode: "select" },
  },
  {
    id: "target",
    label: "Select the AI insight nudge",
    stage: { kind: "select", targetKey: "ai-insight-prompt" },
  },
  {
    id: "beat-1",
    label: "Beat 1 — Maya asks why the nudge is here",
    writes: true,
    stage: {
      kind: "say",
      actor: "u_maya",
      text: "Why was the AI nudge introduced here inside Spending Summary?",
    },
  },
  {
    id: "beat-2",
    label: "Beat 2 — validate against the usability review process",
    writes: true,
    stage: {
      kind: "say",
      actor: "u_maya",
      text: "Can you validate this interaction against our usability review process?",
    },
  },
  {
    id: "beat-3",
    label: "Beat 3 — precedent for a contextual AI prompt",
    writes: true,
    stage: {
      kind: "say",
      actor: "u_maya",
      text: "How did a similar contextual AI prompt perform elsewhere in the product?",
    },
  },
  {
    id: "beat-4-ask",
    label: "Beat 4 — the question the agent cannot answer",
    writes: true,
    stage: {
      kind: "say",
      actor: "u_maya",
      text: "Why does the nudge appear after a delay rather than immediately?",
    },
  },
  {
    id: "beat-4-tag",
    label: "Beat 4 — Maya tags the PM",
    writes: true,
    stage: {
      kind: "say",
      actor: "u_maya",
      text: "@Rohan you built v1 — do you remember the reasoning for the delay?",
    },
  },
  {
    id: "beat-4-reply",
    label: "Beat 4 — Rohan replies live",
    writes: true,
    stage: {
      kind: "say",
      actor: "u_rohan",
      text: "I wanted the dashboard to establish itself first. If the AI treatment appeared immediately, it competed with the spending number the user came to see.",
    },
  },
  {
    id: "beat-5",
    label: "Beat 5 — external reference through Context.dev",
    writes: true,
    external: true,
    stage: {
      kind: "say",
      actor: "u_maya",
      text: "How do comparable finance products introduce an AI assistant?",
    },
  },
  {
    id: "beat-6-propose",
    label: "Beat 6 — Maya proposes the copy change",
    writes: true,
    stage: {
      kind: "say",
      actor: "u_maya",
      text: "@Arun the copy should say what Aql AI will analyse before the user clicks. How large is that change?",
    },
  },
  {
    id: "beat-6-scope",
    label: "Beat 6 — Arun on the shared component",
    writes: true,
    stage: {
      kind: "say",
      actor: "u_arun",
      text: "This component is shared across the dashboard, Monthly Insights and the empty state. Updating the base component would affect all three and needs broader validation.",
    },
  },
  {
    id: "beat-6-timeline",
    label: "Beat 6 — Rohan adds the timeline constraint",
    writes: true,
    stage: {
      kind: "say",
      actor: "u_rohan",
      text: "We need to move fast and show this in the customer preview this week.",
    },
  },
  {
    id: "beat-7-scoped",
    label: "Beat 7 — Arun proposes the scoped change",
    writes: true,
    stage: {
      kind: "say",
      actor: "u_arun",
      text: "Update the dashboard AI nudge copy now, so it names what Aql AI reads before the user opens the assistant.",
    },
  },
  {
    id: "beat-7-action-1",
    label: "Beat 7 — record it as an action",
    writes: true,
    stage: { kind: "action" },
  },
  {
    id: "beat-7-followup",
    label: "Beat 7 — Arun proposes the follow-up",
    writes: true,
    stage: {
      kind: "say",
      actor: "u_arun",
      text: "Refactor the shared AI nudge component later, once all three surfaces can be validated together.",
    },
  },
  {
    id: "beat-7-action-2",
    label: "Beat 7 — record the follow-up",
    writes: true,
    stage: { kind: "action" },
  },
  {
    id: "beat-7-resolve",
    label: "Beat 7 — resolve the thread",
    writes: true,
    stage: { kind: "resolve", resolved: true },
  },
  {
    id: "beat-7-actions",
    label: "Beat 7 — both actions in the toolbar",
    stage: { kind: "surface", surface: "actions" },
  },
  {
    id: "beat-8",
    label: "Beat 8 — the same review, persisted, in the workspace",
    stage: { kind: "workspace" },
  },
];
