/**
 * HITL inbox for mutate tools (Wave 4 / D42 + D26 gate).
 *
 * D26 approved 2026-12-09 (Q2 A): RM + TPM may approve gate moves
 * (customfield_11067/35863/35864 via move_jira_dates), PM/Admin/TPM/RM
 * may approve Confluence writes; others stay blocked_d26.
 * Per-issue gate fields resolved via productService D34 + jiraFieldsConfig.json
 * (Q1 B) — not Versions API (team-scoped, not release-level).
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

export type HitlStatus = 'pending' | 'rejected' | 'approved' | 'blocked_d26';

// ── D26 approver matrix (locked 2026-12-09 Q2 A, D26 original 2026-10-05) ──
const GATE_MOVE_TOOLS = new Set([
  'move_jira_dates',
  'moveJiraDates',
  'moveGateDate',
  'move_gate_date',
  'updateJiraDates',
  'update_jira_dates',
  'dateMoverService.moveGateDate',
]);

const CONFLUENCE_WRITE_TOOLS = new Set([
  'createConfluencePage',
  'create_confluence_page',
  'createPageWithTemplate',
  'create_page_with_template',
  'appendConfluencePage',
  'updateConfluencePage',
  'confluence.createPage',
]);

// Roles normalized lowercase — Q2 A matrix
const GATE_MOVE_ROLES = new Set(['rm', 'tpm', 'release_manager', 'tpm_owner', 'super_admin', 'portfolio_manager', 'portfolio_mgr']);
const CONFLUENCE_WRITE_ROLES = new Set(['pm', 'admin', 'tpm', 'rm', 'super_admin', 'portfolio_manager', 'portfolio_mgr', 'release_manager', 'tpm_owner']);

function normalizeRole(raw: string): string {
  return String(raw || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
}

function inferRoleFromUser(username: string, explicitRole?: string): string {
  if (explicitRole) return normalizeRole(explicitRole);
  // actor may be "user:role" — split
  const colonIdx = String(username).indexOf(':');
  if (colonIdx !== -1) {
    const after = String(username).slice(colonIdx + 1);
    const before = String(username).slice(0, colonIdx);
    if (after) return normalizeRole(after);
    username = before;
  }
  const user = String(username).trim().toLowerCase().replace(/@.*$/, '');
  if (!user) return 'ic';
  // Try allowedUsers.json mapping (best-effort, no throw)
  try {
    // Resolve monorepo root from here: shared/src/agentRuntime/hitl.ts -> shared -> monorepo root
    const here = dirname(new URL(import.meta.url).pathname);
    // In compiled JS, import.meta.url is file://.../shared/dist/agentRuntime/hitl.js ; walk up
    // Fallback: try cwd resolution
    const envPath = process.env.ALLOWED_USERS_PATH || process.env.ALLOWED_USERS_CONFIG_PATH;
    const candidates = [
      ...(envPath ? [envPath] : []),
      join(here, '..', '..', '..', 'apps', 'delivery-ops', 'server', 'config', 'allowedUsers.json'),
      join(process.cwd(), 'apps', 'delivery-ops', 'server', 'config', 'allowedUsers.json'),
      join(process.cwd(), 'apps/delivery-ops/server/config/allowedUsers.json'),
    ];
    for (const p of candidates) {
      if (existsSync(p)) {
        const cfg = JSON.parse(readFileSync(p, 'utf8'));
        const norm = (arr: unknown) => Array.isArray(arr) ? arr.map((u: unknown) => String(u).toLowerCase().replace(/@.*$/, '')) : [];
        const isSuper = norm(cfg.superAdminUsers).includes(user);
        const isAdmin = norm(cfg.adminUsers).includes(user);
        const isRM = norm(cfg.releaseSetupAllowedUsers).includes(user) || norm(cfg.releaseConfigAllowedUsers).includes(user);
        const isTPM = norm(cfg.tpmPulseAllowedUsers).includes(user);
        // Heuristic: super admin → portfolio_manager, admin → admin, RM/TPM via allowlists
        if (isSuper) return 'portfolio_manager';
        if (isRM && isTPM) return 'tpm'; // TPMincludes RM often — prefer tpm for gate moves
        if (isRM) return 'rm';
        if (isTPM) return 'tpm';
        if (isAdmin) return 'admin';
        // Exec audience not mutate-authorized
        if (norm(cfg.execAudienceUsers).includes(user)) return 'team_exec';
        // Default authenticated user → ic (read/draft only per D42)
        return 'ic';
      }
    }
  } catch { /* fallback to ic */ }
  return 'ic';
}

function isAuthorized(tool: string, actorRole: string): boolean {
  const role = normalizeRole(actorRole);
  if (GATE_MOVE_TOOLS.has(tool)) return GATE_MOVE_ROLES.has(role);
  if (CONFLUENCE_WRITE_TOOLS.has(tool)) return CONFLUENCE_WRITE_ROLES.has(role);
  // Other mutates (cascade rename D26 original) — portfolio_manager only per D26 base
  if (tool.includes('cascade') || tool.includes('rename') || tool.includes('bulk')) {
    return new Set(['portfolio_manager', 'portfolio_mgr', 'super_admin']).has(role);
  }
  // Unknown mutate — conservative: blocked_d26 (only portfolio_manager may)
  return false;
}

export interface HitlApproval {
  id: string;
  status: HitlStatus;
  tool: string;
  args: Record<string, unknown>;
  requestedBy?: string;
  sessionId?: string;
  productId?: string;
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
  note?: string;
}

export interface HitlInbox {
  enqueue(input: {
    tool: string;
    args: Record<string, unknown>;
    requestedBy?: string;
    sessionId?: string;
    productId?: string;
  }): HitlApproval;
  list(filter?: { sessionId?: string; requestedBy?: string; status?: HitlStatus }): HitlApproval[];
  decide(id: string, decision: 'approve' | 'reject', actor: string, actorRole?: string): HitlApproval;
}

function atomicWrite(path: string, json: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(json, null, 2)}\n`, 'utf8');
  renameSync(tmp, path);
}

export class FileHitlInbox implements HitlInbox {
  private readonly filePath: string;

  constructor(rootDir: string) {
    this.filePath = join(rootDir, 'hitl', 'approvals.json');
  }

  private readAll(): HitlApproval[] {
    if (!existsSync(this.filePath)) return [];
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private writeAll(rows: HitlApproval[]): void {
    atomicWrite(this.filePath, rows);
  }

  enqueue(input: {
    tool: string;
    args: Record<string, unknown>;
    requestedBy?: string;
    sessionId?: string;
    productId?: string;
  }): HitlApproval {
    const row: HitlApproval = {
      id: randomUUID(),
      status: 'pending',
      tool: String(input.tool || ''),
      args: input.args && typeof input.args === 'object' ? input.args : {},
      requestedBy: input.requestedBy,
      sessionId: input.sessionId,
      productId: input.productId,
      createdAt: new Date().toISOString(),
      note: 'Queued for HITL. D26 is open — approve will not execute a JIRA write.',
    };
    const rows = this.readAll();
    rows.push(row);
    this.writeAll(rows.slice(-200));
    return row;
  }

  list(filter: { sessionId?: string; requestedBy?: string; status?: HitlStatus } = {}): HitlApproval[] {
    return this.readAll().filter((row) => {
      if (filter.sessionId && row.sessionId !== filter.sessionId) return false;
      if (filter.requestedBy && row.requestedBy !== filter.requestedBy) return false;
      if (filter.status && row.status !== filter.status) return false;
      return true;
    });
  }

  decide(id: string, decision: 'approve' | 'reject', actor: string, actorRole?: string): HitlApproval {
    const rows = this.readAll();
    const idx = rows.findIndex((r) => r.id === id);
    if (idx < 0) {
      throw new Error(`unknown approval: ${id}`);
    }
    const current = rows[idx];
    if (current.status !== 'pending') {
      throw new Error(`approval ${id} is already ${current.status}`);
    }
    if (decision === 'reject') {
      const next: HitlApproval = {
        ...current,
        status: 'rejected',
        decidedAt: new Date().toISOString(),
        decidedBy: actor,
        note: 'Rejected; no JIRA write.',
      };
      rows[idx] = next;
      this.writeAll(rows);
      return next;
    }
    // approve path — D26 gate (Q2 A)
    const role = inferRoleFromUser(actor, actorRole);
    const tool = String(current.tool || '');
    const authorized = isAuthorized(tool, role);
    const next: HitlApproval = {
      ...current,
      status: authorized ? 'approved' : 'blocked_d26',
      decidedAt: new Date().toISOString(),
      decidedBy: actor,
      note: authorized
        ? `Approved by ${actor} as ${role} — D26 authorized for ${tool} (gate cf11067/35863/35864 via productService D34 per Q1 B; Confluence via PM/Admin/TPM/RM per Q2 A). Execution may proceed via DateMoverService/ConfluenceConnector with mandatory reason + audit (D30).`
        : `Approved by ${actor} as ${role}, not authorized for ${tool} — D26 still blocks (RM+TPM for gate moves cf11067/35863/35864, PM/Admin/TPM/RM for Confluence writes per Q2 A; others blocked_d26).`,
    };
    rows[idx] = next;
    this.writeAll(rows);
    return next;
  }

  // Exposed for tests / server route (actorRole inference)
  isAuthorizedForTest(tool: string, actor: string, actorRole?: string): boolean {
    const role = inferRoleFromUser(actor, actorRole);
    return isAuthorized(tool, role);
  }
}
