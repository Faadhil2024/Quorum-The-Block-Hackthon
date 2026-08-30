"use client";

import { useImperativeHandle, useState, type RefObject } from "react";
import { useMutation, useQuery } from "convex/react";

import {
  AgentSteps,
  Avatar,
  SidePanel,
  SkeletonLines,
  SourceChip,
  SourceChips,
  type AgentStep,
  type Provenance,
} from "@/components/quorum/primitives";
import { api } from "../../../../convex/_generated/api";
import type { Doc, Id } from "../../../../convex/_generated/dataModel";
import { targets } from "@/lib/quorum/targets";
import { anchorLabel, type Anchor, type Draft } from "./anchors";
import { Composer, isQuestion, mentionedUsers } from "./Composer";
import { Rich } from "./Rich";

/* ───────────────────────────────────────────────────────────────
   ThreadPanel — the conversation surface.

   One thread at a time: what it is about, who is in it, everything
   said by people and by the agent in a single sequence, and the two
   ways a review conversation ends — resolved, or turned into work.

   Every message here is a Convex row. The panel never keeps its own
   copy of the conversation, which is why a reply typed in another
   window lands mid-sentence in this one.
   ─────────────────────────────────────────────────────────────── */

type SourceType = "repo" | "internal_doc" | "analytics" | "context_dev" | "human" | "system";

const SOURCE_LABEL: Record<SourceType, { label: string; provenance: Provenance }> = {
  repo: { label: "Product rationale", provenance: "cited" },
  internal_doc: { label: "Design review playbook", provenance: "cited" },
  analytics: { label: "Analytics precedent", provenance: "fetched" },
  context_dev: { label: "External reference · Context.dev", provenance: "fetched" },
  human: { label: "Needs a person", provenance: "human" },
  system: { label: "Quorum", provenance: "inferred" },
};

function breadcrumbTargetKey(breadcrumb: string[] | undefined): string | undefined {
  if (!breadcrumb) return undefined;
  const joined = breadcrumb.join("/");
  return targets.find((target) => target.breadcrumb.join("/") === joined)?.key;
}

function MessageRow({ message }: { message: Doc<"messages"> & { author: Doc<"users"> | null } }) {
  const source = message.sourceType ? SOURCE_LABEL[message.sourceType as SourceType] : null;
  const agent = message.authorType === "agent";

  return (
    <div className={`q-msg${agent ? " is-agent" : ""}`}>
      <div className="q-msg-head">
        <Avatar
          person={{
            id: message.author?._id ?? "unknown",
            name: message.author?.name ?? "Unknown",
            role: message.author?.role,
          }}
          size={20}
        />
        <span className="q-msg-name">{message.author?.name ?? "Unknown"}</span>
        <span className="q-msg-role">{message.author?.role}</span>
      </div>

      <div className="q-msg-body">
        <Rich text={message.content} />
      </div>

      {source && (
        <SourceChips>
          <SourceChip
            label={source.label}
            provenance={source.provenance}
            detail={message.sourceMeta?.excerpt}
            href={message.sourceMeta?.url}
          />
        </SourceChips>
      )}
    </div>
  );
}

/* What the demo conductor can ask the panel to do. Every entry is
   the same function the buttons call, so a scripted step and a hand
   on the keyboard leave identical rows in Convex. */
export type ThreadPanelHandle = {
  send: (text: string, as?: Doc<"users"> | null) => Promise<void>;
  addToActions: () => Promise<void>;
  setResolved: (resolved: boolean) => Promise<void>;
};

export function ThreadPanel({
  preview,
  me,
  users,
  threadId,
  draft,
  open,
  onClose,
  onThreadCreated,
  controlRef,
}: {
  preview: Doc<"previews"> | null;
  me: Doc<"users"> | null;
  users: Doc<"users">[];
  threadId: Id<"threads"> | null;
  draft: Draft | null;
  open: boolean;
  onClose: () => void;
  onThreadCreated: (threadId: Id<"threads">) => void;
  controlRef?: RefObject<ThreadPanelHandle | null>;
}) {
  const thread = useQuery(api.threads.get, threadId ? { threadId } : "skip");
  const messages = useQuery(
    api.messages.listByThreadWithAuthors,
    threadId ? { threadId } : "skip",
  );
  const threadActions = useQuery(api.actions.listByThread, threadId ? { threadId } : "skip");

  const createThread = useMutation(api.threads.create);
  const createMessage = useMutation(api.messages.create);
  const addParticipant = useMutation(api.threads.addParticipant);
  const setStatus = useMutation(api.threads.setStatus);

  /* Thinking state belongs to a thread, not to the panel: keyed by
     thread id so switching threads never inherits the last one's. */
  const [thinking, setThinking] = useState<{
    threadId: Id<"threads">;
    steps: AgentStep[];
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const steps = thinking && thinking.threadId === threadId ? thinking.steps : null;

  const anchor = (thread?.anchorData ?? draft?.anchor ?? null) as Anchor | null;
  const breadcrumb =
    draft?.breadcrumb ?? (anchor?.type === "element" ? anchor.breadcrumb : ["Region"]);
  const targetKey = draft?.targetKey ?? breadcrumbTargetKey(breadcrumb);

  async function runAgent(forThreadId: Id<"threads">, question: string) {
    setThinking({
      threadId: forThreadId,
      steps: [
        { id: "read", label: "reading the thread", status: "done" },
        { id: "route", label: "choosing a source", status: "running" },
      ],
    });

    try {
      const response = await fetch("/api/quorum/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ threadId: forThreadId, question, targetKey, breadcrumb }),
      });
      const result = (await response.json()) as { steps?: string[] };

      setThinking({
        threadId: forThreadId,
        steps: (result.steps ?? ["composing answer"]).map((label, index) => ({
          id: `${index}-${label}`,
          label,
          status: "done" as const,
        })),
      });
    } catch {
      setThinking({
        threadId: forThreadId,
        steps: [{ id: "failed", label: "the agent could not be reached", status: "failed" }],
      });
    }
  }

  async function send(text: string, as: Doc<"users"> | null = me) {
    const author = as ?? me;
    if (!author || !preview) return;
    setBusy(true);

    try {
      let currentThreadId = threadId;

      if (!currentThreadId) {
        if (!draft) return;
        currentThreadId = await createThread({
          previewId: preview._id,
          title: text.replace(/\s+/g, " ").slice(0, 72),
          anchor: draft.anchor,
          createdByUserId: author._id,
          participantIds: [],
        });
        onThreadCreated(currentThreadId);
      }

      await createMessage({
        threadId: currentThreadId,
        authorType: "human",
        authorUserId: author._id,
        content: text,
        messageKind: isQuestion(text) ? "question" : "reply",
      });
      await addParticipant({ threadId: currentThreadId, userId: author._id });

      /* Tagging pulls someone into the thread for real: they show up
         in the participants, and the thread is now waiting on them. */
      const tagged = mentionedUsers(text, users);
      for (const user of tagged) {
        await addParticipant({ threadId: currentThreadId, userId: user._id });
      }

      const taggedHuman = tagged.some((user) => user.role !== "agent");
      if (isQuestion(text) && !taggedHuman) {
        await runAgent(currentThreadId, text);
      } else {
        /* The trace describes the agent's last turn; once someone
           says something the agent did not answer, it is stale. */
        setThinking(null);
      }
    } finally {
      setBusy(false);
    }
  }

  async function addToActions() {
    if (!threadId) return;
    setBusy(true);
    setThinking({
      threadId,
      steps: [{ id: "summarise", label: "summarising the thread", status: "running" }],
    });

    try {
      await fetch("/api/quorum/actions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ threadId, targetKey, breadcrumb }),
      });
      setThinking({
        threadId,
        steps: [{ id: "summarise", label: "action recorded", status: "done" }],
      });
    } finally {
      setBusy(false);
    }
  }

  const resolved = thread?.status === "resolved";
  const title = thread?.title ?? (draft ? "New thread" : "No thread selected");

  useImperativeHandle(controlRef, () => ({
    send,
    addToActions,
    setResolved: async (next: boolean) => {
      if (!threadId) return;
      await setStatus({ threadId, status: next ? "resolved" : "open" });
    },
  }));

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      railLabel="thread"
      rail={false}
      title={title}
      subtitle={anchor ? anchorLabel(anchor) : "select an element or draw a region"}
      footer={
        threadId ? (
          <div className="q-panel-actions">
            <button
              type="button"
              className="q-btn"
              disabled={busy}
              onClick={() => void setStatus({ threadId, status: resolved ? "open" : "resolved" })}
            >
              {resolved ? "Reopen" : "Resolve"}
            </button>
            <button type="button" className="q-btn" disabled={busy} onClick={() => void addToActions()}>
              Add to actions
            </button>
          </div>
        ) : null
      }
    >
      {!threadId && !draft && (
        <p className="q-panel-note">
          A thread opens here when a target is picked on the page: the target, the
          conversation between the team and the agent, and the two ways it ends.
        </p>
      )}

      {draft && !threadId && (
        <p className="q-panel-note">
          Reviewing <strong>{draft.label}</strong>. Ask a question and the agent answers
          from the best source it has; tag a teammate and it stays out of the way.
        </p>
      )}

      {threadId && messages === undefined && <SkeletonLines lines={4} />}

      {messages?.map((message) => (
        <MessageRow key={message._id} message={message} />
      ))}

      {steps && (
        <div className="q-msg is-agent">
          <AgentSteps steps={steps} title="Quorum is working" doneTitle="Quorum answered" />
        </div>
      )}

      {threadActions && threadActions.length > 0 && (
        <div className="q-panel-block">
          <span className="q-panel-block-label">Actions from this thread</span>
          {threadActions.map((action) => (
            <div key={action._id} className="q-action">
              <span className="q-action-title">{action.title}</span>
              <span className="q-action-target">{action.targetDescription}</span>
              <span className="q-action-scope">{action.scopeNotes}</span>
            </div>
          ))}
        </div>
      )}

      {(threadId || draft) && me && (
        <Composer
          users={users}
          busy={busy}
          placeholder={
            threadId ? `Reply as ${me.name}…` : `Ask about ${draft?.label ?? "this"}…`
          }
          onSend={send}
        />
      )}
    </SidePanel>
  );
}
