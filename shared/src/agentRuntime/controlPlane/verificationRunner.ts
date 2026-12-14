import { exec } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { promisify } from 'node:util';
import type {
  VerificationCommand,
  VerificationPlan,
  VerificationRunOptions,
  VerificationRunResult,
} from './types.js';

const execAsync = promisify(exec);

function findRepoRoot(startDir: string): string {
  let current = resolve(startDir);
  for (let i = 0; i < 8; i += 1) {
    if (existsSync(resolve(current, 'package.json')) && existsSync(resolve(current, 'agent-pack'))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return resolve(startDir);
}

async function defaultExecute(
  command: string,
  cwd: string
): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const result = await execAsync(command, { cwd });
    return { code: 0, stdout: result.stdout || '', stderr: result.stderr || '' };
  } catch (error) {
    const err = error as { code?: number; stdout?: string; stderr?: string; message?: string };
    return {
      code: typeof err.code === 'number' ? err.code : 1,
      stdout: String(err.stdout || ''),
      stderr: String(err.stderr || err.message || ''),
    };
  }
}

/**
 * Execute the selected verification stage. This is the enforcement primitive:
 * callers must not check in or merge when `ok` is false.
 */
export async function runVerificationPlan(
  plan: VerificationPlan,
  options: VerificationRunOptions
): Promise<VerificationRunResult> {
  const blocked: string[] = [];
  if (plan.missingTestTarget) {
    blocked.push('A focused test target is required for code changes before check-in.');
  }
  if (blocked.length) {
    return { ok: false, stage: options.stage, results: [], blocked };
  }

  const commands: VerificationCommand[] =
    options.stage === 'pre-check-in' ? plan.preCheckIn : plan.preProduction;
  const stageRequired =
    options.stage === 'pre-check-in' ? plan.requiresPreCheckIn : plan.requiresPreProduction;
  if (stageRequired && commands.length === 0) {
    blocked.push(`No ${options.stage} verification commands were selected for this change.`);
  }
  if (blocked.length) {
    return { ok: false, stage: options.stage, results: [], blocked };
  }

  const execute = options.execute || defaultExecute;
  const stopOnFailure = options.stopOnFailure !== false;
  const repoRoot = options.repoRoot || findRepoRoot(process.cwd());
  const results: VerificationRunResult['results'] = [];

  for (const command of commands) {
    const cwd = resolve(repoRoot, command.cwd);
    const outcome = await execute(command.command, cwd);
    results.push({
      id: command.id,
      command: command.command,
      cwd,
      code: outcome.code,
      stdout: outcome.stdout,
      stderr: outcome.stderr,
    });
    if (stopOnFailure && outcome.code !== 0) break;
  }

  return {
    ok: results.every((result) => result.code === 0),
    stage: options.stage,
    results,
    blocked,
  };
}