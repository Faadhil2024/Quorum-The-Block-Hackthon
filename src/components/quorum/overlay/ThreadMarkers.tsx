"use client";

import { useEffect, useState } from "react";

import type { Rect } from "@/components/quorum/primitives";
import type { Doc, Id } from "../../../../convex/_generated/dataModel";
import { anchorRect, type Anchor } from "./anchors";

/* ───────────────────────────────────────────────────────────────
   Thread markers — every conversation, pinned to the thing it is
   about.

   Positions are re-measured rather than stored: the host product
   animates, reflows and scrolls, and a marker that stays where the
   thread was created stops meaning anything the first time the
   layout moves.
   ─────────────────────────────────────────────────────────────── */

const MEASURE_MS = 500;

export type MarkerThread = Doc<"threads"> & { participants?: Doc<"users">[] };

function useMeasuredRects(threads: MarkerThread[]) {
  const [rects, setRects] = useState<Record<string, Rect | null>>({});

  useEffect(() => {
    const measure = () => {
      const next: Record<string, Rect | null> = {};
      for (const thread of threads) {
        next[thread._id] = anchorRect(thread.anchorData as Anchor);
      }
      setRects(next);
    };

    measure();
    const id = setInterval(measure, MEASURE_MS);
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);

    return () => {
      clearInterval(id);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [threads]);

  return rects;
}

export function ThreadMarkers({
  threads,
  activeThreadId,
  onOpen,
}: {
  threads: MarkerThread[];
  activeThreadId: Id<"threads"> | null;
  onOpen: (threadId: Id<"threads">) => void;
}) {
  const rects = useMeasuredRects(threads);

  return (
    <>
      {threads.map((thread, index) => {
        const rect = rects[thread._id];
        if (!rect) return null;

        const active = thread._id === activeThreadId;
        const initials = thread.participants?.[0]?.name.slice(0, 1) ?? String(index + 1);

        return (
          <button
            key={thread._id}
            type="button"
            className={[
              "q-marker",
              active ? "is-active" : "",
              thread.status === "resolved" ? "is-resolved" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            style={{ left: rect.x + rect.width - 14, top: rect.y - 14 }}
            onClick={() => onOpen(thread._id)}
            title={thread.title}
          >
            <span className="q-marker-face">{initials}</span>
            {thread.actionCount > 0 && <span className="q-marker-dot" aria-hidden="true" />}
          </button>
        );
      })}
    </>
  );
}
