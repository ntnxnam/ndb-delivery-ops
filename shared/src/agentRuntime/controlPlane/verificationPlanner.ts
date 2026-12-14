import type {
  VerificationCommand,
  VerificationInput,
  VerificationPlan,
} from './types.js';
import { matchesAnyGlob, unique } from './match.js';

const REPO = '.';
const SHARED = 'shared';
const CLIENT = 'apps/delivery-ops/client';
const SERVER = 'apps/delivery-ops/server';

function command(
  id: string,
  stage: VerificationCommand['stage'],
  commandText: string,
  cwd: string,
  reason: string,
  required = true
): VerificationCommand {
  return { id, stage, command: commandText, cwd, reason, required };
}

function isSafePath(value: string): boolean {
  return /^[A-Za-z0-9_./@+-]+$/.test(value) && !value.includes('..');
}

function testFileMatches(changedFile: string, testFile: string): boolean {
  if (changedFile === testFile) return true;
  const changedBase = changedFile.split('/').pop()?.replace(/\.[^.]+$/, '') || '';
  const testBase = testFile.split('/').pop() || '';
  if (changedBase && testBase.includes(changedBase)) return true;
  if (/shared\/src\/(agentRuntime|agentPack)\//.test(changedFile) && /shared\/tests\/.*agent.*\.test\.mjs$/.test(testFile)) {
    return true;
  }
  return false;
}

function selectTestFiles(changedFiles: string[], availableTests: string[]): string[] {
  return availableTests.filter((testFile) => changedFiles.some((changed) => testFileMatches(changed, testFile)));
}

function testCommand(testFile: string): VerificationCommand | null {
  if (!isSafePath(testFile)) return null;
  if (testFile.startsWith('shared/')) {
    return command(
      `test:${testFile}`,
      'pre-check-in',
      `npm run build && node --experimental-strip-types --test ${testFile.replace(/^shared\//, '')}`,
      SHARED,
      `Focused TDD/smoke coverage for ${testFile}`
    );
  }
  if (testFile.startsWith('apps/delivery-ops/client/')) {
    return command(
      `test:${testFile}`,
      'pre-check-in',
      `npm test -- --watchAll=false --runTestsByPath ${testFile.replace(/^apps\/delivery-ops\/client\//, '')}`,
      CLIENT,
      `Focused client regression test for ${testFile}`
    );
  }
  if (testFile.startsWith('apps/delivery-ops/server/')) {
    return command(
      `test:${testFile}`,
      'pre-check-in',
      `npm test -- --runInBand ${testFile.replace(/^apps\/delivery-ops\/server\//, '')}`,
      SERVER,
      `Focused server regression test for ${testFile}`
    );
  }
  return null;
}

function dedupe(commands: VerificationCommand[]): VerificationCommand[] {
  const seen = new Set<string>();
  return commands.filter((item) => {
    const key = `${item.cwd}::${item.command}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function planVerification(input: VerificationInput): VerificationPlan {
  const changedFiles = unique(input.changedFiles || []);
  const availableTests = unique(input.availableTests || []);
  const testFiles = selectTestFiles(changedFiles, availableTests);
  const testCommands = testFiles
    .map(testCommand)
    .filter((item): item is VerificationCommand => Boolean(item));
  const preCheckIn: VerificationCommand[] = [...testCommands];
  const preProduction: VerificationCommand[] = [];

  const touches = (globs: string[]) => changedFiles.some((file) => matchesAnyGlob(file, globs));
  const sharedTouched = touches(['shared/**']);
  const agentRuntimeTouched = touches(['shared/src/agentRuntime/**', 'shared/src/agentPack/**']);
  const clientTouched = touches(['apps/delivery-ops/client/**']);
  const serverTouched = touches(['apps/delivery-ops/server/**']);
  const agentPackTouched = touches(['agent-pack/**']);
  const docsTouched = touches(['docs/**', 'AGENTS.md', 'ARCHITECTURE.md', 'DECISIONS.md']);
  const mcpLighthouseTouched = touches(['mcp/lighthouse/**']);
  const mcpLoomTouched = touches(['mcp/loom/**']);
  const mcpSharedTouched = touches(['mcp/shared/**']);
  const scriptsTouched = touches(['scripts/**']);

  if (sharedTouched) {
    preCheckIn.push(
      command('shared-typecheck', 'pre-check-in', 'npm run typecheck', SHARED, 'Shared TypeScript changed')
    );
    preProduction.push(
      command('shared-build', 'pre-production', 'npm run build', SHARED, 'Rebuild shared package before downstream regression')
    );
  }

  if (agentRuntimeTouched) {
    preProduction.push(
      command(
        'agent-runtime-smoke',
        'pre-production',
        'npm run smoke:agent-runtime',
        SHARED,
        'Agent runtime/control-plane change needs mocked end-to-end regression'
      ),
      command(
        'skill-contract',
        'pre-production',
        'npm test -- --runInBand __tests__/skills/skill-contract.test.js',
        SERVER,
        'Agent pack changes must preserve skill contracts'
      )
    );
  }

  if (clientTouched) {
    preCheckIn.push(
      command('client-lint', 'pre-check-in', 'npm run lint -- --quiet', CLIENT, 'Client source changed')
    );
    preProduction.push(
      command('client-build', 'pre-production', 'npm run build', CLIENT, 'Client production build/regression gate')
    );
  }

  if (serverTouched) {
    for (const file of changedFiles.filter(
    (item) => item.startsWith('apps/delivery-ops/server/') && item.endsWith('.js') && isSafePath(item)
  )) {
      preCheckIn.push(
        command(`syntax:${file}`, 'pre-check-in', `node --check ${file}`, REPO, `Fast syntax smoke for ${file}`)
      );
    }
    preProduction.push(
      command('server-regression', 'pre-production', 'npm test -- --runInBand', SERVER, 'Server regression suite')
    );
  }

  if (agentPackTouched) {
    preCheckIn.push(
      command(
        'agent-pack-smoke',
        'pre-check-in',
        'node shared/scripts/smoke-agent-pack.mjs',
        REPO,
        'Agent-pack paths and manifests must resolve'
      )
    );
    preProduction.push(
      command(
        'skill-contract',
        'pre-production',
        'npm test -- --runInBand __tests__/skills/skill-contract.test.js',
        SERVER,
        'Agent-pack skill registry regression'
      )
    );
  }

  if (mcpLighthouseTouched) {
    preCheckIn.push(
      command('mcp-lighthouse-typecheck', 'pre-check-in', 'npm run typecheck', 'mcp/lighthouse', 'Lighthouse MCP source changed')
    );
    preProduction.push(
      command('mcp-lighthouse-build', 'pre-production', 'npm run build', 'mcp/lighthouse', 'Lighthouse MCP build gate')
    );
  }

  if (mcpLoomTouched) {
    preCheckIn.push(
      command('mcp-loom-typecheck', 'pre-check-in', 'npm run typecheck', 'mcp/loom', 'Loom MCP source changed')
    );
    preProduction.push(
      command('mcp-loom-build', 'pre-production', 'npm run build', 'mcp/loom', 'Loom MCP build gate')
    );
  }

  if (mcpSharedTouched || (mcpLighthouseTouched === false && mcpLoomTouched === false && touches(['mcp/**']))) {
    preCheckIn.push(
      command('mcp-typecheck', 'pre-check-in', 'npm run check:compile:mcp', REPO, 'Shared MCP source changed')
    );
    preProduction.push(
      command('mcp-build', 'pre-production', 'npm run mcp:build', REPO, 'Shared MCP build gate')
    );
  }

  if (scriptsTouched) {
    for (const file of changedFiles.filter(
      (item) => item.startsWith('scripts/') && /\.(?:js|sh)$/.test(item) && isSafePath(item)
    )) {
      const isShell = file.endsWith('.sh');
      preCheckIn.push(
        command(
          `script-syntax:${file}`,
          'pre-check-in',
          isShell ? `bash -n ${file}` : `node --check ${file}`,
          REPO,
          `Syntax smoke for ${file}`
        )
      );
    }
    preProduction.push(
      command(
        'scripts-compile',
        'pre-production',
        'npm run check:compile',
        REPO,
        'Script changes must not break the compile/check pipeline'
      )
    );
  }

  if (docsTouched) {
    preCheckIn.push(
      command(
        'docs-verify',
        'pre-check-in',
        'bash scripts/lighthouse/docs/docs-verify.sh',
        REPO,
        'Documentation links and required guides must resolve'
      )
    );
    preProduction.push(
      command(
        'docs-build',
        'pre-production',
        'node scripts/lighthouse/docs/docs-build.js',
        REPO,
        'Documentation build must succeed before merge'
      )
    );
  }

  if (input.contract.risk === 'high' || input.contract.intent === 'deploy') {
    preProduction.push(
      command('system-regression', 'pre-production', 'npm run check', REPO, 'High-risk change requires full system checks'),
      command(
        'system-smoke',
        'pre-production',
        'npm run check:smoke-harness',
        REPO,
        'Production-bound change requires cross-harness system smoke'
      )
    );
  }

  const codeChanged = changedFiles.some((file) => /\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(file));
  const hasUnsafePath = changedFiles.some((file) => !isSafePath(file));
  const missingTestTarget =
    input.contract.testFirst && (codeChanged || hasUnsafePath) && testCommands.length === 0;
  const requiresPreCheckIn =
    input.contract.testFirst && (codeChanged || hasUnsafePath || agentPackTouched || docsTouched);
  const requiresPreProduction =
    input.contract.testFirst &&
    (codeChanged ||
      hasUnsafePath ||
      agentPackTouched ||
      docsTouched ||
      mcpLighthouseTouched ||
      mcpLoomTouched ||
      mcpSharedTouched ||
      scriptsTouched ||
      input.contract.risk === 'high');

  return {
    testFiles,
    preCheckIn: dedupe(preCheckIn),
    preProduction: dedupe(preProduction),
    missingTestTarget,
    requiresPreCheckIn,
    requiresPreProduction,
  };
}
