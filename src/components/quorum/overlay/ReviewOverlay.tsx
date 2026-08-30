"use client";

import { useCallback, useRef, useState } from "react";
import { useQuery } from "convex/react";

import {
  AvatarStack,
  FloatingToolbar,
  InspectHighlight,
  OverlayPassive,
  OverlayRoot,
  Popover,
  PopoverEmpty,
  PopoverRow,
  ToolbarButton,
  ToolbarGroup,
} from "@/components/quorum/primitives";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { ACTORS, type ActorId } from "@/lib/quorum/identity";
import { QuorumMark } from "../QuorumMark";
import { ThreadMarkers } from "./ThreadMarkers";
import { ThreadPanel } from "./ThreadPanel";
import { useReviewSession } from "./useReviewSession";
import { useTargetPicker } from "./useTargetPicker";
import type { Draft } from "./anchors";
import "./overlay.css";

/* ───────────────────────────────────────────────────────────────
   ReviewOverlay — the review layer over the host product.

   It owns three things and delegates the rest: which tool is held,
   which thread is open, and the draft target between a click on the
   page and the first message of a thread. Everything with meaning —
   threads, messages, actions, presence — lives in Convex and arrives
   here as a subscription, so two windows reviewing the same preview
   are looking at the same review.
   ─────────────────────────────────────────────────────────────── */

type Mode = "browse" | "select" | "draw";

function IconCursor() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 2l9 7-4 .8L11 14l-2 1-2-4.2L4 13z" />
    </svg>
  );
}

function IconDraw() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2.5" y="3.5" width="11" height="9" strokeDasharray="3 2.4" />
    </svg>
  );
}

function IconHand() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M5 8.5V4.2a1 1 0 112 0v3.6m0-.4V3.2a1 1 0 112 0v4.2m0-.3V4.4a1 1 0 112 0v5.1c0 2.2-1.3 3.9-3.4 3.9S5.6 12 5 10.6L4 8.6a1 1 0 011.6-1.1z" />
    </svg>
  );
}

function IconThread() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z" />
    </svg>
  );
}

function IconAction() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 8.4l2.8 2.8L13 4" />
    </svg>
  );
}

export function ReviewOverlay() {
  const { preview, users, me, actorId, setActor, present } = useReviewSession("playground");

  const threads = useQuery(
    api.threads.listByPreviewWithSummary,
    preview ? { previewId: preview._id } : "skip",
  );
  const actions = useQuery(
    api.actions.listByPreview,
    preview ? { previewId: preview._id } : "skip",
  );

  const [mode, setMode] = useState<Mode>("select");
  const [showResolved, setShowResolved] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [activeThreadId, setActiveThreadId] = useState<Id<"threads"> | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  const threadsRef = useRef<HTMLButtonElement | null>(null);
  const actionsRef = useRef<HTMLButtonElement | null>(null);
  const actorRef = useRef<HTMLButtonElement | null>(null);
  const [openSurface, setOpenSurface] = useState<"threads" | "actions" | "actor" | null>(null);

  const onPick = useCallback((picked: Draft) => {
    setDraft(picked);
    setActiveThreadId(null);
    setPanelOpen(true);
  }, []);

  const { hover, marquee, drawSurfaceProps } = useTargetPicker({
    mode: mode === "draw" ? "draw" : "select",
    enabled: mode !== "browse",
    onPick,
  });

  const openThread = (threadId: Id<"threads">) => {
    setDraft(null);
    setActiveThreadId(threadId);
    setPanelOpen(true);
    setOpenSurface(null);
  };

  const all = threads ?? [];
  const visible = showResolved ? all : all.filter((thread) => thread.status === "open");
  const openCount = all.filter((thread) => thread.status === "open").length;

  const toggle = (surface: "threads" | "actions" | "actor") =>
    setOpenSurface((current) => (current === surface ? null : surface));

  return (
    <OverlayRoot>
      {/* Selection feedback: never intercepts a click meant for the page. */}
      <OverlayPassive>
        <InspectHighlight
          rect={mode === "select" && !panelOpen ? (hover?.rect ?? null) : null}
          label={hover?.label}
        />
        {marquee && <InspectHighlight rect={marquee} variant="tentative" label="region" />}
        {draft && draft.anchor.type === "element" && draft.anchor.rect && (
          <InspectHighlight rect={draft.anchor.rect} variant="selected" label={draft.label} />
        )}
      </OverlayPassive>

      {mode === "draw" && <div className="q-draw-surface" {...drawSurfaceProps} />}

      <ThreadMarkers threads={visible} activeThreadId={activeThreadId} onOpen={openThread} />

      <FloatingToolbar>
        <ToolbarGroup label="Quorum">
          <span className="q-brand">
            <QuorumMark size={15} />
            Review
          </span>
        </ToolbarGroup>

        <ToolbarGroup label="Mode">
          <ToolbarButton
            icon={<IconHand />}
            active={mode === "browse"}
            onClick={() => setMode("browse")}
            title="Use the product normally"
          >
            Browse
          </ToolbarButton>
          <ToolbarButton
            icon={<IconCursor />}
            active={mode === "select"}
            onClick={() => setMode("select")}
            title="Select an element"
          >
            Select
          </ToolbarButton>
          <ToolbarButton
            icon={<IconDraw />}
            active={mode === "draw"}
            onClick={() => setMode("draw")}
            title="Draw over a region"
          >
            Draw
          </ToolbarButton>
        </ToolbarGroup>

        <ToolbarGroup label="Review">
          <ToolbarButton
            ref={threadsRef}
            icon={<IconThread />}
            count={threads ? openCount : "—"}
            active={openSurface === "threads"}
            onClick={() => toggle("threads")}
            title="Threads"
          >
            Threads
          </ToolbarButton>
          <ToolbarButton
            ref={actionsRef}
            icon={<IconAction />}
            count={actions ? actions.length : "—"}
            active={openSurface === "actions"}
            onClick={() => toggle("actions")}
            title="Actions"
          >
            Actions
          </ToolbarButton>
        </ToolbarGroup>

        <ToolbarGroup label="Present">
          <span className="q-present">
            <AvatarStack
              people={present.map((user) => ({
                id: user._id,
                name: user.name,
                role: user.role,
                active: true,
              }))}
              size={22}
            />
          </span>
          <ToolbarButton
            ref={actorRef}
            active={openSurface === "actor"}
            onClick={() => toggle("actor")}
            title="Review as someone else"
          >
            {me?.name ?? "…"}
          </ToolbarButton>
        </ToolbarGroup>
      </FloatingToolbar>

      <Popover
        open={openSurface === "threads"}
        anchorRef={threadsRef}
        onClose={() => setOpenSurface(null)}
        heading="Threads"
        minWidth={300}
      >
        <PopoverRow onClick={() => setShowResolved((value) => !value)}>
          {showResolved ? "Hide resolved" : "Show resolved"}
        </PopoverRow>

        {visible.length === 0 && (
          <PopoverEmpty>
            No threads yet. Select an element or draw a region to open one.
          </PopoverEmpty>
        )}

        {visible.map((thread) => (
          <PopoverRow
            key={thread._id}
            onClick={() => openThread(thread._id)}
            hint={thread.status === "resolved" ? "resolved" : `${thread.messageCount} msg`}
          >
            {thread.title}
          </PopoverRow>
        ))}

        <PopoverRow onClick={() => window.open("/quorum/threads", "_blank")} hint="↗">
          Open the Quorum workspace
        </PopoverRow>
      </Popover>

      <Popover
        open={openSurface === "actions"}
        anchorRef={actionsRef}
        onClose={() => setOpenSurface(null)}
        heading="Actions"
        minWidth={320}
      >
        {(actions ?? []).length === 0 && (
          <PopoverEmpty>No actions yet. They are synthesised from a thread.</PopoverEmpty>
        )}

        {(actions ?? []).map((action) => (
          <PopoverRow key={action._id} onClick={() => openThread(action.threadId)} hint="created">
            {action.title}
          </PopoverRow>
        ))}
      </Popover>

      <Popover
        open={openSurface === "actor"}
        anchorRef={actorRef}
        onClose={() => setOpenSurface(null)}
        heading="Review as"
        minWidth={220}
      >
        {ACTORS.map((id: ActorId) => {
          const user = users.find((candidate) => candidate.externalId === id);
          return (
            <PopoverRow
              key={id}
              onClick={() => {
                setActor(id);
                setOpenSurface(null);
              }}
              hint={id === actorId ? "you" : user?.role}
            >
              {user?.name ?? id}
            </PopoverRow>
          );
        })}
      </Popover>

      <ThreadPanel
        preview={preview ?? null}
        me={me}
        users={users}
        threadId={activeThreadId}
        draft={draft}
        open={panelOpen}
        onClose={() => {
          setPanelOpen(false);
          setDraft(null);
        }}
        onThreadCreated={(threadId) => {
          setDraft(null);
          setActiveThreadId(threadId);
        }}
      />
    </OverlayRoot>
  );
}
