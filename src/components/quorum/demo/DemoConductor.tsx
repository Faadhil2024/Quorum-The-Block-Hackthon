"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { script, type Stage } from "./script";
import "./conductor.css";

/* ───────────────────────────────────────────────────────────────
   The demo conductor.

   /docs/09 wants the presenter to walk the scenario with the right
   arrow while the product behaves normally: no screen swapping, no
   canned frames. So this component owns exactly two things — where
   we are in the script, and whether the current step is still
   running. Every step is handed to the review layer, which performs
   it through the same code paths a mouse would reach.

   Three rules keep it safe on stage:
   · a step that has already written to Convex is not written twice
     when the presenter walks back over it (shift+→ forces a rerun);
   · a failed step — Context.dev being the likely one — says so and
     lets the run continue;
   · typing anywhere never advances the script.
   ─────────────────────────────────────────────────────────────── */

type Status = "idle" | "running" | "failed";

export function DemoConductor({ run }: { run: (stage: Stage) => void | Promise<void> }) {
  const [index, setIndex] = useState(-1);
  const [status, setStatus] = useState<Status>("idle");
  const performed = useRef<Set<string>>(new Set());
  const busy = useRef(false);
  /* The cursor also lives in a ref: the key handler both reads and
     moves it, and a state updater is not a place to run a step. */
  const cursor = useRef(-1);

  const perform = useCallback(
    async (at: number, force: boolean) => {
      const step = script[at];
      if (!step) return;
      if (performed.current.has(step.id) && !force) return;

      busy.current = true;
      setStatus("running");

      try {
        await run(step.stage);
        performed.current.add(step.id);
        setStatus("idle");
      } catch {
        setStatus("failed");
      } finally {
        busy.current = false;
      }
    },
    [run],
  );

  useEffect(() => {
    const isTyping = (target: EventTarget | null) => {
      const element = target as HTMLElement | null;
      const tag = element?.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || element?.isContentEditable === true;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      if (busy.current) return;

      event.preventDefault();

      if (event.key === "ArrowLeft") {
        cursor.current = Math.max(cursor.current - 1, -1);
        setIndex(cursor.current);
        return;
      }

      const next = Math.min(cursor.current + 1, script.length - 1);
      cursor.current = next;
      setIndex(next);
      void perform(next, event.shiftKey);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [perform]);

  const step = index >= 0 ? script[index] : null;

  return (
    <div className="q-conductor" data-quorum-overlay="">
      <span className="q-conductor-count">
        {step ? `${index + 1} / ${script.length}` : `0 / ${script.length}`}
      </span>

      <span className={`q-conductor-label${status === "running" ? " is-running" : ""}`}>
        {step?.label ?? "Press → to run the demo script"}
      </span>

      {status === "failed" && <span className="q-conductor-failed">step failed · → to carry on</span>}

      {step?.external && status !== "failed" && (
        <span className="q-conductor-note">live fetch</span>
      )}

      <span className="q-conductor-keys">→ next · ← back</span>
    </div>
  );
}
