"use client";

import { useCallback, useSyncExternalStore } from "react";

import { ACTORS, normalizeActor, type ActorId } from "./cast";

/* ───────────────────────────────────────────────────────────────
   Who the browser is acting as.

   The hackathon prototype has no auth: the scripted cast is seeded,
   and a window picks one of them. That is what makes multiplayer
   demonstrable from one machine — two windows, two actors, one
   Convex deployment, and every write shows up in both.

   Precedence: `?as=rohan` in the URL, then the last choice made in
   this browser, then the designer who opens the review.
   ─────────────────────────────────────────────────────────────── */

export { ACTORS, AGENT_EXTERNAL_ID, type ActorId } from "./cast";

const STORAGE_KEY = "quorum:actor";
const DEFAULT_ACTOR: ActorId = "u_maya";

/* The choice lives outside React: it is browser state, read the same
   way on every mount and hydration-safe because the server snapshot
   is the default rather than a guess at localStorage. */
const listeners = new Set<() => void>();
let chosen: ActorId | null = null;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot(): ActorId {
  if (chosen) return chosen;
  const fromUrl = normalizeActor(new URLSearchParams(window.location.search).get("as"));
  if (fromUrl) return fromUrl;
  return normalizeActor(window.localStorage.getItem(STORAGE_KEY)) ?? DEFAULT_ACTOR;
}

export function useActor(): [ActorId, (next: ActorId) => void] {
  const actor = useSyncExternalStore(subscribe, snapshot, () => DEFAULT_ACTOR);

  const setActor = useCallback((next: ActorId) => {
    chosen = next;
    window.localStorage.setItem(STORAGE_KEY, next);
    for (const listener of listeners) listener();
  }, []);

  return [actor, setActor];
}
