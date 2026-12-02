# Claude Code subagent files: format and rules

**Source:** Create custom subagents: https://code.claude.com/docs/en/sub-agents (fetched in full as markdown, Dec 2026)

## File and location
- Project subagents live in `.claude/agents/*.md` (user scope: `~/.claude/agents/`). "Claude Code watches
  `~/.claude/agents/` and `.claude/agents/` … the next delegation uses the updated definition, with no restart needed."
- "Subagent files use YAML frontmatter for configuration, followed by the system prompt in Markdown." "Subagents receive
  this system prompt plus basic environment details like the working directory, not the Claude Code system prompt."

## Frontmatter (fields we use)
| Field | Rule |
|---|---|
| `name` | required; at most 256 chars; "Names can't contain `:`"; the filename doesn't have to match |
| `description` | required; "When Claude should delegate to this subagent". "Keep descriptions brief": the combined descriptions have a 15,000-token startup limit |
| `tools` | allowlist, comma string or YAML list. Omitted means inherit everything. `Agent(a, b)` restricts spawnable types (main-thread only) |
| `disallowedTools` | denylist, "removed from inherited or specified list" |
| `model` | `sonnet`, `opus`, `haiku`, `fable`, a full ID, or `inherit` |
| `skills` | "Skills to preload into the subagent's context at startup. The full skill content is injected". Up to the first 32 |
| `color` | `red`, `blue`, `green`, `yellow`, `purple`, `orange`, `pink`, `cyan` |
| others | `permissionMode`, `maxTurns`, `memory`, `background`, `effort`, `isolation: worktree`, `hooks`, `mcpServers`, `omitClaudeMd`, `initialPrompt` |
"Multi-word field names use camelCase … and must match the table exactly: Claude Code ignores a field it doesn't recognize
without reporting an error."

## Files Claude Code skips
No `name` (treated as documentation); opening `---` not on line 1; name starting with `-`, containing `:`, or > 256
chars; `name` without `description`; "YAML that doesn't parse: Claude Code reads no fields from the file, skips it".
Debug with `claude --debug` (search the log for `does not recognize or apply`).

**Verified pitfall (examples/01):** an unquoted description containing `: ` makes the YAML invalid (PyYAML: "mapping
values are not allowed here"), so the agent would be skipped. Yet `claude plugin validate <dir>` on 2.1.334 reported
"Validation passed". Always quote descriptions (`description: "…"`) and also check with a real YAML parser (examples/02).

## Preloading skills
"This field controls which skills are preloaded, not which skills the subagent can access … To prevent a subagent from
invoking skills entirely, omit `Skill` from the tools list". "You can't preload skills that set
`disable-model-invocation: true`". "If a listed skill is missing or disabled … Claude Code skips it and logs a warning".

## Tools and messaging (team rule)
- Only the orchestrator has `Agent`. Experts: `disallowedTools: Agent, SendMessage`, so they can neither spawn nor message
  siblings. The sibling roster "appears only when the subagent's tools include SendMessage".
- The orchestrator needs `SendMessage` to resume a finished expert ("Claude uses the SendMessage tool with the agent's ID
  or name as the to field to resume it").

## Context at startup
Fresh context: the system prompt, the task message, CLAUDE.md files, git status, preloaded skills (and the sibling roster
if it has SendMessage). It does not see the parent conversation, so knowledge must be in files or in the task message.
