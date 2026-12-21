import fs from 'node:fs';
import path from 'node:path';

const repoRoot = process.cwd();
const apiRoot = path.join(repoRoot, 'src', 'app', 'api');
const apiContractsPath = path.join(repoRoot, 'API_CONTRACTS.md');
const tcScenariosPath = path.join(
  repoRoot,
  'src',
  'features',
  'fault-injector',
  'presets',
  'tcScenarios.ts'
);
const interactiveDocsContentDir = path.join(
  repoRoot,
  'src',
  'features',
  'interactive-docs',
  'content'
);
const interactiveDocsDir = path.join(repoRoot, 'src', 'features', 'interactive-docs');

const REQUIRED_DOCS = [
  'PROJECT_CONTEXT.md',
  'API_CONTRACTS.md',
  'OMS_STATE_MACHINE.md',
  'ENV_AUDIT.md',
  'PROGRESS_TRACKER.md',
  'TECH_DEBT.md',
  'README.md',
  'LOCAL_SETUP.md',
  'APP_FLOW.md',
  'BRAND_STYLING_UI_GUIDELINES.md',
  'docs/PRODUCT_FEEDBACK_RFC.md',
  'docs/AI_CODE_AUDIT_RUBRIC.md',
];

const PROHIBITED_PLACEHOLDERS = [
  { label: 'TBD', regex: /\bTBD\b/ },
  { label: 'Coming Soon', regex: /Coming\s+Soon/i },
  { label: 'TODO:', regex: /\bTODO:/ },
  { label: '[SPRINT TARGET]', regex: /\[SPRINT\s+TARGET\]/i },
];

const errors = [];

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

// 1. Verify required canonical root & executive review docs exist and contain zero placeholders
for (const relDoc of REQUIRED_DOCS) {
  const full = path.join(repoRoot, relDoc);
  if (!fs.existsSync(full)) {
    errors.push(`[MISSING-DOC] Required canonical document "${relDoc}" does not exist.`);
    continue;
  }
  const content = fs.readFileSync(full, 'utf8');
  if (content.trim().length < 80) {
    errors.push(`[EMPTY-DOC] "${relDoc}" has insufficient content.`);
  }
  for (const rule of PROHIBITED_PLACEHOLDERS) {
    if (rule.regex.test(content)) {
      errors.push(`[DOC-PLACEHOLDER] "${relDoc}" contains prohibited placeholder "${rule.label}".`);
    }
  }
}

// 2. Extract authoritative ScenarioIds from tcScenarios.ts
const validScenarioIds = new Set();
if (fs.existsSync(tcScenariosPath)) {
  const tcText = fs.readFileSync(tcScenariosPath, 'utf8');
  const idRegex = /\bid:\s*'(TC-\d{2})'/g;
  let m;
  while ((m = idRegex.exec(tcText)) !== null) {
    if (m[1]) {
      validScenarioIds.add(m[1]);
    }
  }
}
if (validScenarioIds.size === 0) {
  errors.push('[SCENARIOS] Could not extract canonical TC-0X IDs from tcScenarios.ts.');
}

// 3. Extract registered Diataxis /docs routes and assert non-empty sections
const validDocHrefs = new Set(['/docs', '/docs/01-five-minute-cold-start']);
const contentFiles = collectFiles(
  interactiveDocsContentDir,
  (_full, name) => name.endsWith('Content.ts')
);

if (contentFiles.length < 4) {
  errors.push(
    `[DIATAXIS-REGISTRY] Expected 4 Diataxis quadrant content modules in src/features/interactive-docs/content/, found ${contentFiles.length}.`
  );
}

for (const cFile of contentFiles) {
  const relPosix = path.relative(repoRoot, cFile).split(path.sep).join('/');
  const text = fs.readFileSync(cFile, 'utf8');
  const hrefRegex = /\bhref:\s*'(\/docs(?:\/[a-z0-9-/]+)?)'/g;
  let hm;
  let countInFile = 0;
  while ((hm = hrefRegex.exec(text)) !== null) {
    if (hm[1]) {
      validDocHrefs.add(hm[1]);
      countInFile += 1;
    }
  }
  if (countInFile === 0) {
    errors.push(`[DIATAXIS-REGISTRY] ${relPosix} did not register any /docs href entries.`);
  }
  if (!/\bsections:\s*\[/.test(text) || !/\bheading:\s*'/.test(text)) {
    errors.push(`[DIATAXIS-REGISTRY] ${relPosix} is missing non-empty sections[].`);
  }
}

function validateWebRouteTarget(sourceLabel, rawWebPath) {
  const [pathnamePart, queryPart] = rawWebPath.split('#')[0].split('?');
  const normalizedPathname = (pathnamePart || '/').replace(/\/+$/, '') || '/';

  if (queryPart) {
    const params = new URLSearchParams(queryPart);
    const scenario = params.get('scenario');
    if (scenario && !validScenarioIds.has(scenario)) {
      errors.push(
        `[INVALID-SCENARIO-LINK] ${sourceLabel} links to unknown scenario "${scenario}" in "${rawWebPath}".`
      );
    }
  }

  if (normalizedPathname === '/') {
    return;
  }

  if (normalizedPathname === '/docs' || normalizedPathname.startsWith('/docs/')) {
    if (!validDocHrefs.has(normalizedPathname)) {
      errors.push(
        `[BROKEN-DOCS-ROUTE] ${sourceLabel} links to unregistered Diataxis route "${normalizedPathname}".`
      );
    }
    return;
  }
}

// 4. Validate links across all repository Markdown files
const mdFiles = collectFiles(repoRoot, (_full, name) => name.endsWith('.md'));
const MD_LINK_REGEX = /\[[^\]]*\]\(([^)]+)\)/g;

for (const mdFile of mdFiles) {
  const relDoc = path.relative(repoRoot, mdFile).split(path.sep).join('/');
  const text = fs.readFileSync(mdFile, 'utf8');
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

    if (rawTarget.startsWith('/')) {
      validateWebRouteTarget(relDoc, rawTarget);
      continue;
    }

    const cleanTarget = rawTarget.split('#')[0]?.split('?')[0] ?? '';
    if (!cleanTarget) {
      continue;
    }

    const candidateFromDoc = path.resolve(path.dirname(mdFile), cleanTarget);
    const candidateFromRoot = path.resolve(
      repoRoot,
      cleanTarget.replace(/^affirm-partner-workbench\//, '')
    );

    if (!fs.existsSync(candidateFromDoc) && !fs.existsSync(candidateFromRoot)) {
      errors.push(`[BROKEN-MD-LINK] ${relDoc} references non-existent target "${rawTarget}".`);
    }
  }
}

// 5. Audit all /docs/... and /?scenario=TC-0X literals inside src/features/interactive-docs/
const interactiveDocsFiles = collectFiles(
  interactiveDocsDir,
  (_full, name) => name.endsWith('.ts') || name.endsWith('.tsx')
);
const LITERAL_ROUTE_REGEX = /'((?:\/docs(?:\/[a-zA-Z0-9_-]+)*)|(?:\/\?scenario=[^']+))'/g;

for (const tsFile of interactiveDocsFiles) {
  const relTs = path.relative(repoRoot, tsFile).split(path.sep).join('/');
  const text = fs.readFileSync(tsFile, 'utf8');
  let lm;
  while ((lm = LITERAL_ROUTE_REGEX.exec(text)) !== null) {
    if (lm[1]) {
      validateWebRouteTarget(relTs, lm[1]);
    }
  }
}

// 6. Verify every src/app/api/**/route.ts endpoint is documented in API_CONTRACTS.md
const routeFiles = collectFiles(apiRoot, (_full, name) => name === 'route.ts');
if (fs.existsSync(apiContractsPath)) {
  const contractsText = fs.readFileSync(apiContractsPath, 'utf8');

  for (const routeFile of routeFiles) {
    const relFromApp = path
      .relative(path.join(repoRoot, 'src', 'app'), path.dirname(routeFile))
      .split(path.sep)
      .join('/');
    const bracketRoute = `/${relFromApp}`;
    const colonRoute = bracketRoute.replace(/\[([^\]]+)\]/g, ':$1');

    if (!contractsText.includes(bracketRoute) && !contractsText.includes(colonRoute)) {
      errors.push(
        `[UNDOCUMENTED-ROUTE] Endpoint "${bracketRoute}" (or "${colonRoute}") is missing from API_CONTRACTS.md.`
      );
    }
  }
}

if (errors.length > 0) {
  console.error('[audit-docs-links] FAIL — Documentation, Diataxis route, or scenario drift detected:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `[audit-docs-links] PASS: Verified ${mdFiles.length} Markdown files, ${validDocHrefs.size - 1} Diataxis /docs routes, ${validScenarioIds.size} TC-0X deep-links, and 100% parity across all ${routeFiles.length} API routes.`
);
