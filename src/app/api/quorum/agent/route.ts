import { NextResponse } from "next/server";

import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { answerQuestion } from "@/lib/quorum/agent";
import { convexServerClient } from "@/lib/quorum/convex-server";
import { AGENT_EXTERNAL_ID } from "@/lib/quorum/cast";

/* The agent turn: route the question, answer from the source that
   actually has it, and write the answer into the thread so every
   subscribed window receives it at the same time. */

type Body = {
  threadId?: string;
  question?: string;
  targetKey?: string;
  breadcrumb?: string[];
};

export async function POST(request: Request) {
  let body: Body;

  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
  }

  const { threadId, question } = body;
  if (typeof threadId !== "string" || typeof question !== "string" || !question.trim()) {
    return NextResponse.json({ error: "threadId and question are required" }, { status: 400 });
  }

  try {
    const answer = await answerQuestion(question, {
      targetKey: body.targetKey,
      breadcrumb: body.breadcrumb,
    });

    const convex = convexServerClient();
    const agent = await convex.query(api.users.getByExternalId, {
      externalId: AGENT_EXTERNAL_ID,
    });
    if (!agent) {
      return NextResponse.json(
        { error: "The agent user is missing — run `npx convex run seed:demo`" },
        { status: 503 },
      );
    }

    await convex.mutation(api.messages.create, {
      threadId: threadId as Id<"threads">,
      authorType: "agent",
      authorUserId: agent._id,
      content: answer.content,
      messageKind: answer.needsHuman ? "status" : "answer",
      sourceType: answer.sourceType,
      sourceMeta: answer.sourceMeta,
    });

    return NextResponse.json({
      route: answer.route,
      steps: answer.steps,
      needsHuman: answer.needsHuman,
      sourceType: answer.sourceType,
    });
  } catch (error) {
    /* A thread that silently stops answering is worse in a review
       than one that says the turn failed. */
    const detail = error instanceof Error ? error.message : "unknown error";
    console.error("[quorum] agent turn failed", error);
    return NextResponse.json({ error: `Agent turn failed: ${detail}` }, { status: 500 });
  }
}
