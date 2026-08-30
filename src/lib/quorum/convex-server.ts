import "server-only";

import { ConvexHttpClient } from "convex/browser";

/* The agent writes its own messages and actions into Convex from the
   server, rather than handing them back for the browser to insert.
   The thread is a shared surface: every window subscribed to it sees
   the answer the moment it lands, including the ones that did not ask
   the question. */

let client: ConvexHttpClient | undefined;

export function convexServerClient(): ConvexHttpClient {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) throw new Error("NEXT_PUBLIC_CONVEX_URL is not configured");

  client ??= new ConvexHttpClient(url);
  return client;
}
