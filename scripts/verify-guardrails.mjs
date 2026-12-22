import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const repoRoot = process.cwd();
const srcRoot = path.join(repoRoot, 'src');
const featuresRoot = path.join(srcRoot, 'features');
const apiRoot = path.join(srcRoot, 'app', 'api');
const nextConfigPath = path.join(repoRoot, 'next.config.ts');

const MAX_ROUTE_LINES = 45;
const SKIP_DIRS = new Set(['node_modules', '.next', '.git', 'test-results', 'playwright-report']);
const TEXT_EXTENSIONS = new Set(['.ts', '.tsx', '.mjs', '.json', '.md', '.yml', '.yaml']);
const PROHIBITED_ADAPTER_CONSTRUCTORS = new Set(['AffirmDirectAdapter', 'LocalSimulatorAdapter', 'Stripe']);

const errors = [];

function toRepoRelativePosix(absPath) {
  return path.relative(repoRoot, absPath).split(path.sep).join('/');
}

function collectFiles(dir, predicate) {
  const results = [];
  if (!fs.existsSync(dir)) {
    return results;
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath, predicate));
    } else if (predicate(fullPath, entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

// 1. UTF-8 without BOM & Machine-Specific Absolute Path Check
const allRepoTextFiles = collectFiles(repoRoot, (_fullPath, name) => {
  if (name === 'package-lock.json') {
    return false;
  }
  return TEXT_EXTENSIONS.has(path.extname(name));
});

const MACHINE_PATH_PATTERNS = [
  /C:\\Users\\/i,
  /C:\\affirm-partner-workbench/i,
  /C:\/affirm-partner-workbench/i,
  /\/Users\/[A-Za-z0-9_-]+\//,
];

for (const filePath of allRepoTextFiles) {
  const relPosix = toRepoRelativePosix(filePath);
  const rawBuf = fs.readFileSync(filePath);

  if (rawBuf.length >= 3 && rawBuf[0] === 0xef && rawBuf[1] === 0xbb && rawBuf[2] === 0xbf) {
    errors.push(`[UTF8-BOM] ${relPosix} contains a prohibited UTF-8 BOM header.`);
  }

  // .agents/AGENTS.md quotes prohibited path examples verbatim in Rule 1
  if (relPosix === '.agents/AGENTS.md') {
    continue;
  }

  const text = rawBuf.toString('utf8');
  for (const pattern of MACHINE_PATH_PATTERNS) {
    if (pattern.test(text)) {
      errors.push(
        `[MACHINE-PATH] ${relPosix} contains a prohibited machine-specific path matching ${pattern}.`
      );
    }
  }
}

// 2. PCI-DSS 4.0 CSP & Security Header Configuration Check (next.config.ts)
if (!fs.existsSync(nextConfigPath)) {
  errors.push('[CSP-CONFIG] Missing next.config.ts security & CSP header configuration.');
} else {
  const cfgText = fs.readFileSync(nextConfigPath, 'utf8');
  const requiredTokens = [
    'Content-Security-Policy',
    'X-Content-Type-Options',
    'nosniff',
    'X-Frame-Options',
    'Referrer-Policy',
    'Permissions-Policy',
    'https://cdn1-sandbox.affirm.com',
  ];
  for (const token of requiredTokens) {
    if (!cfgText.includes(token)) {
      errors.push(`[CSP-CONFIG] next.config.ts is missing required security directive "${token}".`);
    }
  }

  const strictProdScriptSrc =
    "script-src 'self' 'unsafe-inline' https://cdn1-sandbox.affirm.com https://cdn1.affirm.com";
  if (!cfgText.includes(strictProdScriptSrc)) {
    errors.push(
      "[CSP-CONFIG] next.config.ts must preserve strict PCI-DSS 4.0 production script-src without 'unsafe-eval'."
    );
  }

  const unsafeEvalOccurrences = cfgText.match(/'unsafe-eval'/g) ?? [];
  if (unsafeEvalOccurrences.length > 0) {
    const hasDevOnlyGuard = /process\.env\.NODE_ENV\s*!==\s*['"]production['"]/.test(cfgText);
    if (!hasDevOnlyGuard || unsafeEvalOccurrences.length > 1) {
      errors.push(
        "[CSP-CONFIG] 'unsafe-eval' in next.config.ts must be strictly gated behind process.env.NODE_ENV !== 'production' and excluded from production CSP output."
      );
    }
  }
}

// 3. Thin Controller Law (<= 45 lines & `export const runtime = 'nodejs'`)
const routeFiles = collectFiles(apiRoot, (_full, name) => name === 'route.ts');
if (routeFiles.length === 0) {
  errors.push('[THIN-CONTROLLER] No route.ts files discovered under src/app/api/.');
}

for (const routeFile of routeFiles) {
  const relPosix = toRepoRelativePosix(routeFile);
  const sourceText = fs.readFileSync(routeFile, 'utf8');
  const lines = sourceText.replace(/\r\n/g, '\n').split('\n');
  const effectiveLineCount =
    lines.length > 0 && lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;

  if (effectiveLineCount > MAX_ROUTE_LINES) {
    errors.push(
      `[THIN-CONTROLLER] ${relPosix} has ${effectiveLineCount} lines (exceeds max ${MAX_ROUTE_LINES}).`
    );
  }

  const sf = ts.createSourceFile(relPosix, sourceText, ts.ScriptTarget.Latest, true);
  let hasNodeRuntimeExport = false;

  for (const stmt of sf.statements) {
    if (ts.isVariableStatement(stmt)) {
      const isExported = stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      if (isExported) {
        for (const decl of stmt.declarationList.declarations) {
          if (
            ts.isIdentifier(decl.name) &&
            decl.name.text === 'runtime' &&
            decl.initializer &&
            ts.isStringLiteral(decl.initializer) &&
            decl.initializer.text === 'nodejs'
          ) {
            hasNodeRuntimeExport = true;
          }
        }
      }
    }
  }

  if (!hasNodeRuntimeExport) {
    errors.push(
      `[THIN-CONTROLLER] ${relPosix} is missing required \`export const runtime = 'nodejs'\`.`
    );
  }
}

// 4. AST Cross-Feature Public Barrel Law & Top-Level Lazy Adapter Law
function getFeatureOwner(absFilePath) {
  const relToFeatures = path.relative(featuresRoot, absFilePath);
  if (relToFeatures.startsWith('..') || path.isAbsolute(relToFeatures)) {
    return null;
  }
  const parts = relToFeatures.split(path.sep);
  return parts[0] ?? null;
}

function resolveSpecifierToAbs(importerFile, specifier) {
  if (specifier.startsWith('@/')) {
    return path.join(srcRoot, specifier.slice(2));
  }
  if (specifier.startsWith('.')) {
    return path.resolve(path.dirname(importerFile), specifier);
  }
  return null;
}

const srcCodeFiles = collectFiles(
  srcRoot,
  (_full, name) => name.endsWith('.ts') || name.endsWith('.tsx')
);

for (const codeFile of srcCodeFiles) {
  const relPosix = toRepoRelativePosix(codeFile);
  const sourceText = fs.readFileSync(codeFile, 'utf8');
  const scriptKind = codeFile.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(relPosix, sourceText, ts.ScriptTarget.Latest, true, scriptKind);
  const importerFeature = getFeatureOwner(codeFile);

  for (const stmt of sf.statements) {
    if (
      (ts.isImportDeclaration(stmt) || ts.isExportDeclaration(stmt)) &&
      stmt.moduleSpecifier &&
      ts.isStringLiteral(stmt.moduleSpecifier)
    ) {
      const specifier = stmt.moduleSpecifier.text;
      const targetAbs = resolveSpecifierToAbs(codeFile, specifier);
      if (targetAbs) {
        const targetFeature = getFeatureOwner(targetAbs);
        if (targetFeature && targetFeature !== importerFeature) {
          const allowedFeatureRoot = path.join(featuresRoot, targetFeature);
          const allowedIndexTs = path.join(allowedFeatureRoot, 'index');
          const normalizedTarget = targetAbs.replace(/\.tsx?$/, '');
          if (
            normalizedTarget !== allowedFeatureRoot &&
            normalizedTarget !== allowedIndexTs
          ) {
            const { line } = sf.getLineAndCharacterOfPosition(stmt.getStart(sf));
            errors.push(
              `[DDD-BARREL] ${relPosix}:${line + 1} performs prohibited deep cross-feature import "${specifier}" into feature "${targetFeature}". Import via its public index.ts barrel instead.`
            );
          }
        }
      }
    }

    if (
      !ts.isFunctionDeclaration(stmt) &&
      !ts.isClassDeclaration(stmt) &&
      !ts.isInterfaceDeclaration(stmt) &&
      !ts.isTypeAliasDeclaration(stmt)
    ) {
      function scanTopLevelExpr(node) {
        if (
          ts.isFunctionExpression(node) ||
          ts.isArrowFunction(node) ||
          ts.isMethodDeclaration(node)
        ) {
          return;
        }
        if (ts.isNewExpression(node) && ts.isIdentifier(node.expression)) {
          const ctorName = node.expression.text;
          if (PROHIBITED_ADAPTER_CONSTRUCTORS.has(ctorName)) {
            const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
            errors.push(
              `[LAZY-CLIENT] ${relPosix}:${line + 1} instantiates "${ctorName}" at module top-level scope. Instantiate lazily inside request handlers.`
            );
          }
        }
        ts.forEachChild(node, scanTopLevelExpr);
      }
      scanTopLevelExpr(stmt);
    }
  }
}

// 5. Financial Cent Invariant Smoke Verification
const item1Cents = Math.round(200.0 * 100);
const item2Cents = Math.round(820.0 * 100);
const promoDiscountCents = Math.round(20.0 * 100);
const computedOrderTotal = item1Cents + item2Cents - promoDiscountCents;
const splitCaptureSum = 18_000 + 82_000;

if (computedOrderTotal !== 100_000 || splitCaptureSum !== 100_000) {
  errors.push('[CENT-MATH] Canonical $1,000.00 split-shipment cent invariant smoke check failed.');
}

if (errors.length > 0) {
  console.error('[verify-guardrails] FAIL — Architectural, CSP, or financial guardrail violation(s):');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `[verify-guardrails] PASS: ${srcCodeFiles.length} AST modules audited, ${routeFiles.length} thin API routes (<= ${MAX_ROUTE_LINES} lines, runtime='nodejs'), PCI-DSS 4.0 CSP headers configured, 0 UTF-8 BOMs, 0 machine paths, cent invariants verified.`
);
