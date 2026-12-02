"""Example 02 — check that the team definition is internally consistent.

Run from the repo root:  python3 knowledge/meta-agent/examples/02-team-consistency-check/check_team.py
Checks:
  1. every .claude/agents/*.md and .claude/skills/*/SKILL.md has YAML frontmatter on line 1 that
     PARSES (a real YAML parser — `claude plugin validate` 2.1.334 passed a file PyYAML rejects)
  2. name + description present; agent names contain no ':'; no skill sets disable-model-invocation
     (such skills cannot be preloaded through `skills:`)
  3. every skill listed in an agent's `skills:` exists; every skill is used by >= 1 agent; <= 32 per agent
  4. every agent id in docs/expert-roster.md exists as an agent file and vice versa
  5. only the orchestrator may spawn or message agents (experts: disallowedTools: Agent, SendMessage)
  6. every agent has a knowledge/<name>/ folder with docs/ and examples/, and a "Before you answer" section
  7. every agent has an explicit model (opus/sonnet/haiku) and a "Who you are" section (docs/agent-brains.md)
Requires PyYAML (pip install pyyaml).
"""
import glob, os, re, sys
import yaml

root = os.getcwd()
errors = []

def frontmatter(path):
    text = open(path, encoding="utf-8").read()
    if not text.startswith("---\n"):
        errors.append(f"{path}: frontmatter must start on line 1"); return {}, text
    try:
        return yaml.safe_load(text.split("---\n")[1]) or {}, text
    except yaml.YAMLError as e:
        errors.append(f"{path}: YAML does not parse: {str(e).splitlines()[0]}"); return {}, text

skills = {}
for p in glob.glob(".claude/skills/*/SKILL.md"):
    fm, _ = frontmatter(p)
    name = os.path.basename(os.path.dirname(p))
    skills[name] = fm
    if not fm.get("description"): errors.append(f"{p}: missing description")
    if fm.get("disable-model-invocation") in (True, "true"): errors.append(f"{p}: cannot be preloaded (disable-model-invocation)")

agents, used = {}, set()
for p in glob.glob(".claude/agents/*.md"):
    fm, text = frontmatter(p)
    name = fm.get("name")
    if not name or not fm.get("description"): errors.append(f"{p}: name and description are required"); continue
    if ":" in name: errors.append(f"{p}: name may not contain ':'")
    agents[name] = fm
    lst = fm.get("skills") or []
    if len(lst) > 32: errors.append(f"{name}: more than 32 preloaded skills")
    for s in lst:
        if s not in skills: errors.append(f"{name}: unknown skill {s}")
        used.add(s)
    tools = str(fm.get("tools", "")); disallowed = str(fm.get("disallowedTools", ""))
    if name == "orchestrator":
        for needed in ("Agent", "SendMessage"):
            if needed not in tools: errors.append(f"orchestrator must have the {needed} tool")
    else:
        for blocked in ("Agent", "SendMessage"):
            if blocked not in disallowed: errors.append(f"{name}: experts must disallow {blocked} (handoffs go through the orchestrator)")
    kdir = os.path.join("knowledge", name)
    for sub in ("docs", "examples"):
        if not os.path.isdir(os.path.join(kdir, sub)) or not os.listdir(os.path.join(kdir, sub)):
            errors.append(f"{name}: knowledge/{name}/{sub}/ missing or empty")
    if "## Before you answer" not in text: errors.append(f"{name}: missing 'Before you answer' section")
    if fm.get("model") not in ("opus", "sonnet", "haiku"): errors.append(f"{name}: model must be opus, sonnet or haiku (docs/agent-brains.md)")
    if "## Who you are" not in text: errors.append(f"{name}: missing 'Who you are' (name + personality) section")

for s in set(skills) - used: errors.append(f"skill {s} is not used by any agent")

roster = open("docs/expert-roster.md", encoding="utf-8").read()
roster_ids = set(re.findall(r"\|\s*\d+(?: ★)?\s*\|\s*`([a-z0-9-]+)`", roster))
for a in roster_ids - set(agents): errors.append(f"roster agent {a} has no .claude/agents file")
for a in set(agents) - roster_ids: errors.append(f"agent {a} is not in docs/expert-roster.md")

print(f"agents={len(agents)} skills={len(skills)} roster={len(roster_ids)}")
for e in errors: print("ERROR:", e)
print("TEAM OK" if not errors else f"FAILED ({len(errors)})")
sys.exit(1 if errors else 0)
