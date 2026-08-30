"use client";

import { useSyncExternalStore } from "react";
import { ReviewOverlay } from "./ReviewOverlay";

/* ───────────────────────────────────────────────────────────────
   ReviewMount — puts the review chrome over the cloned host app.

   On by default: /demo/playground is the preview a team reviews, and
   the review layer is the product. Two ways out of it, both needed:

   · `?review=0` returns the clone to exactly the app it came from,
     for showing the "before" beside the "after".
   · Inside an iframe it never mounts. The case study at /demo/intro
     embeds the prototype, and those embeds must not each grow their
     own floating bar.

   The flag is read from `window.location` rather than through
   `useSearchParams`, because that hook opts every page under this
   layout out of static rendering — a real cost paid by the whole
   demo for one switch that only matters on the client.
   ─────────────────────────────────────────────────────────────── */

/* The URL does not change under the overlay without a navigation
   that remounts it, so the store never has to notify. */
const subscribe = () => () => {};

function readFlag(): boolean {
  const params = new URLSearchParams(window.location.search);
  const framed = window !== window.parent;
  return params.get("review") !== "0" && !framed;
}

export function ReviewMount() {
  const on = useSyncExternalStore(subscribe, readFlag, () => false);

  if (!on) return null;
  return <ReviewOverlay />;
}
