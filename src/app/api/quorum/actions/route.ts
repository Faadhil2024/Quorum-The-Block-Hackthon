import { NextResponse } from "next/server";

import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { synthesizeAction } from "@/lib/quorum/agent";
import { convexServerClient } from "@/lib/quorum/convex-server";
import { AGENT_EXTERNAL_ID } from "@/lib/quorum/cast";

/* "Add to actions": the agent reads the thread it is standing in and
   synthesises the action item from it — title, summary, target,
   scope constraint, acceptance guidance — then records both the
   action and a short note in the thread saying it did. */

type Body = { threadId?: string; targetKey?: string; breadcrumb?: string[] };

export async function POST(request: Request) {
  let body: Body;

  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
  }

  if (typeof body.threadId !== "string") {
    return NextResponse.json({ error: "threadId is required" }, { status: 400 });
  }
  const threadId = body.threadId as Id<"threads">;

  const convex = convexServerClient();
  const [thread, messages, agent] = await Promise.all([
    convex.query(api.threads.get, { threadId }),
    convex.query(api.messages.listByThread, { threadId }),
    convex.query(api.users.getByExternalId, { externalId: AGENT_EXTERNAL_ID }),
  ]);

  if (!thread) return NextResponse.json({ error: "Thread not found" }, { status: 404 });

  const anchor = thread.anchorData;
  const action = synthesizeAction({
    threadTitle: thread.title,
    humanMessages: messages
      .filter((message) => message.authorType === "human")
      .map((message) => message.content),
    targetKey: body.targetKey,
    breadcrumb:
      body.breadcrumb ?? (anchor.type === "element" ? anchor.breadcrumb : undefined),
  });

  const actionId = await convex.mutation(api.actions.create, {
    previewId: thread.previewId,
    threadId,
    ...action,
  });

  if (agent) {
    await convex.mutation(api.messages.create, {
      threadId,
      authorType: "agent",
      authorUserId: agent._id,
      content: `Recorded an action: **${action.title}**. ${action.summary}\n\nScope: ${action.scopeNotes}`,
      messageKind: "summary",
      sourceType: "system",
      sourceMeta: { title: "Action", excerpt: action.targetDescription },
    });
  }

  return NextResponse.json({ actionId, action });
}
