jest.mock('../../utils/chatIntentRouter', () => ({
  extractScope: jest.fn(async () => ({ releases: [], ticketKeys: [] })),
}));

jest.mock('../../utils/chatSnapshotBuilder', () => ({
  buildSnapshot: jest.fn(async () => ({
    generatedAt: '2026-12-11T00:00:00.000Z',
    releaseContext: {},
    releaseIntelligence: {},
    validTicketKeys: [],
    scope: { releases: [] },
  })),
}));

jest.mock('../../services/releaseAiSummaryService', () => ({
  buildReleaseIntelligence: jest.fn(),
}));

jest.mock('../../services/agentRuntimeHost', () => {
  const memory = {
    load: jest.fn(() => ({ entities: {}, corrections: [] })),
    save: jest.fn(),
  };
  const shared = {
    safeMemoryId: jest.fn((_raw, fallback) => fallback || 's_test'),
    loadAgentPack: jest.fn(() => ({ manifest: { name: 'lighthouse' } })),
    createContextCatalog: jest.fn(() => []),
    prepareExecution: jest.fn(),
    runAgentTurn: jest.fn(),
    provenanceFromTurn: jest.fn(() => null),
  };
  return {
    getShared: jest.fn(async () => shared),
    getStores: jest.fn(async () => ({
      memory,
      hitl: {},
      provenance: { append: jest.fn(() => ({ id: 'prov-1' })) },
    })),
    createRememberTool: jest.fn(() => ({ name: 'remember_correction' })),
    mergeScopeIntoSession: jest.fn(() => ({ entities: {} })),
    maybeRememberFromMessage: jest.fn(),
    __shared: shared,
  };
});

const host = require('../../services/agentRuntimeHost');
const { extractScope } = require('../../utils/chatIntentRouter');
const { buildSnapshot } = require('../../utils/chatSnapshotBuilder');
const { answerChat } = require('../../services/chatService');

describe('chatService control-plane integration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('returns clarifying questions without executing the agent', async () => {
    host.__shared.prepareExecution.mockReturnValue({
      status: 'needs_clarification',
      questions: [
        {
          id: 'outcome-scope',
          question: 'What outcome would make this better, and which workflow is in scope?',
          why: 'The request is ambiguous.',
        },
      ],
      draft: {},
    });

    const result = await answerChat({
      message: 'make it better',
      productId: 'ndb',
      userId: 'alice',
      audience: 'portfolio_mgr',
    });

    expect(host.__shared.prepareExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'make it better',
        productId: 'ndb',
        audience: 'portfolio_mgr',
      })
    );
    expect(host.__shared.runAgentTurn).not.toHaveBeenCalled();
    expect(result.reply).toMatch(/What outcome would make this better/);
    expect(result.clarification.questions).toHaveLength(1);
  });

  test('passes clarification answers into the next preparation round', async () => {
    const execution = {
      status: 'ready',
      contract: { goal: 'make it better — clarified', intent: 'build' },
      context: { primaryPack: 'lighthouse', artifacts: [], omitted: [], estimatedTokens: 0, reasons: {} },
      verification: { testFiles: [], preCheckIn: [], preProduction: [] },
    };
    host.__shared.prepareExecution.mockReturnValue(execution);
    host.__shared.runAgentTurn.mockResolvedValue({
      reply: 'Done',
      trace: [],
      runtime: 'agent',
      steps: 1,
      pendingApprovals: [],
    });

    const clarificationAnswers = {
      'outcome-scope': 'On the Admin page, make saved filters persist',
    };
    await answerChat({
      message: 'On the Admin page, make saved filters persist',
      productId: 'ndb',
      userId: 'alice',
      clarificationAnswers,
      clarificationDraft: { goal: 'make it better', intent: 'build' },
    });

    expect(host.__shared.prepareExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'make it better',
        answers: clarificationAnswers,
      })
    );
  });

test('uses the raw clarification source and returns cumulative answers', async () => {
    const answers = {
      'work-type': 'Production operation',
      'deploy-target': 'Production',
    };
    host.__shared.prepareExecution.mockReturnValue({
      status: 'needs_clarification',
      questions: [
        {
          id: 'deploy-artifact',
          question: 'Which release, branch, or artifact should be deployed?',
          why: 'The deployment target alone does not identify what will ship.',
        },
      ],
      draft: {
        sourceMessage: 'do the needful',
        goal: 'do the needful — Production operation — Production',
        intent: 'deploy',
      },
      answers,
    });

    const result = await answerChat({
      message: 'Production',
      productId: 'ndb',
      userId: 'alice',
      clarificationAnswers: answers,
      clarificationDraft: {
        sourceMessage: 'do the needful',
        goal: 'do the needful — Production operation',
        intent: 'deploy',
      },
    });

    expect(host.__shared.prepareExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'do the needful',
        answers,
      })
    );
    expect(result.clarification.answers).toEqual(answers);
  });

test('clarified release scope is used for the snapshot', async () => {
    extractScope.mockImplementation(async ({ message }) => {
      const releases = /NDB-\d+(?:\.\d+)?/.test(message) ? ['NDB-2.12'] : [];
      return {
        releases,
        ticketKeys: [],
        teams: [],
        sprints: [],
        intent: releases.length ? 'single_release' : 'unknown',
      };
    });
    buildSnapshot.mockImplementation(async ({ scope }) => ({
      generatedAt: '2026-12-11T00:00:00.000Z',
      releaseContext: {},
      releaseIntelligence: {},
      validTicketKeys: [],
      scope,
    }));
    const execution = {
      status: 'ready',
      contract: {
        goal: 'Assess release health — NDB-2.12',
        scope: ['NDB-2.12'],
        intent: 'release',
        acceptanceCriteria: [],
        nonGoals: [],
        constraints: [],
      },
      context: { primaryPack: 'lighthouse', artifacts: [], omitted: [], estimatedTokens: 0, reasons: {} },
      verification: { testFiles: [], preCheckIn: [], preProduction: [], missingTestTarget: false, requiresPreCheckIn: false, requiresPreProduction: false },
    };
    host.__shared.prepareExecution.mockReturnValue(execution);
    host.__shared.runAgentTurn.mockResolvedValue({
      reply: 'Done',
      trace: [],
      runtime: 'agent',
      steps: 1,
      pendingApprovals: [],
    });

    await answerChat({
      message: 'NDB-2.12',
      productId: 'ndb',
      userId: 'alice',
      clarificationAnswers: { 'product-release': 'NDB-2.12' },
      clarificationDraft: { goal: 'Assess release health', intent: 'release' },
    });

    expect(buildSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: expect.objectContaining({
          releases: expect.arrayContaining(['NDB-2.12']),
        }),
      })
    );
  });

test('passes prepared context to runAgentTurn when the contract is ready', async () => {
    const execution = {
      status: 'ready',
      contract: { goal: 'Fix the release summary', intent: 'fix' },
      context: { primaryPack: 'lighthouse', artifacts: [], omitted: [], estimatedTokens: 0, reasons: {} },
      verification: { testFiles: [], preCheckIn: [], preProduction: [] },
    };
    host.__shared.prepareExecution.mockReturnValue(execution);
    host.__shared.runAgentTurn.mockResolvedValue({
      reply: 'Done',
      trace: [],
      runtime: 'agent',
      steps: 1,
      pendingApprovals: [],
    });

    const result = await answerChat({
      message: 'Fix the release summary',
      productId: 'ndb',
      userId: 'alice',
      audience: 'portfolio_mgr',
    });

    expect(host.__shared.runAgentTurn).toHaveBeenCalledWith(
      expect.objectContaining({ execution }),
      expect.anything()
    );
    expect(result.reply).toBe('Done');
  });
});
