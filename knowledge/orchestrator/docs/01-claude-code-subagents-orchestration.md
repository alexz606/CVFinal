# Running the team with Claude Code subagents

**Source:** Claude Code docs, Create custom subagents: https://code.claude.com/docs/en/sub-agents
(fetched in full as markdown, Dec 2026, Claude Code 2.1.334 in the research environment)

## Starting the orchestrator
- "**Run the whole session as a subagent.** Pass `--agent <name>` to start a session where the main thread itself takes
  on that subagent's tool restrictions and model": `claude --agent orchestrator`. "a custom subagent's system prompt
  replaces the default Claude Code system prompt entirely". It can be made the project default with
  `"agent": "orchestrator"` in `.claude/settings.json`.
- Other ways to invoke: natural language ("Use the orchestrator subagent to …"), or an @-mention
  (`@agent-orchestrator`), which "tells Claude to run the subagent for one task".

## Which experts it may spawn
- "When an agent runs as the main thread with `claude --agent`, it can spawn subagents using the Agent tool. To restrict
  which subagent types it can spawn, use `Agent(agent_type)` syntax in the `tools` field." Our orchestrator lists all 12 experts.
- "The `Agent(agent_type)` allowlist syntax applies only to an agent running as the main thread … In a subagent
  definition, listing `Agent` in `tools` lets that subagent spawn subagents of its own while the depth limit allows it,
  but any type list inside the parentheses is ignored."
- Nesting: "a subagent can spawn subagents of its own, up to three layers below the main conversation."
  `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` changes it. Experts set `disallowedTools: Agent, SendMessage`, so they can neither spawn nor message each other.

## Models (see docs/agent-brains.md)
Order of precedence (docs, "Choose a model"): 1) the per-invocation `model` parameter, 2) the `model` field in the
subagent's definition, 3) `CLAUDE_CODE_SUBAGENT_MODEL`, 4) the parent's model. "By default, a nested subagent you define
runs on the model of its parent … To run the nested subagent on another model, set its `model` field". So: every expert
has an explicit `model:`, and **the orchestrator never passes `model` when spawning**. Check with `/tasks`.

## Running experts in parallel
- Pattern "Run parallel research: For independent investigations, spawn multiple subagents to work simultaneously … Each
  subagent explores its area independently, then Claude synthesizes the findings."
- Concurrency: "By default, at least 20 subagents can run at once in a session." Beyond that, spawning fails with
  `Concurrent subagent limit reached` (`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` changes it). Our largest batch is about 5.
- Warning: "Running many subagents that each return detailed results can consume significant context". Ask for summaries.
- Background: "custom subagents Claude spawns from the main conversation already start in the background". `background: true`
  in frontmatter keeps one in the background.

## Chaining (handoffs)
"For multi-step workflows, ask Claude to use subagents in sequence. Each subagent completes its task and returns results to
Claude, which then passes relevant context to the next subagent." That is our "handoffs through the orchestrator" rule.

## What an expert sees (so delegations must be self-contained)
"Each subagent starts with a fresh, isolated context window. It doesn't see your conversation history, the skills you've
already invoked, or the files Claude has already read." Its initial context is: its system prompt, **the task message the
orchestrator writes**, CLAUDE.md files, a git status snapshot, and its **preloaded skills**. So paste the needed inputs
(doc sections, interface contracts, earlier handoff reports) into each task.

## Resuming
Finished subagents can be resumed with their context intact (SendMessage to the subagent's id/name). Use this for follow-up
fixes by the same expert instead of starting fresh.

## When not to delegate
"Use the main conversation when: The task needs frequent back-and-forth … Multiple phases share significant context … You're
making a quick, targeted change". Small integration fixes can stay with the orchestrator.

## Found in the build: the orchestrator may run WITHOUT the Agent tool (D-000)
The `Agent` tool is only available to an agent that runs as the **main thread** (`claude --agent orchestrator`) or to a
subagent that lists it and is within the depth limit. In this build the orchestrator ran as a **nested subagent that had no
`Agent` tool**, so it could not spawn experts itself. Working pattern (recorded in `docs/decisions.md` D-000):
- The orchestrator writes each **delegation** exactly as it would for `Agent` (goal, owner, inputs pasted in, outputs, done-when,
  out of scope) and ends its turn with them.
- The **main session spawns the experts** from those delegations, unchanged and without a `model` parameter, and **returns
  every Handoff report verbatim** to the orchestrator (resume it with its id or name).
- **Routing and decisions stay with the orchestrator**: the main session does not reinterpret reports, merge scopes or decide
  conflicts. The orchestrator reads the reports, decides, writes the decision into `docs/decisions.md` and issues the next
  delegations. Tell the experts this too: they still only reply with a Handoff report and never contact each other.
- Check first: if `Agent` is not in your tool list, say so in the plan and use this pattern instead of improvising.
