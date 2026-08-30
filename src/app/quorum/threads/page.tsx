"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "convex/react";

import { api } from "../../../../convex/_generated/api";
import type { Doc, Id } from "../../../../convex/_generated/dataModel";
import {
  Avatar,
  AvatarStack,
  SkeletonLines,
  SourceChip,
  SourceChips,
  type Person,
  type Provenance,
} from "@/components/quorum/primitives";
import { Rich } from "@/components/quorum/overlay/Rich";
import "@/components/quorum/overlay/overlay.css";

/* ───────────────────────────────────────────────────────────────
   Threads — the two-column workspace, read from Convex.

   Every number here is derived from stored rows, so a thread opened
   in another window moves the counts in this one without a reload.
   Nothing renders a zero before its subscription resolves — a
   skeleton holds the space instead, because not having counted yet
   is not the same as having counted nothing.
   ─────────────────────────────────────────────────────────────── */

const FILTERS = ["Open", "Resolved", "Actions"] as const;
type Filter = (typeof FILTERS)[number];

const ROLE_LABEL: Record<Doc<"users">["role"], string> = {
  pm: "PM",
  designer: "Designer",
  engineer: "Engineer",
  agent: "Agent",
};

const SOURCE_LABEL: Record<string, { label: string; provenance: Provenance }> = {
  repo: { label: "Product rationale", provenance: "cited" },
  internal_doc: { label: "Design review playbook", provenance: "cited" },
  analytics: { label: "Analytics precedent", provenance: "fetched" },
  context_dev: { label: "External reference · Context.dev", provenance: "fetched" },
  human: { label: "Needs a person", provenance: "human" },
  system: { label: "Quorum", provenance: "inferred" },
};

/** A one-line preview: no emphasis marks, no paragraph breaks. */
function plain(text: string): string {
  return text.replace(/\*\*/g, "").replace(/\s*\n+\s*/g, " ");
}

/* The workspace shows the conversation itself, not a count of it: a
   reviewer arriving after the session needs the reasoning and the
   sources, which is the whole reason the thread was worth keeping. */
function ThreadConversation({ threadId }: { threadId: Id<"threads"> }) {
  const messages = useQuery(api.messages.listByThreadWithAuthors, { threadId });

  if (messages === undefined) return <SkeletonLines lines={3} />;

  return (
    <div className="q-ws-convo">
      {messages.map((message) => {
        const source = message.sourceType ? SOURCE_LABEL[message.sourceType] : null;
        return (
          <div key={message._id} className={`q-msg${message.authorType === "agent" ? " is-agent" : ""}`}>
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
            <Rich text={message.content} />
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
      })}
    </div>
  );
}

function toPerson(user: Doc<"users">): Person {
  return {
    id: user._id,
    name: user.name,
    role: ROLE_LABEL[user.role],
    active: user.isActive,
    avatarUrl: user.avatarUrl,
  };
}

export default function ThreadsPage() {
  const [filter, setFilter] = useState<Filter>("Open");
  const [selectedId, setSelectedId] = useState<Id<"previews"> | null>(null);
  const [expandedId, setExpandedId] = useState<Id<"threads"> | null>(null);

  const previews = useQuery(api.previews.listWithCounts);
  const selected = previews?.find((p) => p._id === selectedId) ?? previews?.[0] ?? null;

  /* `"skip"` holds the hook in place while there is no preview to ask
     about — the alternative is a conditional hook. */
  const threads = useQuery(
    api.threads.listByPreviewWithSummary,
    selected && filter !== "Actions"
      ? { previewId: selected._id, status: filter === "Resolved" ? "resolved" : "open" }
      : "skip",
  );
  const actions = useQuery(
    api.actions.listByPreview,
    selected ? { previewId: selected._id } : "skip",
  );

  return (
    <>
      <header className="q-ws-head">
        <h1 className="q-ws-h1">Threads</h1>
        <span className="q-ws-head-note">live · Convex</span>
      </header>

      <div className="q-ws-cols">
        {/* ── left: reviews ─────────────────────────────────── */}
        <section className="q-ws-col" aria-label="Reviews">
          <div className="q-ws-col-head">
            <span className="q-ws-col-t">Reviews</span>
            <div className="q-ws-filters" role="group" aria-label="Filter threads">
              {FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  className={filter === f ? "is-on" : ""}
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="q-ws-col-body">
            {previews === undefined && <SkeletonLines lines={3} />}

            {previews?.map((preview) => (
              <div
                key={preview._id}
                className={preview._id === selected?._id ? "q-ws-row is-on" : "q-ws-row"}
                role="button"
                tabIndex={0}
                aria-current={preview._id === selected?._id}
                onClick={() => setSelectedId(preview._id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setSelectedId(preview._id);
                }}
              >
                <span className="q-ws-row-t">{preview.name}</span>
                <span className="q-ws-row-url">{preview.url}</span>
                <div className="q-ws-row-meta">
                  <span className="q-ws-open">{preview.openCount} open</span>
                  <span className="q-ws-sep">·</span>
                  <span>{preview.resolvedCount} resolved</span>
                  <span className="q-ws-sep">·</span>
                  <span>{preview.actionCount} actions</span>
                  <span style={{ marginLeft: "auto" }}>
                    <AvatarStack
                      people={preview.participants.map(toPerson)}
                      size={20}
                      showPresence={false}
                    />
                  </span>
                </div>
              </div>
            ))}

            {previews?.length === 0 && (
              <div className="q-ws-empty">
                <p className="q-ws-empty-s">
                  Nothing is seeded on this deployment. Run{" "}
                  <code>npx convex run seed:demo</code> to load the participants and
                  the Malbank preview.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* ── right: selected review ────────────────────────── */}
        <section className="q-ws-col" aria-label="Review detail">
          <div className="q-ws-col-head">
            <span className="q-ws-col-t">Review</span>
          </div>

          <div className="q-ws-col-body">
            {!selected ? (
              <div className="q-ws-empty">
                <p className="q-ws-empty-s">
                  {previews === undefined
                    ? "Connecting to the deployment…"
                    : "Select a review."}
                </p>
              </div>
            ) : (
              <div className="q-ws-detail">
                <div className="q-ws-detail-head">
                  <div>
                    <h2 className="q-ws-detail-t">{selected.name}</h2>
                    <Link className="q-ws-detail-url" href={selected.url}>
                      {selected.url}
                      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"
                           fill="none" stroke="currentColor" strokeWidth="1.2"
                           strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3.5 1.5h5v5M8.5 1.5L3 7M6 8.5H1.5V4" />
                      </svg>
                    </Link>
                  </div>
                  <div className="q-ws-detail-side">
                    <AvatarStack people={selected.participants.map(toPerson)} size={26} />
                  </div>
                </div>

                <div className="q-ws-stats">
                  <div className="q-ws-stat"><b>{selected.openCount}</b><span>Open</span></div>
                  <div className="q-ws-stat"><b>{selected.resolvedCount}</b><span>Resolved</span></div>
                  <div className="q-ws-stat"><b>{selected.actionCount}</b><span>Actions</span></div>
                </div>

                {filter !== "Actions" && (
                  <div className="q-ws-section">
                    <h3 className="q-ws-section-h">
                      Conversations{filter === "Resolved" ? " · resolved" : ""}
                    </h3>

                    {threads === undefined && <SkeletonLines lines={2} />}

                    {threads?.length === 0 && (
                      <div className="q-ws-ghost">
                        <span className="q-ws-ghost-label">Nothing yet</span>
                        <p className="q-ws-empty-s">
                          Threads opened against {selected.url} appear here, each
                          anchored to the element or region it was opened on.
                        </p>
                      </div>
                    )}

                    {threads?.map((thread) => (
                      <div
                        key={thread._id}
                        className={expandedId === thread._id ? "q-ws-row is-on" : "q-ws-row"}
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          setExpandedId((current) =>
                            current === thread._id ? null : thread._id,
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            setExpandedId((current) =>
                              current === thread._id ? null : thread._id,
                            );
                          }
                        }}
                      >
                        <span className="q-ws-row-t">{thread.title}</span>
                        {thread.lastMessage && (
                          <span className="q-ws-row-url">{plain(thread.lastMessage.content)}</span>
                        )}
                        <div className="q-ws-row-meta">
                          <span>{thread.anchorType} anchor</span>
                          <span className="q-ws-sep">·</span>
                          <span>{thread.messageCount} messages</span>
                          <span className="q-ws-sep">·</span>
                          <span>{thread.actionCount} actions</span>
                          <span style={{ marginLeft: "auto" }}>
                            <AvatarStack
                              people={thread.participants.map(toPerson)}
                              size={20}
                              showPresence={false}
                            />
                          </span>
                        </div>

                        {expandedId === thread._id && (
                          <ThreadConversation threadId={thread._id} />
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="q-ws-section">
                  <h3 className="q-ws-section-h">Actions</h3>

                  {actions === undefined && <SkeletonLines lines={2} />}

                  {actions?.length === 0 && (
                    <div className="q-ws-ghost">
                      <span className="q-ws-ghost-label">Nothing yet</span>
                      <p className="q-ws-empty-s">
                        Action items synthesised from those threads, each carrying its
                        target, scope and acceptance guidance.
                      </p>
                    </div>
                  )}

                  {actions?.map((action) => (
                    <div key={action._id} className="q-ws-row">
                      <span className="q-ws-row-t">{action.title}</span>
                      <span className="q-ws-row-url">{action.targetDescription}</span>
                      <p className="q-ws-action-line">{action.summary}</p>
                      <p className="q-ws-action-line is-scope">{action.scopeNotes}</p>
                      <div className="q-ws-row-meta">
                        <span>{action.acceptanceNotes}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
