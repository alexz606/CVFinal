#!/usr/bin/env node
// Local static server that applies the same headers as Netlify does for this project.
// Usage: node scripts/serve-local.mjs [--port 8080]
// Serves the publish folder named in netlify.toml ([build] publish = "public") and applies every
// [[headers]] rule from netlify.toml. Pretty URLs work (/how-it-works serves how-it-works.html).
// Plain Node 22, no dependencies. Tests can import startServer({port, root}).
//
// Header model (assumptions, see the handoff report):
//   1. Netlify's default for served files is "Cache-Control: public, max-age=0, must-revalidate";
//      [[headers]] rules override it per header name.
//   2. Path patterns: an exact path, or "*" which matches any characters including "/".
//   3. When several rules match one path and set the same header name, the local server keeps the
//      last one. Netlify's merge rule is UNVERIFIED (docs.netlify.com blocked here), so the project
//      avoids overlaps: scripts/validate-netlify.py fails on any overlap, and startServer warns.

import http from 'node:http';
import { createReadStream, readFileSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '..');
export const DEFAULT_CONFIG = path.join(REPO_ROOT, 'netlify.toml');
export const DEFAULT_CACHE_CONTROL = 'public, max-age=0, must-revalidate';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

export function contentTypeFor(file) {
  return MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
}

// --- minimal TOML reader for the subset netlify.toml uses here ---------------------------------
// Supports: comments, [table], [[array]], [a.b] sub-tables, key = "basic" or 'literal' strings.
// Anything else throws with the line number, so an unsupported setting can never be silently dropped.
export function parseNetlifyToml(text) {
  const root = {};
  let current = root;
  text.split(/\r?\n/).forEach((raw, i) => {
    const lineNo = i + 1;
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) return;
    let m;
    if ((m = /^\[\[\s*([A-Za-z0-9_.-]+)\s*\]\]\s*(#.*)?$/.exec(line))) {
      const parts = m[1].split('.');
      const parent = navigate(root, parts.slice(0, -1), lineNo);
      const last = parts.at(-1);
      parent[last] ??= [];
      if (!Array.isArray(parent[last])) throw tomlError(lineNo, `[[${m[1]}]] clashes with a table`);
      current = {};
      parent[last].push(current);
    } else if ((m = /^\[\s*([A-Za-z0-9_.-]+)\s*\]\s*(#.*)?$/.exec(line))) {
      const parts = m[1].split('.');
      const parent = navigate(root, parts.slice(0, -1), lineNo);
      const last = parts.at(-1);
      parent[last] ??= {};
      if (typeof parent[last] !== 'object' || Array.isArray(parent[last])) {
        throw tomlError(lineNo, `[${m[1]}] clashes with a value`);
      }
      current = parent[last];
    } else if ((m = /^([A-Za-z0-9_-]+|"(?:[^"\\]|\\.)*")\s*=\s*("(?:[^"\\]|\\.)*"|'[^']*')\s*(#.*)?$/.exec(line))) {
      const key = m[1].startsWith('"') ? JSON.parse(m[1]) : m[1];
      const v = m[2];
      current[key] = v.startsWith('"') ? JSON.parse(v) : v.slice(1, -1);
    } else {
      throw tomlError(lineNo, `unsupported syntax: ${raw.trim()}`);
    }
  });
  return root;
}

function navigate(root, parts, lineNo) {
  let obj = root;
  for (const p of parts) {
    obj[p] ??= {};
    let next = obj[p];
    if (Array.isArray(next)) next = next.at(-1); // [a.b] after [[a]] refers to the last element
    if (!next || typeof next !== 'object') throw tomlError(lineNo, `${p} is not a table`);
    obj = next;
  }
  return obj;
}

function tomlError(lineNo, msg) {
  return new Error(`netlify.toml line ${lineNo}: ${msg}`);
}

// --- Netlify-style header rules ----------------------------------------------------------------
// Returns [{ for, values: { 'Header-Name': 'value' } }] in file order, validated.
export function normalizeHeaderRules(headers = []) {
  return headers.map((r, i) => {
    if (typeof r.for !== 'string' || !r.for.startsWith('/')) {
      throw new Error(`[[headers]] #${i + 1}: "for" must be a path starting with "/"`);
    }
    if (/[:?]/.test(r.for)) throw new Error(`[[headers]] ${r.for}: placeholders and query strings are not supported here`);
    const values = r.values ?? {};
    for (const [k, v] of Object.entries(values)) {
      if (typeof v !== 'string') throw new Error(`[[headers]] ${r.for}: ${k} must be a string`);
    }
    return { for: r.for, values };
  });
}

// Netlify path matching: exact path, or "*" matching any characters (including "/").
export function pathMatches(pattern, pathname) {
  if (!pattern.includes('*')) return pattern === pathname;
  const re = new RegExp('^' + pattern.split('*').map(escapeRe).join('.*') + '$');
  return re.test(pathname);
}
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Header map for one request path. Keys are lower-cased names. Value: { name, value, rules: [for...] }.
export function headersForPath(rules, pathname) {
  const out = new Map();
  for (const rule of rules) {
    if (!pathMatches(rule.for, pathname)) continue;
    for (const [name, value] of Object.entries(rule.values)) {
      out.set(name.toLowerCase(), { name, value, rule: rule.for }); // last matching rule wins
    }
  }
  return out;
}

// Pairs of rules that both set the same header name on one path (checked over the given paths).
export function findHeaderConflicts(rules, paths) {
  const conflicts = [];
  for (const p of paths) {
    const seen = new Map();
    for (const rule of rules) {
      if (!pathMatches(rule.for, p)) continue;
      for (const name of Object.keys(rule.values).map((n) => n.toLowerCase())) {
        if (!seen.has(name)) seen.set(name, []);
        seen.get(name).push(rule.for);
      }
    }
    for (const [name, fors] of seen) if (fors.length > 1) conflicts.push({ path: p, header: name, rules: fors });
  }
  return conflicts;
}

// --- file lookup (pretty URLs, no escaping the publish folder) ---------------------------------
async function isFile(p) {
  try { return (await stat(p)).isFile() ? p : null; } catch { return null; }
}

export async function resolveFile(root, pathname) {
  const candidates = [];
  if (pathname.endsWith('/')) {
    candidates.push(pathname + 'index.html');
    if (pathname.length > 1) candidates.push(pathname.slice(0, -1) + '.html');
  } else {
    candidates.push(pathname);
    if (path.extname(pathname) === '') candidates.push(pathname + '.html');
  }
  for (const c of candidates) {
    const abs = path.resolve(root, '.' + c);
    if (abs !== root && !abs.startsWith(root + path.sep)) return null; // path traversal
    const found = await isFile(abs);
    if (found) return found;
  }
  return null;
}

async function listRequestPaths(root) {
  const out = [];
  async function walk(dir, rel) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const r = rel + '/' + e.name;
      if (e.isDirectory()) await walk(path.join(dir, e.name), r);
      else if (e.isFile()) out.push(r);
    }
  }
  await walk(root, '');
  return out;
}

// --- request handling --------------------------------------------------------------------------
function send(res, status, headers, body) {
  res.writeHead(status, headers);
  res.end(body);
}

async function handle(req, res, ctx) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return send(res, 405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' }, 'Method Not Allowed');
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    return send(res, 400, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Bad Request');
  }
  if (pathname.includes('\0')) return send(res, 400, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Bad Request');

  const file = await resolveFile(ctx.root, pathname);
  if (file) return sendFile(req, res, ctx, file, 200, pathname);

  // Netlify serves public/404.html for unknown paths, with status 404 and the rules for that file.
  const notFound = await isFile(path.join(ctx.root, '404.html'));
  if (notFound) return sendFile(req, res, ctx, notFound, 404, '/404.html');
  return send(res, 404, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Not Found');
}

// Serves one file with the Netlify default headers, then the netlify.toml rules for the served path.
async function sendFile(req, res, ctx, file, status, rulePath) {
  const size = (await stat(file)).size;
  const headers = new Map([
    ['content-type', { name: 'Content-Type', value: contentTypeFor(file) }],
    ['cache-control', { name: 'Cache-Control', value: DEFAULT_CACHE_CONTROL }],
    ...headersForPath(ctx.rules, rulePath),
  ]);
  const out = { 'Content-Length': String(size) };
  for (const { name, value } of headers.values()) out[name] = value;

  res.writeHead(status, out);
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
}

// --- public API --------------------------------------------------------------------------------
export async function startServer({ port = 8080, host = '127.0.0.1', root, configPath = DEFAULT_CONFIG, quiet = false } = {}) {
  const config = parseNetlifyToml(readFileSync(configPath, 'utf8'));
  if (config.build?.command) throw new Error('netlify.toml [build] command must be empty (no build step)');
  const rules = normalizeHeaderRules(config.headers ?? []);
  const siteRoot = path.resolve(root ?? path.resolve(path.dirname(configPath), config.build?.publish ?? 'public'));

  const paths = await listRequestPaths(siteRoot);
  const conflicts = findHeaderConflicts(rules, paths);
  if (conflicts.length && !quiet) {
    for (const c of conflicts) console.warn(`WARN header conflict ${c.header} on ${c.path}: rules ${c.rules.join(', ')}`);
  }

  const ctx = { root: siteRoot, rules };
  const server = http.createServer((req, res) => {
    handle(req, res, ctx).catch((err) => {
      console.error('serve-local error:', err);
      if (!res.headersSent) send(res, 500, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Internal Server Error');
      else res.destroy();
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  const actualPort = server.address().port;
  return {
    server,
    port: actualPort,
    url: `http://127.0.0.1:${actualPort}`,
    root: siteRoot,
    rules,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

// --- CLI ---------------------------------------------------------------------------------------
function parseArgs(argv) {
  const opts = { port: 8080 };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--port') {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 0 || n > 65535) throw new Error('--port needs an integer 0-65535');
      opts.port = n;
    } else if (argv[i] === '--help' || argv[i] === '-h') {
      opts.help = true;
    } else {
      throw new Error(`unknown argument: ${argv[i]}`);
    }
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      console.log('Usage: node scripts/serve-local.mjs [--port 8080]');
      process.exit(0);
    }
    const s = await startServer({ port: opts.port });
    console.log(`Serving ${s.root} with netlify.toml headers (${s.rules.length} rules)`);
    console.log(`Open ${s.url}  (also http://localhost:${s.port})`);
    process.on('SIGINT', async () => { await s.close(); process.exit(0); });
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
