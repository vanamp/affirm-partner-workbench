import fs from 'node:fs';
import path from 'node:path';

const repoRoot = process.cwd();
const apiRoot = path.join(repoRoot, 'src', 'app', 'api');
const apiContractsPath = path.join(repoRoot, 'API_CONTRACTS.md');

const REQUIRED_ROOT_DOCS = [
  'PROJECT_CONTEXT.md',
  'API_CONTRACTS.md',
  'OMS_STATE_MACHINE.md',
  'ENV_AUDIT.md',
  'PROGRESS_TRACKER.md',
  'TECH_DEBT.md',
];

const errors = [];

for (const docName of REQUIRED_ROOT_DOCS) {
  const full = path.join(repoRoot, docName);
  if (!fs.existsSync(full)) {
    errors.push(`[MISSING-DOC] Required canonical contract "${docName}" does not exist.`);
  }
}

function collectFiles(dir, predicate) {
  const list = [];
  if (!fs.existsSync(dir)) {
    return list;
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === 'node_modules' ||
      entry.name === '.next' ||
      entry.name === '.git' ||
      entry.name === 'test-results' ||
      entry.name === 'playwright-report'
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      list.push(...collectFiles(full, predicate));
    } else if (predicate(full, entry.name)) {
      list.push(full);
    }
  }
  return list;
}

// 1. Validate relative Markdown links across all repository .md files
const mdFiles = collectFiles(repoRoot, (_full, name) => name.endsWith('.md'));
const MD_LINK_REGEX = /\[[^\]]*\]\(([^)]+)\)/g;

for (const mdFile of mdFiles) {
  const relDoc = path.relative(repoRoot, mdFile).split(path.sep).join('/');
  const text = fs.readFileSync(mdFile, 'utf8');
  // Strip fenced code blocks so example snippets do not trigger false link checks
  const stripped = text.replace(/```[\s\S]*?```/g, '');

  let match;
  while ((match = MD_LINK_REGEX.exec(stripped)) !== null) {
    const rawTarget = (match[1] ?? '').trim();
    if (
      !rawTarget ||
      rawTarget.startsWith('#') ||
      rawTarget.startsWith('http://') ||
      rawTarget.startsWith('https://') ||
      rawTarget.startsWith('mailto:')
    ) {
      continue;
    }

    const cleanTarget = rawTarget.split('#')[0]?.split('?')[0] ?? '';
    if (!cleanTarget) {
      continue;
    }

    const candidateFromDoc = path.resolve(path.dirname(mdFile), cleanTarget);
    const candidateFromRoot = path.resolve(repoRoot, cleanTarget.replace(/^affirm-partner-workbench\//, ''));

    if (!fs.existsSync(candidateFromDoc) && !fs.existsSync(candidateFromRoot)) {
      errors.push(`[BROKEN-MD-LINK] ${relDoc} references non-existent target "${rawTarget}".`);
    }
  }
}

// 2. Verify every src/app/api/**/route.ts endpoint is documented in API_CONTRACTS.md
const routeFiles = collectFiles(apiRoot, (_full, name) => name === 'route.ts');
if (fs.existsSync(apiContractsPath)) {
  const contractsText = fs.readFileSync(apiContractsPath, 'utf8');

  for (const routeFile of routeFiles) {
    const relFromApp = path
      .relative(path.join(repoRoot, 'src', 'app'), path.dirname(routeFile))
      .split(path.sep)
      .join('/');
    const bracketRoute = `/${relFromApp}`; // e.g. /api/oms/shipments/[shipmentId]/capture
    const colonRoute = bracketRoute.replace(/\[([^\]]+)\]/g, ':$1'); // e.g. /api/oms/shipments/:shipmentId/capture

    if (!contractsText.includes(bracketRoute) && !contractsText.includes(colonRoute)) {
      errors.push(
        `[UNDOCUMENTED-ROUTE] Endpoint "${bracketRoute}" (or "${colonRoute}") is missing from API_CONTRACTS.md.`
      );
    }
  }
}

if (errors.length > 0) {
  console.error('[audit-docs-links] FAIL — Documentation link or API contract drift detected:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `[audit-docs-links] PASS: Verified ${mdFiles.length} Markdown files and 100% parity across all ${routeFiles.length} Next.js API route handlers in API_CONTRACTS.md.`
);
