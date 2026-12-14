import {
  buildClarificationAnswers,
  clarificationDraftForRequest,
  clarificationFromResponse,
} from '../chatClarification';

describe('chat clarification loop', () => {
  const clarification = {
    questions: [{ id: 'outcome-scope', question: 'What outcome and scope?' }],
    draft: { goal: 'make it better', intent: 'build' },
  };

  test('uses the next user message as the answer to the pending question', () => {
    expect(buildClarificationAnswers(clarification, 'Admin page filters must persist')).toEqual({
      'outcome-scope': 'Admin page filters must persist',
    });
  });

  test('does not invent answers without a pending question', () => {
    expect(buildClarificationAnswers(null, 'hello')).toBeNull();
  });

  test('prefers explicit answer maps for programmatic retries', () => {
    expect(
      buildClarificationAnswers(clarification, 'ignored', { 'outcome-scope': 'Admin page' })
    ).toEqual({ 'outcome-scope': 'Admin page' });
  });

  test('stores only actionable clarification payloads and keeps the draft', () => {
    expect(clarificationFromResponse({ clarification })).toEqual(clarification);
    expect(clarificationFromResponse({ clarification: { questions: [] } })).toBeNull();
    expect(clarificationDraftForRequest(clarification)).toEqual(clarification.draft);
  });

  test('accumulates answers across clarification rounds without losing earlier slots', () => {
    let round = {
      questions: [{ id: 'work-type', question: 'What kind of work is this?' }],
      answers: {},
      draft: { sourceMessage: 'do the needful', goal: 'do the needful' },
    };

    const workType = buildClarificationAnswers(round, 'Production operation');
    expect(workType).toEqual({ 'work-type': 'Production operation' });

    round = {
      questions: [{ id: 'deploy-target', question: 'Which environment?' }],
      answers: workType,
      draft: {
        sourceMessage: 'do the needful',
        goal: 'do the needful — Production operation',
      },
    };
    const target = buildClarificationAnswers(round, 'Production');
    expect(target).toEqual({
      'work-type': 'Production operation',
      'deploy-target': 'Production',
    });

    round = {
      questions: [{ id: 'deploy-artifact', question: 'Which artifact?' }],
      answers: target,
      draft: {
        sourceMessage: 'do the needful',
        goal: 'do the needful — Production operation — Production',
      },
    };
    const artifact = buildClarificationAnswers(round, 'NDB-2.12');
    expect(artifact).toEqual({
      'work-type': 'Production operation',
      'deploy-target': 'Production',
      'deploy-artifact': 'NDB-2.12',
    });
    expect(clarificationDraftForRequest(round).sourceMessage).toBe('do the needful');
  });

  test('programmatic overrides merge with previously collected answers', () => {
    const round = {
      questions: [{ id: 'deploy-target', question: 'Which environment?' }],
      answers: { 'work-type': 'Production operation' },
      draft: { sourceMessage: 'do the needful' },
    };

    expect(buildClarificationAnswers(round, 'ignored', { 'deploy-target': 'Staging' })).toEqual({
      'work-type': 'Production operation',
      'deploy-target': 'Staging',
    });
  });
});
