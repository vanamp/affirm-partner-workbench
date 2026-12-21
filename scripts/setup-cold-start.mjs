import fs from 'node:fs';
import path from 'node:path';

const repoRoot = process.cwd();
const nodeVersion = process.versions.node;
const major = Number(nodeVersion.split('.')[0]);

if (!Number.isInteger(major) || major < 20) {
  console.error(`[setup-cold-start] FAIL: Node.js >= 20 is required; detected v${nodeVersion}.`);
  process.exit(1);
}

const envExamplePath = path.join(repoRoot, '.env.example');
const envLocalPath = path.join(repoRoot, '.env.local');

if (!fs.existsSync(envExamplePath)) {
  console.error('[setup-cold-start] FAIL: Missing .env.example template at repository root.');
  process.exit(1);
}

let envAction = 'preserved existing .env.local';
if (!fs.existsSync(envLocalPath)) {
  fs.copyFileSync(envExamplePath, envLocalPath);
  envAction = 'copied .env.example -> .env.local (zero-key simulator defaults)';
}

console.log(
  `[setup-cold-start] PASS: Node v${nodeVersion} verified; ${envAction}. Ready for LOCAL_DETERMINISTIC_SIMULATOR cold start.`
);
