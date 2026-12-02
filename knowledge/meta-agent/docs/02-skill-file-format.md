# Claude Code skills: format and rules

**Source:** Extend Claude with skills: https://code.claude.com/docs/en/skills (fetched in full as markdown, Dec 2026)

## Location and name
- Project skills: `.claude/skills/<skill-name>/SKILL.md`. The command name comes from "Frontmatter `name` or the
  directory name" (e.g. `.claude/skills/deploy-staging/SKILL.md` → `/deploy-staging`).
- Names can't contain `<`, `>`, control or invisible characters, or leading/trailing/double spaces.

## Frontmatter
"All fields are optional. Only `description` is recommended so Claude knows when to use the skill." "Field names use
lowercase words separated by hyphens, except `when_to_use`." Frontmatter is read only if `---` is the first line. If the
YAML doesn't parse, "the skill still loads with no fields set".
| Field | Use |
|---|---|
| `description` | what it does and when to use it. "Put the key use case first: the combined description and when_to_use text is truncated at 1,536 characters" |
| `when_to_use` | extra trigger phrases |
| `disable-model-invocation: true` | only the user can run it (e.g. `/deploy`). It also **can't be preloaded into subagents** |
| `user-invocable: false` | only Claude can run it (background knowledge); hidden from the `/` menu |
| `allowed-tools`, `disallowed-tools` | tool grants/removals while the skill is active |
| `context: fork` + `agent` | run the skill inside a subagent |
| `paths` | glob patterns that activate the skill |
| `arguments`, `argument-hint` | `$name` substitution |

## Content lifecycle
"In a regular session, skill descriptions are loaded into context so Claude knows what's available, but full skill content
only loads when invoked. Subagents with preloaded skills work differently: the full skill content is injected at startup."

## Supporting files
"Skills can include multiple files in their directory. This keeps SKILL.md focused on the essentials while letting Claude
access detailed reference material only when needed." Reference them from SKILL.md so Claude knows when to load them.

## Team conventions
- One skill per roster skill (S1–S26). The owner and users are written at the top of each SKILL.md.
- Skills hold **rules**. `knowledge/<agent>/` holds **reference notes and verified examples**. When a retro finds a
  repeated mistake, add a rule to the skill and the evidence to knowledge.
