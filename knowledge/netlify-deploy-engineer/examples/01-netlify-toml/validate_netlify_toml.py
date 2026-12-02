"""Example 01 — lint a netlify.toml against this project's hosting policy.

Run: python3 validate_netlify_toml.py [path/to/netlify.toml]
Checks (docs/04 + knowledge/netlify-deploy-engineer/docs):
  * TOML parses; [build] publish = "public", empty command (static site, no build step)
  * no functions / edge functions / plugins / environment (no server, no keys)
  * long-lived `immutable` caching ONLY on versioned paths (/vendor/<lib>/<version>/... or *.wasm)
  * .wasm rule sets Content-Type application/wasm
  * a CSP exists, allows 'wasm-unsafe-eval' in script-src, and restricts workers to 'self'
"""
import sys, tomllib, pathlib

path = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).with_name("netlify.toml"))
cfg = tomllib.loads(path.read_text())
errors = []

build = cfg.get("build", {})
if build.get("publish") != "public": errors.append('build.publish must be "public"')
if build.get("command", "") != "": errors.append("build.command must be empty (no build step)")
for forbidden in ("functions", "edge_functions", "plugins"):
    if forbidden in cfg: errors.append(f"[{forbidden}] not allowed: the app is static-only")
if build.get("environment"): errors.append("no build environment variables / keys allowed")

rules = cfg.get("headers", [])
for r in rules:
    values = {k.lower(): v for k, v in r.get("values", {}).items()}
    cc = values.get("cache-control", "")
    if "immutable" in cc and not (r["for"].startswith("/vendor/") or r["for"].endswith(".wasm")):
        errors.append(f'{r["for"]}: immutable caching only for versioned vendor paths')
    if r["for"].endswith(".wasm") and values.get("content-type") != "application/wasm":
        errors.append(f'{r["for"]}: must set Content-Type application/wasm')

csp = next((v for r in rules for k, v in r.get("values", {}).items() if k.lower() == "content-security-policy"), None)
if not csp:
    errors.append("missing Content-Security-Policy")
else:
    directives = {d.strip().split()[0]: d.strip().split()[1:] for d in csp.split(";") if d.strip()}
    if "'wasm-unsafe-eval'" not in directives.get("script-src", []) and "'unsafe-eval'" not in directives.get("script-src", []):
        errors.append("script-src must allow 'wasm-unsafe-eval' for opencv.js")
    if directives.get("worker-src") != ["'self'"]:
        errors.append("worker-src must be 'self'")

print(f"{path}: {len(rules)} header rules, publish={build.get('publish')!r}")
for e in errors: print("ERROR:", e)
print("OK" if not errors else f"FAILED ({len(errors)} problems)")
sys.exit(1 if errors else 0)
