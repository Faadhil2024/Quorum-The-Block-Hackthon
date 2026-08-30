/* ───────────────────────────────────────────────────────────────
   The seeded cast, as plain values.

   Kept out of identity.ts deliberately: that module is `"use client"`,
   and a server route importing a constant from it gets a client
   reference proxy rather than the string. The agent then writes its
   messages as `undefined`.
   ─────────────────────────────────────────────────────────────── */

export const ACTORS = ["u_maya", "u_rohan", "u_arun"] as const;
export type ActorId = (typeof ACTORS)[number];

export const AGENT_EXTERNAL_ID = "u_agent";

/** Accepts `rohan` as well as `u_rohan`, so `?as=rohan` reads well. */
export function normalizeActor(value: string | null): ActorId | null {
  if (!value) return null;
  const withPrefix = value.startsWith("u_") ? value : `u_${value}`;
  return (ACTORS as readonly string[]).includes(withPrefix) ? (withPrefix as ActorId) : null;
}
