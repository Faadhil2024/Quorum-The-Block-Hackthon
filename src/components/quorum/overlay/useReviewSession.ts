"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";

import { api } from "../../../../convex/_generated/api";
import type { Doc } from "../../../../convex/_generated/dataModel";
import { useActor, type ActorId } from "@/lib/quorum/identity";

/* ───────────────────────────────────────────────────────────────
   The review session: who is here, what they are reviewing, and the
   heartbeat that keeps them visible to everyone else.

   Everything below is a live Convex subscription, so a second window
   — or a teammate on another machine pointed at the same deployment
   — appears in the presence stack without a refresh.
   ─────────────────────────────────────────────────────────────── */

const HEARTBEAT_MS = 10_000;
/* Someone is "here" if they beat within the last three intervals.
   Bucketed to the interval so the query argument is stable between
   ticks and the subscription is not torn down every render. */
const PRESENCE_WINDOW_MS = HEARTBEAT_MS * 3;

export type ReviewSession = {
  preview: Doc<"previews"> | null | undefined;
  users: Doc<"users">[];
  me: Doc<"users"> | null;
  actorId: ActorId;
  setActor: (next: ActorId) => void;
  present: Doc<"users">[];
};

export function useReviewSession(
  surface: "playground" | "workspace",
  projectKey = "malbank",
): ReviewSession {
  const [actorId, setActor] = useActor();

  const preview = useQuery(api.previews.getByProjectKey, { projectKey });
  const users = useQuery(api.users.list);
  const me = users?.find((user) => user.externalId === actorId) ?? null;

  const heartbeat = useMutation(api.presence.heartbeat);
  const [tick, setTick] = useState(() => Math.floor(Date.now() / HEARTBEAT_MS));

  useEffect(() => {
    const id = setInterval(
      () => setTick(Math.floor(Date.now() / HEARTBEAT_MS)),
      HEARTBEAT_MS,
    );
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!preview || !me) return;
    void heartbeat({
      previewId: preview._id,
      userId: me._id,
      surface,
      currentRoute: window.location.pathname,
    });
  }, [heartbeat, preview, me, surface, tick]);

  const presence = useQuery(
    api.presence.listActiveWithUsers,
    preview
      ? { previewId: preview._id, activeSince: tick * HEARTBEAT_MS - PRESENCE_WINDOW_MS }
      : "skip",
  );

  return {
    preview,
    users: users ?? [],
    me,
    actorId,
    setActor,
    present: (presence ?? []).map((row) => row.user).filter((user) => user !== null),
  };
}
