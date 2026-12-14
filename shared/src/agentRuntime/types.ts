import type { ToolClass } from '../agentPack/types.js';
import type { AiChatMessage, AiChatTurn, AiToolDefinition } from '../connectors/aiConnector.js';
import type { ExecutionPreparation } from './controlPlane/types.js';
import type { HitlInbox } from './hitl.js';
import type { AgentMemoryRecord } from './memoryStore.js';

export interface GleanGrounding {
  requireCitations?: boolean;
  maxSources?: number;
}

export interface GleanAgentConfig {
  enabled?: boolean;
  tools?: string[];
  grounding?: GleanGrounding;
}

export interface AgentSession {
  productId: string;
  audience?: string;
  userId?: string;
  sessionId?: string;
  memory?: {
    session?: AgentMemoryRecord | null;
    user?: AgentMemoryRecord | null;
    org?: AgentMemoryRecord | null;
  };
  /** Opt-in Glean MCP grounding for this agent session */
  glean?: GleanAgentConfig;
}

export interface AgentTool {
  name: string;
  description: string;
  toolClass: ToolClass;
  parameters: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<unknown> | unknown;
}

export interface AgentTraceStep {
  tool: string;
  toolClass: ToolClass;
  ok: boolean;
  detail?: string;
}

export interface AgentTurnInput {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  session: AgentSession;
  tools?: AgentTool[];
  /** Compact perceive payload (release summaries, health). */
  perceive?: unknown;
  validTicketKeys?: string[];
  maxSteps?: number;
  /** When set, mutate tools enqueue here instead of execute(). */
  hitl?: HitlInbox;
  /** Per-turn Glean override (merged with session.glean) */
  glean?: GleanAgentConfig;
  /** Prepared control-plane contract + selected context + verification plan. */
  execution?: Extract<ExecutionPreparation, { status: 'ready' }>;
  completeChat?: (
    messages: AiChatMessage[],
    options: { tools?: AiToolDefinition[]; temperature?: number; maxTokens?: number }
  ) => Promise<AiChatTurn>;
}

export interface AgentTurnResult {
  reply: string;
  trace: AgentTraceStep[];
  runtime: 'agent';
  steps: number;
  pendingApprovals: Array<{ id: string; tool: string; status: string }>;
}
