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
});
