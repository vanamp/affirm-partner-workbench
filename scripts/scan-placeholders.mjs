import fs from 'node:fs';
import path from 'node:path';

const repoRoot = process.cwd();
const targetRoots = [path.join(repoRoot, 'src'), path.join(repoRoot, 'docs')];
const SCANNED_EXTS = new Set(['.ts', '.tsx', '.js', '.mjs', '.md', '.mdx', '.json']);

const PROHIBITED_PATTERNS = [
  { label: 'TBD', regex: /\bTBD\b/ },
  { label: 'Coming Soon', regex: /Coming\s+Soon/i },
  { label: 'TODO:', regex: /\bTODO:/ },
  { label: '[SPRINT TARGET]', regex: /\[SPRINT\s+TARGET\]/i },
];

function walkFiles(dir) {
  const found = [];
  if (!fs.existsSync(dir)) {
    return found;
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...walkFiles(full));
    } else if (SCANNED_EXTS.has(path.extname(entry.name))) {
      found.push(full);
    }
  }
  return found;
}

const violations = [];
let filesScanned = 0;

for (const rootDir of targetRoots) {
  for (const filePath of walkFiles(rootDir)) {
    filesScanned += 1;
    const relPosix = path.relative(repoRoot, filePath).split(path.sep).join('/');
    const lines = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n').split('\n');

    lines.forEach((lineText, idx) => {
      for (const rule of PROHIBITED_PATTERNS) {
        if (rule.regex.test(lineText)) {
          violations.push(`${relPosix}:${idx + 1} matched prohibited placeholder "${rule.label}"`);
        }
      }
    });
  }
}

if (violations.length > 0) {
  console.error('[scan-placeholders] FAIL — Prohibited placeholder token(s) detected:');
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(
  `[scan-placeholders] PASS: Scanned ${filesScanned} source/docs files with 0 prohibited placeholder tokens.`
);
