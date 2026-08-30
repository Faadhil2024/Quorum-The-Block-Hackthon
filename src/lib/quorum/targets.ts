import componentMapJson from "../../../fixtures/context/component-map.json";

/* ───────────────────────────────────────────────────────────────
   Turning a point on the host product into a thread target.

   Two paths, in order:

   1. The element sits inside something the team hand-mapped in
      /fixtures/context/component-map.json — it carries
      `data-q-target`, and the curated breadcrumb is used verbatim.
      That is what makes the scripted target read as
      `Dashboard / SpendingSummary / AIInsightPrompt` rather than as
      `div / div / button`.

   2. Nothing is mapped. The breadcrumb is derived from the DOM
      instead, so review still works anywhere on the page — the
      point of the review layer is that it does not require the host
      to be instrumented.

   Client-safe: no filesystem, unlike /lib/quorum/fixtures.ts.
   ─────────────────────────────────────────────────────────────── */

export type TargetMapping = {
  key: string;
  label: string;
  breadcrumb: string[];
  surface: string;
  sharedWith: string[];
  sharedComponentNote: string;
};

export const targets = componentMapJson.targets as TargetMapping[];

export function findTargetMapping(key: string | null | undefined): TargetMapping | undefined {
  if (!key) return undefined;
  return targets.find((target) => target.key === key);
}

export type ElementTarget = {
  /** The mapped key, when the element is inside a curated target. */
  targetKey?: string;
  label: string;
  breadcrumb: string[];
  selector: string;
  rect: { x: number; y: number; width: number; height: number };
};

/** Ignore Quorum's own chrome when hit-testing the product beneath it. */
export function isQuorumChrome(element: Element | null): boolean {
  return element?.closest("[data-quorum-overlay]") !== null && element !== null;
}

function readableName(element: Element): string | null {
  const label = element.getAttribute("aria-label") ?? element.getAttribute("alt");
  if (label) return label.trim().slice(0, 32);

  const text = (element as HTMLElement).innerText?.trim();
  if (text && text.length <= 32 && !text.includes("\n")) return text;

  return null;
}

/* A path the browser can resolve again after a re-render: ids where
   they exist, otherwise position among siblings. Good enough to
   re-anchor a marker, and it degrades to the stored rect when the
   element is genuinely gone. */
function cssPath(element: Element): string {
  const parts: string[] = [];
  let node: Element | null = element;

  while (node && node.nodeType === 1 && parts.length < 6) {
    if (node.id) {
      parts.unshift(`#${CSS.escape(node.id)}`);
      break;
    }

    const targetKey = node.getAttribute("data-q-target");
    if (targetKey) {
      parts.unshift(`[data-q-target="${targetKey}"]`);
      break;
    }

    const parent: Element | null = node.parentElement;
    if (!parent) {
      parts.unshift(node.tagName.toLowerCase());
      break;
    }

    const index = Array.from(parent.children).indexOf(node) + 1;
    parts.unshift(`${node.tagName.toLowerCase()}:nth-child(${index})`);
    node = parent;
  }

  return parts.join(" > ");
}

/* The DOM-derived breadcrumb: the nearest few ancestors that carry a
   name worth showing, oldest first. */
function derivedBreadcrumb(element: Element): string[] {
  const crumbs: string[] = [];

  let node: Element | null = element;
  while (node && crumbs.length < 3) {
    const name =
      node.getAttribute("data-q-name") ??
      (node.tagName === "MAIN" ? "Main" : null) ??
      (node.tagName === "TABLE" ? "Table" : null) ??
      (node === element ? readableName(node) : null);

    if (name) crumbs.unshift(name);
    node = node.parentElement;
  }

  if (crumbs.length === 0) crumbs.push(element.tagName.toLowerCase());
  return crumbs;
}

export function describeElement(element: Element): ElementTarget {
  const mapped = element.closest("[data-q-target]");
  const mapping = findTargetMapping(mapped?.getAttribute("data-q-target"));
  const anchorElement = mapping ? (mapped as Element) : element;
  const box = anchorElement.getBoundingClientRect();

  const breadcrumb = mapping ? mapping.breadcrumb : derivedBreadcrumb(element);

  return {
    targetKey: mapping?.key,
    label: mapping?.label ?? breadcrumb[breadcrumb.length - 1] ?? "Element",
    breadcrumb,
    selector: cssPath(anchorElement),
    rect: { x: box.x, y: box.y, width: box.width, height: box.height },
  };
}

/** The element under a point, skipping Quorum's own layer. */
export function elementAtPoint(x: number, y: number): Element | null {
  const stack = document.elementsFromPoint(x, y);
  return stack.find((element) => !isQuorumChrome(element)) ?? null;
}
