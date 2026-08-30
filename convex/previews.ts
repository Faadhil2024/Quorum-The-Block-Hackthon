import { query } from "./_generated/server";
import { v } from "convex/values";

export const list = query({
  args: {},
  handler: ({ db }) => db.query("previews").collect(),
});

/* The reviews list: every preview with the counts and faces shown
   beside it. Counts are derived on read rather than denormalised —
   the demo has one preview and a handful of threads, and a stale
   counter reads worse on stage than an extra index scan. */
export const listWithCounts = query({
  args: {},
  handler: async ({ db }) => {
    const previews = await db.query("previews").collect();

    return Promise.all(
      previews.map(async (preview) => {
        const threads = await db
          .query("threads")
          .withIndex("by_preview", (q) => q.eq("previewId", preview._id))
          .collect();
        const actions = await db
          .query("actions")
          .withIndex("by_preview", (q) => q.eq("previewId", preview._id))
          .collect();

        const participantIds = Array.from(
          new Set(threads.flatMap((thread) => thread.participantIds)),
        );
        const participants = (await Promise.all(participantIds.map((id) => db.get(id))))
          .filter((user) => user !== null);

        return {
          ...preview,
          openCount: threads.filter((thread) => thread.status === "open").length,
          resolvedCount: threads.filter((thread) => thread.status === "resolved").length,
          actionCount: actions.length,
          participants,
        };
      }),
    );
  },
});

export const getByProjectKey = query({
  args: { projectKey: v.string() },
  handler: ({ db }, { projectKey }) =>
    db.query("previews").withIndex("by_project_key", (q) => q.eq("projectKey", projectKey)).unique(),
});
