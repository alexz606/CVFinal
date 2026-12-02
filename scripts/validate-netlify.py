"""Lint netlify.toml against the project hosting policy (D-003, docs/security.md, docs/decisions.md D-001).

Run: python3 scripts/validate-netlify.py [path/to/netlify.toml]
Derived from knowledge/netlify-deploy-engineer/examples/01-netlify-toml/validate_netlify_toml.py, but the
CSP checks follow D-003: the page CSP sits on explicit HTML paths and the worker CSP on /worker.js only.
Checks:
  * TOML parses; [build] publish = "public", command = "" (static site, no build step)
  * no functions / edge functions / plugins / build environment (no server, no keys)
  * shared headers on /* are exactly nosniff, no-referrer, Permissions-Policy; no CSP or Cache-Control on /*
  * the page CSP is on exactly the explicit HTML paths, with Vera's exact string
  * the worker CSP is on exactly /worker.js, with Vera's exact string; no other CSP rule
  * no two rules set the same header name on the same path (checked on every public file and the key paths)
  * immutable caching only on the versioned OpenCV folder; opencv.js is present at the recorded size
  * every public/*.html page is covered by the page CSP
  * /*.wasm is served as application/wasm
Exit 0 when OK, 1 when any check fails.
"""
import pathlib
import re
import sys
import tomllib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PATH = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "netlify.toml"

PAGE_CSP = ("default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob: data:; "
            "media-src 'self' blob: mediastream:; style-src 'self'; connect-src 'self'; object-src 'none'; "
            "base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
WORKER_CSP = ("default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; connect-src 'self' data:; "
              "object-src 'none'; base-uri 'none'")
PAGE_PATHS = {"/", "/index.html", "/how-it-works", "/how-it-works.html", "/how-it-works/",
              "/resources", "/resources.html", "/resources/", "/reset", "/reset.html", "/reset/",
              "/404.html"}  # 404.html: D-010 (F10), the static page Netlify serves for unknown paths
SHARED = {"X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
          "Permissions-Policy": "camera=(self), microphone=(), geolocation=()"}
OPENCV_DIR = "/vendor/opencv/4.13.0/*"
OPENCV_SIZE = 10964323  # D-000: official 4.13.0 opencv.js, bytes

errors = []
def err(msg): errors.append(msg)

def pattern_matches(pattern, p):
    # Netlify path matching: exact path, or "*" matching any characters including "/".
    if "*" not in pattern:
        return pattern == p
    return re.fullmatch(".*".join(re.escape(part) for part in pattern.split("*")), p) is not None

def lower_values(rule):
    return {k.lower(): v for k, v in rule.get("values", {}).items()}

cfg = tomllib.loads(PATH.read_text(encoding="utf-8"))
build = cfg.get("build", {})
if build.get("publish") != "public": err('build.publish must be "public"')
if build.get("command", "") != "": err("build.command must be empty (no build step)")
for forbidden in ("functions", "edge_functions", "plugins"):
    if forbidden in cfg: err(f"[{forbidden}] not allowed: the app is static-only")
if build.get("environment"): err("no build environment variables / keys allowed")

rules = cfg.get("headers", [])
for r in rules:
    if not str(r.get("for", "")).startswith("/"): err(f"rule has a bad 'for': {r.get('for')!r}")

# Shared headers on /*.
star = [r for r in rules if r.get("for") == "/*"]
if len(star) != 1: err("exactly one [[headers]] rule must be for = \"/*\" (shared headers)")
else:
    got = lower_values(star[0])
    for name, value in SHARED.items():
        if got.get(name.lower()) != value: err(f"/* {name} must be {value!r}, found {got.get(name.lower())!r}")
    for bad in ("content-security-policy", "cache-control"):
        if bad in got: err(f"/* must not set {bad}: CSP is on explicit paths, caching on specific paths (D-003)")

# CSP rules: page CSP on the explicit HTML paths only, worker CSP on /worker.js only.
csp_rules = [(r["for"], lower_values(r)["content-security-policy"]) for r in rules
             if "content-security-policy" in lower_values(r)]
page_paths = {f for f, v in csp_rules if v == PAGE_CSP}
worker_paths = {f for f, v in csp_rules if v == WORKER_CSP}
for f, v in csp_rules:
    if v not in (PAGE_CSP, WORKER_CSP): err(f"{f}: CSP does not match Vera's page or worker string (docs/security.md)")
if "/404.html" not in page_paths: err("/404.html must carry the page CSP (D-010, F10): unknown paths are served from it")
if page_paths != PAGE_PATHS: err(f"page CSP paths differ: missing {sorted(PAGE_PATHS - page_paths)}, extra {sorted(page_paths - PAGE_PATHS)}")
if worker_paths != {"/worker.js"}: err(f"worker CSP must be on exactly /worker.js, found {sorted(worker_paths)}")

# Caching and MIME.
for r in rules:
    v = lower_values(r)
    cc = v.get("cache-control", "")
    if "immutable" in cc and r["for"] != OPENCV_DIR:
        err(f'{r["for"]}: immutable caching only on {OPENCV_DIR} (versioned vendor folder)')
    if r["for"] == OPENCV_DIR and cc != "public, max-age=31536000, immutable":
        err(f"{OPENCV_DIR} Cache-Control must be 'public, max-age=31536000, immutable'")
    if r["for"] == "/*.wasm" and v.get("content-type") != "application/wasm":
        err("/*.wasm must set Content-Type application/wasm")

# Public files: pages covered, opencv.js present, and no two rules overlap on the same header name.
publish = PATH.resolve().parent / build.get("publish", "public")
public_files = [p for p in publish.rglob("*") if p.is_file()] if publish.is_dir() else []
if not publish.is_dir(): err(f"publish folder missing: {publish}")
request_paths = {"/" + p.relative_to(publish).as_posix() for p in public_files} | PAGE_PATHS | {"/worker.js", "/vendor/opencv/4.13.0/opencv.js"}
for html in sorted(p for p in public_files if p.suffix == ".html"):
    url = "/" + html.relative_to(publish).as_posix()
    if url not in page_paths: err(f"{url}: HTML page not covered by the page CSP (add it to netlify.toml)")

for p in sorted(request_paths):
    hits = {}
    for r in rules:
        if pattern_matches(r["for"], p):
            for name in lower_values(r):
                hits.setdefault(name, []).append(r["for"])
    for name, fors in hits.items():
        if len(fors) > 1: err(f"{p}: header {name} set by several rules {fors} (overlap)")

opencv = publish / "vendor" / "opencv" / "4.13.0" / "opencv.js"
if not opencv.is_file(): err("public/vendor/opencv/4.13.0/opencv.js is missing")
elif opencv.stat().st_size != OPENCV_SIZE: err(f"opencv.js is {opencv.stat().st_size} bytes, expected {OPENCV_SIZE} (D-000)")

print(f"{PATH}: {len(rules)} header rules, publish={build.get('publish')!r}, page CSP on {len(page_paths)} paths, "
      f"worker CSP on {sorted(worker_paths)}")
for e in errors: print("ERROR:", e)
print("OK" if not errors else f"FAILED ({len(errors)} problems)")
sys.exit(1 if errors else 0)
