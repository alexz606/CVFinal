// npm run test:a11y: runs Noor's audit scripts (tests/a11y/*.mjs) and fails on any "FAIL" line.
// Counts: PASS lines (behavior.mjs) and 'ok' rows (axe-matrix, dialogs); FAIL / VIOLATIONS / ERROR rows fail. Needs AXE_JS (path to axe-core/axe.min.js); without it the run is reported as SKIPPED, not passed.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { existsSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

if (!process.env.AXE_JS || !existsSync(process.env.AXE_JS)) { console.log('SKIPPED: set AXE_JS to the path of axe-core/axe.min.js to run the a11y audit'); process.exit(0); }
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'a11y');
const out = mkdtempSync(path.join(os.tmpdir(), 'a11y-'));
const runs = [['axe-matrix.mjs', [path.join(out, 'matrix.json')]], ['behavior.mjs', [path.join(out, 'behavior.json')]], ['dialogs.mjs', []]];
let pass = 0; let fail = 0;
for (const [file, args] of runs) {
  const r = spawnSync(process.execPath, [path.join(dir, file), ...args], { encoding: 'utf8', timeout: 240000 });
  const lines = `${r.stdout}\n${r.stderr}`.split('\n');
  const bad = /^\s*FAIL\b|VIOLATIONS|\bERROR\b/; const good = /^\s*PASS\b|^(light|dark|reduced|forced|w320|zoom200)\s.*\sok\b/;
  const f = lines.filter((l) => bad.test(l)); const p = lines.filter((l) => good.test(l) && !bad.test(l));
  console.log(`${file}: exit ${r.status}, ${p.length} PASS, ${f.length} FAIL`);
  f.forEach((l) => console.log('  ' + l)); pass += p.length; fail += f.length + (r.status === 0 ? 0 : 1);
}
console.log(`a11y total: ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
