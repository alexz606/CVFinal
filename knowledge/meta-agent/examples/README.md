# Meta-agent worked examples

| # | Example | Shows | Result |
|---|---|---|---|
| 01 | `01-valid-agent-and-skill/good/` (agent `palette-namer` + skill `palette-naming`) vs `bad/agents/broken.md` | a correct, minimal subagent wired to a skill; and the classic mistake: unquoted description containing `: ` | ✅ good parses (PyYAML) and validates; ⚠️ bad: **PyYAML rejects it, but `claude plugin validate` 2.1.334 passed it** |
| 02 | `02-team-consistency-check/check_team.py` | checks the whole team: YAML parses, required fields, skills exist and are used, ≤ 32 per agent, roster ↔ agents, only the orchestrator spawns, knowledge folders present, "Before you answer" present | ✅ `TEAM OK` on the final repo |

```bash
cd knowledge/meta-agent/examples/01-valid-agent-and-skill/good && claude plugin validate agents
python3 -c "import yaml;yaml.safe_load(open('knowledge/meta-agent/examples/01-valid-agent-and-skill/bad/agents/broken.md').read().split('---\n')[1])"
python3 knowledge/meta-agent/examples/02-team-consistency-check/check_team.py      # from the repo root; needs PyYAML
```

## Recorded output (2026-12-02, Claude Code 2.1.334)
```
good/: √ Validation passed      bad/: √ Validation passed   ← validator did not catch it
parses: good/agents/palette-namer.md ['color','description','disallowedTools','model','name','skills']
YAML ERROR: bad/agents/broken.md mapping values are not allowed here
```
Lesson: don't rely on one validator. Quote every description and run check_team.py before pushing team changes.
