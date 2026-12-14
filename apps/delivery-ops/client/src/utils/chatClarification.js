/**
 * Browser-side helpers for the two-turn clarification loop.
 * The server remains the source of truth for question IDs and contract shape.
 */

export function buildClarificationAnswers(clarification, text, override) {
  if (override && Object.keys(override).length) return override;
  const question = clarification?.questions?.[0];
  if (!question?.id) return null;
  return { [question.id]: String(text || '').trim() };
}

export function clarificationFromResponse(data) {
  const clarification = data?.clarification;
  if (!clarification || !Array.isArray(clarification.questions) || clarification.questions.length === 0) {
    return null;
  }
  return clarification;
}

export function clarificationDraftForRequest(clarification) {
  return clarification?.draft || null;
}
