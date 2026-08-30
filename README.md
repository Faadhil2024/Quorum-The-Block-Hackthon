# Quorum

**The collaborative decision stack for AI-native product teams.**

AI made building fast. The bottleneck moved to deciding — understanding why
something exists, validating it against real context, aligning the people who
have to agree, and turning that into a change someone can actually implement.
Quorum turns the running product into the surface where that happens.

---

## Run it

```bash
npm install
echo 'NEXT_PUBLIC_CONVEX_URL=https://<your-deployment>.convex.cloud' > .env.local
npx convex run seed:demo       # participants + the reviewable preview
npm run dev
```

The backend is a hosted Convex deployment, so two browsers pointed at the same
`NEXT_PUBLIC_CONVEX_URL` review the same product together. `CONTEXT_DEV_API_KEY`
is optional: without it the agent says the external lookup is unavailable rather
than inventing an answer.

| Route | What it is |
|---|---|
| `/quorum/threads` | The workspace. Threads and actions, after a review. |
| `/quorum/foundation` | Every design primitive, rendered live. |
| `/demo/playground` | The review host — Malbank / Aql AI. |
| `/demo/playground?review=1` | The same, with Quorum's review chrome over it. |
| `/demo/intro` | The host app's case study. |

`/` redirects to the workspace.

---

## What is in here

Quorum is a standalone project. It draws on two existing repos, and modifies
neither of them.

### The cloned host — `src/app/demo`, `src/components/demo`

A copy of **Malbank / Aql AI** (`jbchandru97/mal-ai`, deployed at
`mal-ai-three.vercel.app`) runs inside Quorum as the product a team reviews.
Cloning it rather than pointing at the live deployment means the demo has no
external dependency and the original repo is never touched.

**Treat this tree as vendored.** The only changes from source are the ones
needed to run it under `/demo`: import paths namespaced, routes re-prefixed,
and its global stylesheet scoped to `.mal-root` so its tokens and reset cannot
leak into Quorum's own surfaces. It is excluded from linting for the same
reason — see `eslint.config.mjs`.

### The design system — `src/app/globals.css`, `src/components/quorum`

Rebuilt from the interaction patterns in **Design Companion**
(`jbchandru97/design-companion`, deployed at `design-companion-nu.vercel.app`).
Patterns and tokens were extracted from its source; no product logic was
copied. The concrete findings — exact fonts, the type scale, easing curves,
duration bands, the snap-ring mechanic, the provenance marks — are written up
in [`docs/02-DESIGN.md`](docs/02-DESIGN.md).

The primitives in `src/components/quorum/primitives` are generic. None of them
knows about threads, messages, presence, or agents; product meaning is composed
on top of them.

### Fixtures — `fixtures/`

Seeded local context for the scripted demo: participants, the reviewable
preview, product rationale, the design-review playbook, analytics precedent.
[`fixtures/README.md`](fixtures/README.md) marks what is seeded and what must
stay live — the Context.dev step is real at demo time and must never fall back
to a canned answer.

### Docs — `docs/`

The source of truth, in numeric order. Scope, features, design, architecture,
data model, integrations, agent behaviour, the demo story and data, the wizard,
the build plan, the pitch.

---

## Layout

```
src/
  app/
    layout.tsx           Quorum root — fonts, tokens
    demo/                the cloned Malbank host  ← vendored
    quorum/              the workspace
  components/
    demo/                cloned Malbank components  ← vendored
    quorum/
      primitives/        generic, reusable
      overlay/           the review layer over the host
      workspace/         the workspace frame
  lib/quorum/            typed fixture access
fixtures/                seeded demo context
docs/                    the source of truth
```

---

## The review, end to end

Open `/demo/playground?review=1` and the host app carries a review layer.

1. **Select** an element — the AI nudge inside Spending Summary — or **draw**
   over a region. Either opens a thread anchored to what was picked, so the
   conversation keeps its subject when the page scrolls or re-renders.
2. **Ask.** A question goes to the agent, which answers from a source it names:
   the product rationale, the design-review playbook, analytics precedent, or
   the open web through Context.dev. When nothing documents the behaviour it
   says so and asks for the person who knows, instead of inferring.
3. **Tag a teammate.** `@Rohan` routes the question to a human; switch actor
   with `?as=rohan` in a second window and the reply lands live in the first.
4. **Turn it into work.** *Add to actions* synthesises the decision into a
   titled action with target, scope, and acceptance notes; *Resolve* closes the
   thread.
5. **Read it back** at `/quorum/threads` — the same rows, with the reasoning
   and its sources intact for whoever arrives after the session.

### Running it as a scripted demo

Add `&wizard=1` and a hairline strip appears above the toolbar: **→** walks the
scenario in [`docs/07-DEMO_STORY.md`](docs/07-DEMO_STORY.md) one beat at a time,
**←** steps back, **shift+→** replays a beat. Nothing is faked — each press
performs the same interaction a hand would, so the agent thinks, Convex is
written to, and both windows update. A beat that fails (Context.dev without a
key) says so and the run carries on. `npx convex run seed:clearReview` returns
the deployment to a clean review before a rehearsal.

---

## The three partner technologies

**Convex** is the backend, not a store behind an API. Threads, messages,
actions, presence, and previews are Convex tables (`convex/schema.ts`); every
surface subscribes with `useQuery`, so a reply, an action, or a resolve moves
both windows at once with no refetch and no socket code. The workspace counts
are derived in queries rather than cached in the client. Presence is a
heartbeat row with a three-beat liveness window.

**Context.dev** is the agent's route to evidence that is not in the repo. When
a question reaches past the codebase — how comparable finance products
introduce an AI assistant — `src/lib/quorum/agent.ts` calls Context.dev and
cites what comes back with a `fetched` provenance mark, distinct from cited
local sources and from inference. Without a key the route reports the lookup as
unavailable; the demo never fabricates an external citation.

**Devin** built the collaboration layer: the Convex schema and functions, the
overlay hit-testing and region anchoring, the thread panel, the agent routing
and its provenance rules, presence, actions, and the live workspace — on top of
a design system and a vendored host app that already existed.

All data is synthetic; the host app is a copy running locally.

---

## Status

The core journey above works against the hosted Convex deployment, by hand or
under the conductor from [`docs/09-DEMO_WIZARD.md`](docs/09-DEMO_WIZARD.md).
Context.dev is wired but unproven: without `CONTEXT_DEV_API_KEY` the external
beat reports the lookup as unavailable rather than inventing a citation.
