"use client";

import { useRef, useState } from "react";

import type { Doc } from "../../../../convex/_generated/dataModel";

/* ───────────────────────────────────────────────────────────────
   Composer — one input for questions to the agent and replies to
   people, because in a review they are the same act.

   `@` opens the cast. Tagging a human is also what tells the agent
   to stay out of the way: the thread is waiting on a person, and a
   confident paragraph from a model on top of that is noise.
   ─────────────────────────────────────────────────────────────── */

const MENTION_AT_CARET = /@(\w*)$/;

export function isQuestion(text: string): boolean {
  return text.trim().endsWith("?");
}

export function mentionedUsers(text: string, users: Doc<"users">[]): Doc<"users">[] {
  return users.filter((user) => new RegExp(`@${user.name}\\b`, "i").test(text));
}

export function Composer({
  users,
  placeholder,
  busy = false,
  onSend,
}: {
  users: Doc<"users">[];
  placeholder: string;
  busy?: boolean;
  onSend: (text: string) => void | Promise<void>;
}) {
  const [value, setValue] = useState("");
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const candidates = users.filter((user) =>
    mentionQuery ? user.name.toLowerCase().startsWith(mentionQuery.toLowerCase()) : true,
  );

  const update = (next: string) => {
    setValue(next);
    const match = MENTION_AT_CARET.exec(next);
    setMentionQuery(match ? match[1] : null);
  };

  const insertMention = (user: Doc<"users">) => {
    update(`${value.replace(MENTION_AT_CARET, "")}@${user.name} `);
    setMentionQuery(null);
    inputRef.current?.focus();
  };

  const submit = async () => {
    const text = value.trim();
    if (!text || busy) return;
    setValue("");
    setMentionQuery(null);
    await onSend(text);
  };

  return (
    <div className="q-composer">
      {mentionQuery !== null && candidates.length > 0 && (
        <div className="q-mentions" role="listbox">
          {candidates.map((user) => (
            <button
              key={user._id}
              type="button"
              className="q-mention"
              onClick={() => insertMention(user)}
            >
              <span className="q-mention-name">{user.name}</span>
              <span className="q-mention-role">{user.role}</span>
            </button>
          ))}
        </div>
      )}

      <textarea
        ref={inputRef}
        className="q-composer-input"
        rows={2}
        value={value}
        placeholder={placeholder}
        onChange={(event) => update(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            void submit();
          }
        }}
      />

      <div className="q-composer-foot">
        <span className="q-composer-hint">
          {isQuestion(value) ? "a question — the agent will answer" : "@ to tag · ↵ to send"}
        </span>
        <button
          type="button"
          className="q-btn is-primary"
          disabled={!value.trim() || busy}
          onClick={() => void submit()}
        >
          Send
        </button>
      </div>
    </div>
  );
}
