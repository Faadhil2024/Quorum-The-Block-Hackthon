import { mutation, query, type DatabaseReader } from "./_generated/server";
import { v } from "convex/values";

import type { Id } from "./_generated/dataModel";

const status = v.union(v.literal("open"), v.literal("resolved"));
const anchor = v.union(
  v.object({
    type: v.literal("element"),
    selector: v.string(),
    breadcrumb: v.array(v.string()),
    rect: v.optional(
      v.object({ x: v.number(), y: v.number(), width: v.number(), height: v.number() }),
    ),
  }),
  v.object({
    type: v.literal("region"),
    x: v.number(),
    y: v.number(),
    width: v.number(),
    height: v.number(),
    viewportWidth: v.number(),
    viewportHeight: v.number(),
  }),
);

type ListArgs = { previewId: Id<"previews">; status?: "open" | "resolved" };

function threadsByPreview(db: DatabaseReader, args: ListArgs) {
  if (args.status) {
    return db
      .query("threads")
      .withIndex("by_preview_status", (q) =>
        q.eq("previewId", args.previewId).eq("status", args.status!),
      )
      .order("desc")
      .collect();
  }
  return db
    .query("threads")
    .withIndex("by_preview", (q) => q.eq("previewId", args.previewId))
    .order("desc")
    .collect();
}

export const listByPreview = query({
  args: { previewId: v.id("previews"), status: v.optional(status) },
  handler: ({ db }, args) => threadsByPreview(db, args),
});

/* The same list, plus what a row in the workspace shows without
   opening the thread: who is in it, how many messages, the last one. */
export const listByPreviewWithSummary = query({
  args: { previewId: v.id("previews"), status: v.optional(status) },
  handler: async ({ db }, args) => {
    const threads = await threadsByPreview(db, args);

    return Promise.all(
      threads.map(async (thread) => {
        const messages = await db
          .query("messages")
          .withIndex("by_thread", (q) => q.eq("threadId", thread._id))
          .collect();
        const participants = (
          await Promise.all(thread.participantIds.map((id) => db.get(id)))
        ).filter((user) => user !== null);

        return {
          ...thread,
          participants,
          messageCount: messages.length,
          lastMessage: messages.at(-1) ?? null,
        };
      }),
    );
  },
});

export const get = query({
  args: { threadId: v.id("threads") },
  handler: async ({ db }, { threadId }) => {
    const thread = await db.get(threadId);
    if (!thread) return null;

    const participants = (
      await Promise.all(thread.participantIds.map((id) => db.get(id)))
    ).filter((user) => user !== null);
    return { ...thread, participants };
  },
});

/* Anyone who speaks in a thread belongs to it — that is how a tagged
   PM joins the faces on the marker without a separate invite step. */
export const addParticipant = mutation({
  args: { threadId: v.id("threads"), userId: v.id("users") },
  handler: async ({ db }, { threadId, userId }) => {
    const thread = await db.get(threadId);
    if (!thread) throw new Error("Thread not found");
    if (thread.participantIds.includes(userId)) return;

    await db.patch(threadId, {
      participantIds: [...thread.participantIds, userId],
      updatedAt: Date.now(),
    });
  },
});

export const create = mutation({
  args: {
    previewId: v.id("previews"),
    title: v.string(),
    anchor,
    createdByUserId: v.id("users"),
    participantIds: v.array(v.id("users")),
  },
  handler: async ({ db }, args) => {
    if (!(await db.get(args.previewId))) throw new Error("Preview not found");
    if (!(await db.get(args.createdByUserId))) throw new Error("Creating user not found");

    const now = Date.now();
    const participantIds = Array.from(
      new Set([args.createdByUserId, ...args.participantIds]),
    );

    return db.insert("threads", {
      previewId: args.previewId,
      title: args.title.trim(),
      status: "open",
      anchorType: args.anchor.type,
      anchorData: args.anchor,
      createdByUserId: args.createdByUserId,
      createdAt: now,
      updatedAt: now,
      participantIds,
      actionCount: 0,
    });
  },
});

export const setStatus = mutation({
  args: { threadId: v.id("threads"), status },
  handler: async ({ db }, { threadId, status: nextStatus }) => {
    if (!(await db.get(threadId))) throw new Error("Thread not found");
    await db.patch(threadId, { status: nextStatus, updatedAt: Date.now() });
  },
});
