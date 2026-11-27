// Packages dist/ into driftwake-crazygames.zip (index.html at the zip root).
import { execSync } from 'node:child_process';
import { existsSync, rmSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

if (!existsSync('dist/index.html')) { console.error('Run "npm run build" first.'); process.exit(1); }
const out = 'driftwake-crazygames.zip';
if (existsSync(out)) rmSync(out);
execSync(`cd dist && zip -r -9 -q ../${out} .`, { stdio: 'inherit' });
let files = 0;
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else files++; } };
walk('dist');
console.log(`${out}: ${(statSync(out).size / 1048576).toFixed(2)} MB, ${files} files`);
