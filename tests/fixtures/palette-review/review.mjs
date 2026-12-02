// Reads the harness output on stdin, runs each raw palette through finalizePalette and prints a report.
import { finalizePalette, deltaE76 } from '../../../public/js/color/color.js';
import fs from 'node:fs';
const mergeDeltaE = Number(process.argv[2] ?? 8);
for (const line of fs.readFileSync(0, 'utf8').split('\n')) {
  const m = line.match(/^RAW (\S+) k=(\d+) (.*)$/);
  if (!m) continue;
  const raw = JSON.parse(m[3]);
  const fin = finalizePalette(raw, { mergeDeltaE });
  let minPair = Infinity;
  for (let i = 0; i < fin.length; i++) for (let j = i + 1; j < fin.length; j++) minPair = Math.min(minPair, deltaE76(fin[i].lab, fin[j].lab));
  console.log(`\n${m[1]} K=${m[2]} mergeDeltaE=${mergeDeltaE}: raw ${raw.length} -> final ${fin.length}, min pair dE ${minPair.toFixed(1)}, <1%: ${fin.filter((p) => p.share < 0.01).length}`);
  for (const p of fin) console.log(`  ${p.hex} ${(p.share * 100).toFixed(1).padStart(5)}%  L${p.lab[0].toFixed(0)} ${p.name}`);
  const pairs = [];
  for (let i = 0; i < raw.length; i++) for (let j = i + 1; j < raw.length; j++) pairs.push(deltaE76(raw[i].lab, raw[j].lab));
  console.log(`  raw pair dE sorted: ${pairs.sort((a, b) => a - b).slice(0, 4).map((v) => v.toFixed(1)).join(', ')}`);
}
