// Example 02 — post-deploy header check (docs/04 §6). Point it at a deploy preview or production URL:
//   node post-deploy-check.mjs https://deploy-preview-12--your-site.netlify.app
// With --self-test it starts a local server that applies ../01-netlify-toml/netlify.toml header rules
// (simple Netlify-style path matching: exact path or trailing "*" / "*.ext"), so the checker itself is proven.
import http from 'node:http';
import { readFileSync } from 'node:fs';

const CHECKS = [
  { path: '/vendor/opencv/4.13.0/opencv.js', expect: { 'cache-control': /max-age=31536000.*immutable/ } },
  { path: '/index.html', expect: { 'cache-control': (v) => !v || !/immutable/.test(v),
                                   'content-security-policy': /'wasm-unsafe-eval'/,
                                   'x-content-type-options': /^nosniff$/ } },
  { path: '/worker.js', expect: { 'content-security-policy': /worker-src 'self'/ } },
];

async function check(base) {
  let failures = 0;
  for (const { path, expect } of CHECKS) {
    const res = await fetch(new URL(path, base), { method: 'HEAD' });
    for (const [name, rule] of Object.entries(expect)) {
      const v = res.headers.get(name);
      const pass = typeof rule === 'function' ? rule(v) : rule.test(v ?? '');
      if (!pass) failures++;
      console.log(`${pass ? 'PASS' : 'FAIL'} ${path} ${name}: ${v ?? '(missing)'}`.slice(0, 140));
    }
  }
  return failures;
}

// --- local stand-in for Netlify, driven by the real netlify.toml (parsed minimally) ---
function headerRulesFromToml(text) {
  const rules = []; let cur = null;
  for (const line of text.split('\n').map((l) => l.trim())) {
    if (line === '[[headers]]') { cur = { for: '', values: {} }; rules.push(cur); }
    else if (cur && line.startsWith('for =')) cur.for = JSON.parse(line.slice(5).trim());
    else if (cur && /^[A-Za-z-]+ = "/.test(line)) { const i = line.indexOf(' = '); cur.values[line.slice(0, i)] = JSON.parse(line.slice(i + 3)); }
  }
  return rules;
}
const matches = (pattern, p) => pattern === p || (pattern.endsWith('*') && p.startsWith(pattern.slice(0, -1))) ||
  (pattern.startsWith('/*.') && p.endsWith(pattern.slice(2)));

let base = process.argv[2], server;
if (base === '--self-test') {
  const rules = headerRulesFromToml(readFileSync(new URL('../01-netlify-toml/netlify.toml', import.meta.url), 'utf8'));
  server = http.createServer((req, res) => {
    const headers = { 'content-type': 'text/plain' };
    for (const r of rules) if (matches(r.for, req.url)) Object.assign(headers, r.values);
    res.writeHead(200, headers).end();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://localhost:${server.address().port}`;
  console.log(`self-test against local server applying ${rules.length} netlify.toml rules`);
}
const failures = await check(base);
server?.close();
console.log(failures ? `FAILED (${failures})` : 'ALL CHECKS PASSED');
process.exit(failures ? 1 : 0);
