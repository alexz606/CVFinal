---
name: agent-design-and-prompting
description: "Write and tune Claude Code subagents (.claude/agents/*.md) and skills (.claude/skills/*/SKILL.md) for this team: frontmatter rules, skills preloading, tool limits, handoff contracts and retrospectives. Use when adding, fixing or improving an agent or skill."
---

# Agent design and prompting

Owner: `meta-agent` · Used by: `orchestrator`

Source: https://code.claude.com/docs/en/sub-agents and https://code.claude.com/docs/en/skills

## Subagent files (`.claude/agents/<name>.md`)
- YAML frontmatter must start on line 1. Required: `name` (no `:`; lowercase-hyphen ids) and
  `description` (when to delegate; keep it short — all descriptions share a 15,000-token budget).
- Useful fields: `tools` / `disallowedTools`, `model` (`inherit`, `sonnet`, `opus`, ...),
  `skills` (list; full content of each is **preloaded at startup**, max 32), `color`,
  `effort`, `maxTurns`, `memory`, `isolation: worktree`.
- Field names are camelCase and must match exactly — unknown fields are silently ignored.
- The body is the subagent's system prompt. Subagents start fresh: they get their prompt,
  the delegation message, CLAUDE.md files, git status and preloaded skills — not the parent
  conversation.
- Team rule: only the `orchestrator` has the `Agent` and `SendMessage` tools. Experts set
  `disallowedTools: Agent, SendMessage`, so they can neither spawn nor message each other, and all handoffs
  go through the orchestrator. The orchestrator resumes a finished expert with `SendMessage`.
- Every agent has a knowledge folder `knowledge/<agent>/` (`docs/` = sourced reference notes,
  `examples/` = verified worked examples) and a "Before you answer" section telling it to read that folder
  first and prefer it over memory. Run `knowledge/meta-agent/examples/02-team-consistency-check/check_team.py`
  after any team change.

## Skill files (`.claude/skills/<name>/SKILL.md`)
- Directory name = command name (`/opencv-js-api`). Frontmatter `description` first sentence =
  key use case (description + `when_to_use` are truncated at 1,536 characters).
- Do **not** set `disable-model-invocation: true` on skills that agents preload — such skills
  cannot be preloaded.
- Keep `SKILL.md` focused; put long references in sibling files and link them.

## Changing the team
1. Edit `docs/expert-roster.md` (roles, skill matrix) first — it is the source of truth.
2. Update the agent's `skills:` list and the skill files to match.
3. Validate: `claude plugin validate .claude/agents` (parses frontmatter), or run
   `claude --debug` and search the debug log for skipped files / unrecognized fields.
4. Retro (phase 5): collect what went wrong from handoff reports; turn repeated mistakes into
   explicit rules in the relevant skill, not in long agent prompts.

## Lessons from the build
- **Orchestrator without the Agent tool** (D-000): a nested orchestrator may lack `Agent`. The main session spawns the experts from
  the orchestrator's delegations (no `model` parameter) and returns each Handoff report unchanged; routing and decisions stay with the
  orchestrator. Put this in the delegation preamble; do not give experts `Agent`/`SendMessage` to work around it.
- **Never trust one source of truth that can lag:** examples and linters written before a decision go stale (the example netlify
  linter allowed a CSP on `/*`). Re-run `knowledge/_tools/verify-all.sh` and `check_team.py` after every decision that changes a
  contract, and fix the examples in the same batch.
- Turn each repeated mistake into one rule plus an evidence path in the skill (this section is the pattern).
