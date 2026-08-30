"use client";

import type { Rect } from "@/components/quorum/primitives";
import { describeElement, type ElementTarget } from "@/lib/quorum/targets";

/* ───────────────────────────────────────────────────────────────
   Anchors — how a thread stays attached to the product.

   An element anchor stores the selector, so the marker re-finds its
   target after a re-render, a resize, or a layout change, and only
   falls back to the rect it was created with when the element is
   genuinely gone.

   A region anchor stores page coordinates, not viewport ones: a
   drawn rectangle belongs to the document, and it must not slide up
   the page when someone scrolls.
   ─────────────────────────────────────────────────────────────── */

export type ElementAnchor = {
  type: "element";
  selector: string;
  breadcrumb: string[];
  rect?: Rect;
};

export type RegionAnchor = {
  type: "region";
  x: number;
  y: number;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
};

export type Anchor = ElementAnchor | RegionAnchor;

export type Draft = {
  anchor: Anchor;
  label: string;
  targetKey?: string;
  breadcrumb: string[];
};

export function draftFromElement(element: Element): Draft {
  const target: ElementTarget = describeElement(element);

  return {
    anchor: {
      type: "element",
      selector: target.selector,
      breadcrumb: target.breadcrumb,
      rect: target.rect,
    },
    label: target.label,
    targetKey: target.targetKey,
    breadcrumb: target.breadcrumb,
  };
}

export function draftFromRegion(viewportRect: Rect): Draft {
  return {
    anchor: {
      type: "region",
      x: viewportRect.x + window.scrollX,
      y: viewportRect.y + window.scrollY,
      width: viewportRect.width,
      height: viewportRect.height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    },
    label: "Region",
    breadcrumb: ["Region"],
  };
}

/** Viewport coordinates for an anchor right now, or null if it is off. */
export function anchorRect(anchor: Anchor): Rect | null {
  if (anchor.type === "region") {
    return {
      x: anchor.x - window.scrollX,
      y: anchor.y - window.scrollY,
      width: anchor.width,
      height: anchor.height,
    };
  }

  try {
    const element = document.querySelector(anchor.selector);
    if (element) {
      const box = element.getBoundingClientRect();
      if (box.width > 0 || box.height > 0) {
        return { x: box.x, y: box.y, width: box.width, height: box.height };
      }
    }
  } catch {
    /* A stored selector can be invalid after a host change; fall through. */
  }

  return anchor.rect ?? null;
}

export function anchorLabel(anchor: Anchor): string {
  return anchor.type === "element" ? anchor.breadcrumb.join(" / ") : "Drawn region";
}
