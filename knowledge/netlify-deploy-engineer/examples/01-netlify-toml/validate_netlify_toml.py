"""Example 01 — lint a netlify.toml against this project's hosting policy.

Run: python3 validate_netlify_toml.py [path/to/netlify.toml]
Checks (docs/04 + knowledge/netlify-deploy-engineer/docs):
  * TOML parses; [build] publish = "public", empty command (static site, no build step)
  * no functions / edge functions / plugins / environment (no server, no keys)
  * long-lived `immutable` caching ONLY on versioned paths (/vendor/<lib>/<version>/... or *.wasm)
  * .wasm rule sets Content-Type application/wasm
  * D-003: no CSP on /*; the page CSP (explicit HTML paths) has 'wasm-unsafe-eval' but NOT 'unsafe-eval' and worker-src 'self';
    the worker CSP is on /worker.js only and has 'unsafe-eval' AND connect-src 'self' data:; each of "/", "/index.html",
    "/worker.js" is matched by exactly one CSP rule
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

import re

def matches(pattern, p):  # Netlify path matching: exact, or "*" matching any characters including "/"
    if "*" not in pattern: return pattern == p
    return re.fullmatch(".*".join(re.escape(x) for x in pattern.split("*")), p) is not None

def csp_of(rule):
    return next((v for k, v in rule.get("values", {}).items() if k.lower() == "content-security-policy"), None)

def directives_of(csp):
    return {d.strip().split()[0]: d.strip().split()[1:] for d in csp.split(";") if d.strip()}

csp_rules = [r for r in rules if csp_of(r)]
if not csp_rules: errors.append("missing Content-Security-Policy")
for r in csp_rules:
    d = directives_of(csp_of(r)); script = d.get("script-src", [])
    if r["for"] == "/*": errors.append("no CSP on /*: it would reach /worker.js (D-003)")
    elif r["for"] == "/worker.js":
        if "'unsafe-eval'" not in script: errors.append("/worker.js CSP needs 'unsafe-eval' (opencv.js Embind new Function)")
        if "'wasm-unsafe-eval'" not in script: errors.append("/worker.js CSP needs 'wasm-unsafe-eval'")
        if d.get("connect-src") != ["'self'", "data:"]: errors.append("/worker.js CSP needs connect-src 'self' data: (opencv.js fetches its data: Wasm)")
    else:
        if "'wasm-unsafe-eval'" not in script: errors.append(f"{r['for']}: page CSP must allow 'wasm-unsafe-eval'")
        if "'unsafe-eval'" in script: errors.append(f"{r['for']}: page CSP must NOT contain 'unsafe-eval' (worker only)")
        if d.get("worker-src") != ["'self'"]: errors.append(f"{r['for']}: worker-src must be 'self'")
if not any(r["for"] == "/worker.js" for r in csp_rules): errors.append("missing the /worker.js CSP rule")
for p in ("/", "/index.html", "/worker.js"):
    n = sum(1 for r in csp_rules if matches(r["for"], p))
    if n != 1: errors.append(f"{p} is matched by {n} CSP rules; it must be exactly 1")

print(f"{path}: {len(rules)} header rules, publish={build.get('publish')!r}")
for e in errors: print("ERROR:", e)
print("OK" if not errors else f"FAILED ({len(errors)} problems)")
sys.exit(1 if errors else 0)
