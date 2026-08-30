"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { Rect } from "@/components/quorum/primitives";
import { elementAtPoint, isQuorumChrome } from "@/lib/quorum/targets";
import { draftFromElement, draftFromRegion, type Draft } from "./anchors";

/* ───────────────────────────────────────────────────────────────
   Picking a target out of the host product.

   Select mode listens on the capture phase and swallows the click:
   during a review, clicking the AI nudge must open a thread about
   it, not navigate into the assistant. The host stays untouched —
   no wrapper, no instrumentation, nothing to remove afterwards.

   Draw mode is a marquee over the page for feedback that is not
   about one element ("this whole row reads as noise"), which is the
   selection non-technical reviewers reach for first.
   ─────────────────────────────────────────────────────────────── */

export type Hover = { rect: Rect; label: string } | null;

const MIN_REGION = 12;

function normalizeRect(a: { x: number; y: number }, b: { x: number; y: number }): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

export function useTargetPicker({
  mode,
  enabled,
  onPick,
}: {
  mode: "select" | "draw";
  enabled: boolean;
  onPick: (draft: Draft) => void;
}) {
  const [hover, setHover] = useState<Hover>(null);
  const [marquee, setMarquee] = useState<Rect | null>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);

  /* ── select ─────────────────────────────────────────────────── */
  useEffect(() => {
    if (!enabled || mode !== "select") return;

    const onMove = (event: MouseEvent) => {
      const element = elementAtPoint(event.clientX, event.clientY);
      if (!element || element === document.body || element === document.documentElement) {
        setHover(null);
        return;
      }

      const draft = draftFromElement(element);
      const rect = draft.anchor.type === "element" ? draft.anchor.rect : null;
      setHover(rect ? { rect, label: draft.breadcrumb.join(" / ") } : null);
    };

    const onClick = (event: MouseEvent) => {
      if (isQuorumChrome(event.target as Element)) return;

      const element = elementAtPoint(event.clientX, event.clientY);
      if (!element) return;

      /* The host must not also act on this click. */
      event.preventDefault();
      event.stopPropagation();

      setHover(null);
      onPick(draftFromElement(element));
    };

    document.addEventListener("mousemove", onMove, true);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("mousemove", onMove, true);
      document.removeEventListener("click", onClick, true);
      setHover(null);
    };
  }, [enabled, mode, onPick]);

  /* ── draw ───────────────────────────────────────────────────── */
  const onPointerDown = useCallback((event: React.PointerEvent) => {
    dragStart.current = { x: event.clientX, y: event.clientY };
    setMarquee({ x: event.clientX, y: event.clientY, width: 0, height: 0 });
    (event.target as Element).setPointerCapture?.(event.pointerId);
  }, []);

  const onPointerMove = useCallback((event: React.PointerEvent) => {
    if (!dragStart.current) return;
    setMarquee(normalizeRect(dragStart.current, { x: event.clientX, y: event.clientY }));
  }, []);

  const onPointerUp = useCallback(
    (event: React.PointerEvent) => {
      const start = dragStart.current;
      dragStart.current = null;
      setMarquee(null);
      if (!start) return;

      const rect = normalizeRect(start, { x: event.clientX, y: event.clientY });
      /* A stray click in draw mode is not a region. */
      if (rect.width < MIN_REGION || rect.height < MIN_REGION) return;

      onPick(draftFromRegion(rect));
    },
    [onPick],
  );

  return {
    /* Derived, not cleared: leaving select mode must drop the
       highlight in the same render as the mode change. */
    hover: enabled && mode === "select" ? hover : null,
    marquee,
    drawSurfaceProps: { onPointerDown, onPointerMove, onPointerUp },
  };
}
